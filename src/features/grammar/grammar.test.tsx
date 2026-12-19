import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Exercise, GrammarTopic } from '../../content/schema'
import { db } from '../../db/db'
import type { Profile } from '../../db/kv'
import { ErrorBoundary } from '../../ui/ErrorBoundary'
import { ProfileContext } from '../../profile'

vi.mock('../../speech/tts', () => ({
  speak: async () => {},
  listEnglishVoices: async () => [],
  currentVoices: () => [],
  cancelSpeech: () => {},
  pickVoice: () => undefined,
}))

const choice = (id: string, ruleKey: string): Exercise =>
  ({
    id, type: 'choice', level: 'A1', skill: 'grammar', ruleKey, status: 'reviewed',
    prompt: 'Выбери.', question: `q-${id}`, options: ['right', 'wrong'], answerIndex: 0,
  }) as Exercise

const topic = (id: string, level: GrammarTopic['level'], order: number, over: Partial<GrammarTopic> = {}): GrammarTopic => ({
  id, title: `Тема ${id}`, level, order, explanation: `Объяснение ${id}.\n\nВторой абзац ${id}.`,
  examples: [{ en: `Example of ${id}.`, ru: `Пример ${id}.` }], pitfalls: [], related: [], russianSpeakerPitfall: false,
  exercises: [choice(`${id}-1`, id), choice(`${id}-2`, id)], status: 'reviewed', ...over,
})

const failing = vi.hoisted(() => ({ ids: new Set<string>(), index: false }))
const topics: Record<string, GrammarTopic> = {
  t1: topic('t1', 'A1', 2, {
    russianSpeakerPitfall: true,
    table: { head: ['Форма', 'Когда'], rows: [['am / is / are', 'сейчас']] },
    pitfalls: ['Не забывай глагол to be.'],
    related: ['t2'],
  }),
  t2: topic('t2', 'A1', 1),
  t3: topic('t3', 'B1', 1),
}

vi.mock('../../content/loader', async () => {
  const actual = await vi.importActual<typeof import('../../content/loader')>('../../content/loader')
  return {
    ...actual,
    loadIndex: async () => {
      if (failing.index) throw new actual.ContentError('x')
      return {
      version: 1, topics: [], units: [], texts: [],
      grammar: Object.values(topics).map(({ id, title, level, order }) => ({ id, title, level, order })),
      }
    },
    loadGrammar: async (id: string) => {
      if (failing.ids.has(id)) throw new actual.ContentError('x')
      return topics[id]
    },
  }
})

import { GrammarList } from './GrammarList'
import { GrammarTopicScreen } from './GrammarTopicScreen'

const profile = (weakGrammar: string[] = []): Profile => ({
  goal: 'speak',
  levels: { grammar: 'A2', vocabRecognition: 'A2', vocabProduction: 'A2', collocations: 'A2', reading: 'A2', listening: 'A2' },
  levelChangedAt: { grammar: 0, vocabRecognition: 0, vocabProduction: 0, collocations: 0, reading: 0, listening: 0 },
  weakGrammar, onboardedAt: 0, lastTestAt: 0,
})

function renderAt(path: string, p: Profile = profile()) {
  return render(
    <ProfileContext.Provider value={{ profile: p, reload: async () => {} }}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/grammar" element={<GrammarList />} />
          <Route path="/grammar/:id" element={<GrammarTopicScreen />} />
        </Routes>
      </MemoryRouter>
    </ProfileContext.Provider>,
  )
}

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()))
  failing.ids.clear()
  failing.index = false
})

describe('GrammarList', () => {
  it('groups topics by level sorted by order and shows the user level and statuses', async () => {
    await db.answers.add({ exerciseId: 'x', skill: 'grammar', level: 'A1', ruleKey: 't2', correct: true, at: 1 })
    renderAt('/grammar')
    await screen.findByRole('list', { name: 'A1' })
    expect(screen.getByText(/Твой уровень грамматики/)).toHaveTextContent('A2')
    const a1 = screen.getByRole('list', { name: 'A1' })
    const rows = within(a1).getAllByRole('listitem')
    expect(rows[0]).toHaveTextContent('Тема t2')
    expect(rows[0]).toHaveTextContent('Изучается')
    expect(rows[1]).toHaveTextContent('Тема t1')
    expect(rows[1]).toHaveTextContent('Новое')
    expect(within(screen.getByRole('list', { name: 'B1' })).getByText('Тема t3')).toBeInTheDocument()
    expect(screen.queryByRole('list', { name: 'A2' })).not.toBeInTheDocument()
  })

  it('marks weak topics (profile or mistakes) and filters them', async () => {
    await db.mistakes.add({ id: 'm', ruleKey: 't3', addedAt: 1, lastWrongAt: 1, successDays: [] })
    const user = userEvent.setup()
    renderAt('/grammar', profile(['t2']))
    await screen.findByRole('list', { name: 'A1' })
    await user.click(screen.getByRole('button', { name: 'Слабые' }))
    expect(screen.getByText('Тема t2')).toBeInTheDocument()
    expect(screen.getByText('Тема t3')).toBeInTheDocument()
    expect(screen.queryByText('Тема t1')).not.toBeInTheDocument()
    expect(screen.getAllByText('Слабо')).toHaveLength(2)
  })

  it('shows an empty message when nothing is weak', async () => {
    const user = userEvent.setup()
    renderAt('/grammar')
    await screen.findByRole('list', { name: 'A1' })
    await user.click(screen.getByRole('button', { name: 'Слабые' }))
    expect(screen.getByText(/Слабых тем нет/)).toBeInTheDocument()
  })

  it('lists the topics with typical Russian-speaker mistakes in their own module', async () => {
    renderAt('/grammar')
    const group = await screen.findByRole('list', { name: 'Типичные ошибки русскоговорящих' })
    expect(within(group).getAllByRole('listitem')).toHaveLength(1)
    expect(within(group).getByRole('link', { name: /Тема t1/ })).toHaveAttribute('href', '/grammar/t1')
  })
})

