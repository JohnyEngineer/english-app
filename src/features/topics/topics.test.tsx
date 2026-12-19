import Dexie from 'dexie'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ContentIndex, Exercise, Phrase, TopicUnit, Word } from '../../content/schema'
import { db } from '../../db/db'
import type { Profile } from '../../db/kv'
import { ProfileContext } from '../../profile'
import { ErrorBoundary } from '../../ui/ErrorBoundary'

vi.mock('../../speech/tts', () => ({
  speak: async () => {},
  listEnglishVoices: async () => [],
  currentVoices: () => [],
  cancelSpeech: () => {},
  pickVoice: () => undefined,
}))

vi.mock('../exercises/ExerciseView', () => ({
  ExerciseView: ({ exercise, onDone }: { exercise: { id: string }; onDone: (r: unknown) => void }) => (
    <button onClick={() => onDone({ outcome: 'correct' })}>{`Выполнить ${exercise.id}`}</button>
  ),
}))
vi.mock('../reading/ReadingView', () => ({
  ReadingView: ({ textId, onDone }: { textId: string; onDone: () => void }) => (
    <button onClick={onDone}>{`Прочитать ${textId}`}</button>
  ),
}))
vi.mock('../speaking/SessionSpeaking', () => ({
  SessionFourThreeTwo: ({ onDone }: { onDone: () => void }) => <button onClick={onDone}>Рассказ готов</button>,
  SessionRetell: ({ onDone }: { onDone: () => void }) => <button onClick={onDone}>Пересказ готов</button>,
}))

const failing = vi.hoisted(() => ({ units: new Set<string>() }))

const word = (id: string, level: Word['level']): Word => ({
  id, en: id, pos: 'noun', ipa: '/x/', ru: [{ tr: `перевод ${id}` }], collocations: [],
  examples: [{ en: `Example ${id}.`, ru: `Пример ${id}.` }], family: [], forms: [], register: 'neutral',
  level, topics: ['home'], status: 'reviewed',
}) as Word

const phrase = (id: string, en: string): Phrase => ({
  id, en, ru: `рус ${id}`, kind: 'formula', example: { en: `${en} Really.`, ru: 'Правда.' },
  level: 'A1', topics: ['home'], status: 'reviewed',
})

const unit = (id: string, topicId: string, level: TopicUnit['level'], over: Partial<TopicUnit> = {}): TopicUnit => ({
  id, topicId, level, wordIds: [], phraseIds: [], conversationPhraseIds: [], textIds: [], writing: [],
  speaking: { phrases: [], fourThreeTwo: { question: 'Q?', model: 'M.', usefulPhrases: [] } },
  discussion: [], status: 'reviewed', ...over,
})

const index: ContentIndex = {
  version: 1,
  topics: [
    { id: 'home', titleRu: 'Дом и быт', group: 'daily', minLevel: 'A1', goals: ['travel'] },
    { id: 'shops', titleRu: 'Магазины', group: 'daily', minLevel: 'A1', goals: ['speak'] },
    { id: 'family', titleRu: 'Семья', group: 'personal', minLevel: 'A1', goals: [] },
    { id: 'politics', titleRu: 'Политика', group: 'wide', minLevel: 'B1', goals: [] },
    { id: 'animals', titleRu: 'Животные', group: 'wide', minLevel: 'A1', goals: [] },
  ],
  grammar: [], texts: [],
  units: [
    { id: 'home-A1', topicId: 'home', level: 'A1' },
    { id: 'home-B1', topicId: 'home', level: 'B1' },
    { id: 'shops-A2', topicId: 'shops', level: 'A2' },
    { id: 'family-A1', topicId: 'family', level: 'A1' },
    { id: 'politics-A1', topicId: 'politics', level: 'A1' },
    { id: 'politics-A2', topicId: 'politics', level: 'A2' },
    { id: 'politics-B1', topicId: 'politics', level: 'B1' },
    { id: 'broken-A1', topicId: 'family', level: 'A2' },
  ],
}