describe('GrammarList resilience', () => {
  it('renders every index topic when one topic file fails; the module omits it', async () => {
    failing.ids.add('t1')
    topics.t3 = { ...topics.t3, russianSpeakerPitfall: true }
    renderAt('/grammar')
    const a1 = await screen.findByRole('list', { name: 'A1' })
    expect(within(a1).getAllByRole('listitem')).toHaveLength(2)
    expect(within(screen.getByRole('list', { name: 'B1' })).getByText('Тема t3')).toBeInTheDocument()
    const group = await screen.findByRole('list', { name: 'Типичные ошибки русскоговорящих' })
    expect(within(group).getAllByRole('listitem')).toHaveLength(1)
    expect(within(group).queryByText('Тема t1')).not.toBeInTheDocument()
    topics.t3 = { ...topics.t3, russianSpeakerPitfall: false }
  })

  it('shows the ContentError message when the index fails', async () => {
    failing.index = true
    vi.spyOn(console, 'error').mockImplementation(() => {})
    render(
      <ErrorBoundary>
        <MemoryRouter><GrammarList /></MemoryRouter>
      </ErrorBoundary>,
    )
    expect(await screen.findByText(/Не удалось загрузить материал/)).toBeInTheDocument()
    vi.restoreAllMocks()
  })
})

describe('GrammarTopicScreen', () => {
  it('shows explanation, table, examples, pitfalls and related topics', async () => {
    renderAt('/grammar/t1')
    expect(await screen.findByRole('heading', { name: 'Тема t1' })).toBeInTheDocument()
    expect(screen.getByText('Объяснение t1.')).toBeInTheDocument()
    expect(screen.getByText('Второй абзац t1.')).toBeInTheDocument()
    expect(screen.getByRole('columnheader', { name: 'Форма' })).toBeInTheDocument()
    const en = screen.getByText('am / is / are')
    expect(en).toHaveClass('en')
    expect(screen.getByText('сейчас')).not.toHaveClass('en')
    expect(screen.getByText('Example of t1.')).toHaveClass('en')
    expect(screen.getByRole('button', { name: 'Послушать Example of t1.' })).toBeInTheDocument()
    expect(screen.getByText('Не забывай глагол to be.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Тема t2/ })).toHaveAttribute('href', '/grammar/t2')
  })

  it('runs all exercises, shows a summary and refreshes the status', async () => {
    const user = userEvent.setup()
    renderAt('/grammar/t2')
    await screen.findByRole('heading', { name: 'Тема t2' })
    expect(screen.getByText('Новое')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /Упражнения/ }))

    expect(await screen.findByText('q-t2-1')).toBeInTheDocument()
    expect(screen.getByText('Задание 1 из 2')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'right' }))
    await user.click(screen.getByRole('button', { name: 'Проверить' }))
    await user.click(await screen.findByRole('button', { name: 'Дальше' }))

    expect(await screen.findByText('q-t2-2')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'wrong' }))
    await user.click(screen.getByRole('button', { name: 'Проверить' }))
    await user.click(await screen.findByRole('button', { name: 'Дальше' }))

    expect(await screen.findByText('Верно: 1 из 2')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'К теме' }))
    await waitFor(() => expect(screen.getByText('Слабо')).toBeInTheDocument())
    expect(screen.queryByText('Новое')).not.toBeInTheDocument()
  })

  it('has no exercises button for a topic without exercises', async () => {
    topics.t3 = { ...topics.t3, exercises: [] }
    renderAt('/grammar/t3')
    await screen.findByRole('heading', { name: 'Тема t3' })
    expect(screen.queryByRole('button', { name: /Упражнения/ })).not.toBeInTheDocument()
  })
})