const ex = (id: string) => ({ id }) as Exercise

const units: Record<string, TopicUnit> = {
  'home-A1': unit('home-A1', 'home', 'A1', {
    conversationPhraseIds: ['p1', 'p2'],
    wordIds: ['w-new'],
    phraseIds: [],
  }),
  'home-B1': unit('home-B1', 'home', 'B1', { wordIds: ['w-hard'] }),
  'family-A1': unit('family-A1', 'family', 'A1'),
  'steps-A1': unit('steps-A1', 'family', 'A1', {
    textIds: ['t1', 't2'],
    writing: [ex('wr1'), ex('wr2')],
    speaking: { phrases: [ex('sp1')], fourThreeTwo: { question: 'Q?', model: 'M.', usefulPhrases: [] } },
  }),
}

vi.mock('../../content/loader', async () => {
  const actual = await vi.importActual<typeof import('../../content/loader')>('../../content/loader')
  return {
    ...actual,
    loadIndex: async () => index,
    loadUnit: async (id: string) => {
      if (failing.units.has(id) || !units[id]) throw new actual.ContentError(`no unit ${id}`)
      return units[id]
    },
    loadAllWords: async () => [word('w-new', 'A1'), word('w-hard', 'C1')],
    loadAllPhrases: async () => [phrase('p1', 'Where is the kitchen?'), phrase('p2', 'Make yourself at home.')],
  }
})

import { TopicsScreen } from './TopicsScreen'
import { UnitScreen } from './UnitScreen'

const profile = (goal: Profile['goal'] = 'speak'): Profile => ({
  goal,
  levels: { grammar: 'A2', vocabRecognition: 'A2', vocabProduction: 'A2', collocations: 'A2', reading: 'A2', listening: 'A2' },
  levelChangedAt: { grammar: 0, vocabRecognition: 0, vocabProduction: 0, collocations: 0, reading: 0, listening: 0 },
  weakGrammar: [], onboardedAt: 0, lastTestAt: 0,
})

function renderAt(path: string, p: Profile = profile()) {
  return render(
    <ProfileContext.Provider value={{ profile: p, reload: async () => {} }}>
      <MemoryRouter initialEntries={[path]}>
        <ErrorBoundary>
          <Routes>
            <Route path="/topics" element={<TopicsScreen />} />
            <Route path="/topics/:unitId" element={<UnitScreen />} />
          </Routes>
        </ErrorBoundary>
      </MemoryRouter>
    </ProfileContext.Provider>,
  )
}

const done = (unitId: string, step: string) => ({ key: `unit:${unitId}:${step}`, value: true, at: 1 })

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()))
  failing.units.clear()
})

describe('TopicsScreen', () => {
  it('groups topics into daily / personal / wide and puts goal topics first', async () => {
    renderAt('/topics')
    await screen.findByRole('heading', { name: 'Бытовое' })
    expect(screen.getByRole('heading', { name: 'Личное' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Широкие темы' })).toBeInTheDocument()
    const daily = screen.getByRole('list', { name: 'Бытовое' })
    const titles = within(daily).getAllByRole('heading', { level: 3 }).map((h) => h.textContent)
    expect(titles).toEqual(['Магазины', 'Дом и быт']) // goal «speak» → «Магазины» первой
  })

  it('shows available levels with the share of finished steps', async () => {
    await db.progress.bulkAdd([done('home-A1', 'words'), done('home-A1', 'phrases'), done('home-A1', 'texts')])
    renderAt('/topics')
    const link = await screen.findByRole('link', { name: /Дом и быт.*A1.*50 ?%/ })
    expect(link).toHaveAttribute('href', '/topics/home-A1')
    expect(screen.getByRole('link', { name: /Дом и быт.*B1.*0 ?%/ })).toHaveAttribute('href', '/topics/home-B1')
  })

  it('marks the unit at the recommended speaking level', async () => {
    renderAt('/topics')
    const link = await screen.findByRole('link', { name: /Магазины.*A2/ })
    expect(link).toHaveTextContent('Рекомендуем')
    expect(screen.getByRole('link', { name: /Дом и быт.*A1/ })).toHaveTextContent('Рекомендуем')
    expect(screen.getByRole('link', { name: /Дом и быт.*B1/ })).not.toHaveTextContent('Рекомендуем')
  })

  it('does not offer levels below the topic minLevel', async () => {
    renderAt('/topics')
    await screen.findByRole('heading', { name: 'Политика' })
    const links = screen.getAllByRole('link', { name: /Политика/ })
    expect(links).toHaveLength(1)
    expect(links[0]).toHaveTextContent('B1')
    expect(screen.queryByRole('link', { name: /Политика.*A1/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /Политика.*A2/ })).not.toBeInTheDocument()
  })

  it('shows a topic without units as coming soon and still renders when unit files are broken', async () => {
    failing.units.add('home-A1')
    renderAt('/topics')
    const animals = (await screen.findByRole('heading', { name: 'Животные' })).closest('li')!
    expect(animals).toHaveTextContent('Скоро появится')
    expect(screen.getByRole('link', { name: /Дом и быт.*A1/ })).toBeInTheDocument()
  })
})

describe('UnitScreen', () => {
  it('lists the six steps with their done state', async () => {
    await db.progress.add(done('home-A1', 'words'))
    renderAt('/topics/home-A1')
    const list = await screen.findByRole('list', { name: 'Шаги темы' })
    const rows = within(list).getAllByRole('listitem')
    expect(rows.map((r) => r.textContent)).toEqual([
      expect.stringContaining('Слова'),
      expect.stringContaining('Фразы'),
      expect.stringContaining('Текст'),
      expect.stringContaining('Говорение'),
      expect.stringContaining('Письмо'),
      expect.stringContaining('Обсуждение'),
    ])
    expect(rows[0]).toHaveTextContent('Пройдено')
    expect(rows[1]).not.toHaveTextContent('Пройдено')
    expect(screen.queryByText('Тема пройдена')).not.toBeInTheDocument()
  })

  it('finishing the phrases step saves unit:<id>:phrases and raises the topic percent', async () => {
    const user = userEvent.setup()
    renderAt('/topics/home-A1')
    await user.click(await screen.findByRole('button', { name: /Фразы/ }))
    expect(await screen.findByText('Where is the kitchen?')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'В карточки: Where is the kitchen?' }))
    expect(await screen.findByRole('button', { name: 'В карточках: Where is the kitchen?' })).toBeDisabled()
    expect(await db.cards.where('itemId').equals('p1').count()).toBeGreaterThan(0)

    await user.click(screen.getByRole('button', { name: 'Готово' }))
    const row = (await screen.findByRole('list', { name: 'Шаги темы' })).querySelectorAll('li')[1]
    expect(row).toHaveTextContent('Пройдено')
    const saved = await db.progress.get('unit:home-A1:phrases')
    expect(saved?.value).toBe(true)
    expect(saved?.at).toBeGreaterThan(0)
    expect(await db.progress.count()).toBe(1)
  })

  it('shows «Тема пройдена» when all six steps are done', async () => {
    await db.progress.bulkAdd(
      ['words', 'phrases', 'texts', 'speaking', 'writing', 'discussion'].map((s) => done('home-A1', s)),
    )
    renderAt('/topics/home-A1')
    expect(await screen.findByText('Тема пройдена')).toBeInTheDocument()
  })

  it('introduces words above the user level and finishes the step', async () => {
    const user = userEvent.setup()
    renderAt('/topics/home-B1')
    await user.click(await screen.findByRole('button', { name: /Слова/ }))
    expect(await screen.findByText('Новое слово 1 из 1')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Дальше' }))
    expect(await db.cards.where('itemId').equals('w-hard').count()).toBeGreaterThan(0)
    const list = await screen.findByRole('list', { name: 'Шаги темы' })
    expect(within(list).getAllByRole('listitem')[0]).toHaveTextContent('Пройдено')
    expect(await db.progress.get('unit:home-B1:words')).toBeTruthy()
  })

  it('a step without material can be finished with a plain button', async () => {
    const user = userEvent.setup()
    renderAt('/topics/family-A1')
    await user.click(await screen.findByRole('button', { name: /Обсуждение/ }))
    expect(screen.getByText(/пока нет/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Готово' }))
    expect(await db.progress.get('unit:family-A1:discussion')).toBeTruthy()
  })

  it('writing finishes after the last exercise and saves the step', async () => {
    const user = userEvent.setup()
    renderAt('/topics/steps-A1')
    await user.click(await screen.findByRole('button', { name: /Письмо/ }))
    expect(screen.getByText('Задание 1 из 2')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Выполнить wr1' }))
    expect(await screen.findByText('Задание 2 из 2')).toBeInTheDocument()
    expect(await db.progress.get('unit:steps-A1:writing')).toBeUndefined()
    await user.click(screen.getByRole('button', { name: 'Выполнить wr2' }))
    await screen.findByRole('list', { name: 'Шаги темы' })
    expect(await db.progress.get('unit:steps-A1:writing')).toBeTruthy()
  })

  it('speaking runs phrases, retell and 4/3/2 in order and finishes once', async () => {
    const user = userEvent.setup()
    renderAt('/topics/steps-A1')
    await user.click(await screen.findByRole('button', { name: /Говорение/ }))
    await user.click(screen.getByRole('button', { name: 'Выполнить sp1' }))
    await user.click(await screen.findByRole('button', { name: 'Пересказ готов' }))
    await user.click(await screen.findByRole('button', { name: 'Рассказ готов' }))
    await screen.findByRole('list', { name: 'Шаги темы' })
    expect(await db.progress.get('unit:steps-A1:speaking')).toBeTruthy()
    expect(await db.progress.count()).toBe(1)
  })

  it('speaking without phrases and texts goes straight to 4/3/2', async () => {
    const user = userEvent.setup()
    renderAt('/topics/family-A1')
    await user.click(await screen.findByRole('button', { name: /Говорение/ }))
    expect(screen.queryByRole('button', { name: 'Пересказ готов' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Рассказ готов' }))
    await screen.findByRole('list', { name: 'Шаги темы' })
    expect(await db.progress.get('unit:family-A1:speaking')).toBeTruthy()
    expect(await db.progress.count()).toBe(1)
  })

  it('texts advance through every text and then finish', async () => {
    const user = userEvent.setup()
    renderAt('/topics/steps-A1')
    await user.click(await screen.findByRole('button', { name: /Текст/ }))
    expect(screen.getByText('Текст 1 из 2')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Прочитать t1' }))
    expect(await screen.findByText('Текст 2 из 2')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Прочитать t2' }))
    await screen.findByRole('list', { name: 'Шаги темы' })
    expect(await db.progress.get('unit:steps-A1:texts')).toBeTruthy()
  })

  it('a double tap on «Готово» finishes the step once', async () => {
    const real = db.progress.put.bind(db.progress)
    // медленная запись: шаг ещё «завершается», когда приходит второе нажатие
    const put = vi.spyOn(db.progress, 'put').mockImplementation((row) => new Dexie.Promise<string>((res, rej) => setTimeout(() => real(row).then(res, rej), 50)))
    const user = userEvent.setup()
    renderAt('/topics/home-A1')
    await user.click(await screen.findByRole('button', { name: /Фразы/ }))
    await user.dblClick(await screen.findByRole('button', { name: 'Готово' }))
    await screen.findByRole('list', { name: 'Шаги темы' })
    expect(put).toHaveBeenCalledTimes(1)
    expect(await db.progress.count()).toBe(1)
    put.mockRestore()
  })

  it('shows the content error message when the unit file is missing', async () => {
    renderAt('/topics/broken-A1')
    expect(await screen.findByRole('alert')).toHaveTextContent('Не удалось загрузить материал')
  })
})
