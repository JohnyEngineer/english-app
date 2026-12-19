import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Exercise, Phrase, ReadingText, Word } from '../../content/schema'
import { db } from '../../db/db'
import type { Profile } from '../../db/kv'
import { ProfileContext } from '../../profile'

const spoken = vi.hoisted(() => ({ calls: [] as { text: string; voice?: unknown }[], fail: false }))
vi.mock('../../speech/tts', () => ({
  speak: async (text: string, o: { voice?: unknown }) => {
    spoken.calls.push({ text, voice: o.voice })
    return !spoken.fail
  },
  listEnglishVoices: async () => [],
  currentVoices: () => [],
  cancelSpeech: () => {},
  pickVoice: () => undefined,
  assignVoices: (speakers: string[]) => new Map(speakers.map((s) => [s, { name: `v-${s}` } as unknown as SpeechSynthesisVoice])),
}))

const decide = {
  id: 'decide', en: 'decide', pos: 'verb', ipa: '/dɪˈsaɪd/', ru: [{ tr: 'решать' }],
  collocations: ['decide to do'], examples: [{ en: 'I decided to stay.', ru: 'Я решил остаться.' }],
  family: [], forms: ['decides', 'decided', 'deciding'], register: 'neutral', level: 'A2', topics: [], status: 'reviewed',
} as Word
const phrase = {
  id: 'p-wrong-train', en: 'take the wrong train', ru: 'сесть не на тот поезд', kind: 'collocation',
  example: { en: 'I took the wrong train.', ru: 'Я сел не на тот поезд.' }, level: 'A2', topics: [], status: 'reviewed',
} as Phrase

const question: Exercise = {
  id: 'q1', type: 'choice', level: 'A2', skill: 'reading', ruleKey: 'r', status: 'reviewed',
  prompt: 'Выбери.', question: 'Where did he go?', options: ['home', 'coast'], answerIndex: 1,
}

const baseText = (over: Partial<ReadingText> = {}): ReadingText => ({
  id: 't1', title: 'The Wrong Train', level: 'A2', topics: ['travel'], genre: 'story',
  sentences: [
    { en: 'I decided to leave.', ru: 'Я решил уехать.', para: 0 },
    { en: 'I took the wrong train.', ru: 'Я сел не на тот поезд.', para: 0 },
    { en: 'It was late.', ru: 'Было поздно.', para: 1 },
  ],
  glossary: [{ surface: 'wrong train', phraseId: 'p-wrong-train' }],
  allowList: [],
  analysis: {
    expressions: [
      { en: 'take the wrong train', ru: 'сесть не на тот поезд', note: 'Сочетание.', phraseId: 'p-wrong-train' },
      { en: 'it was late', ru: 'было поздно', note: 'Время.' },
      { en: 'a', ru: 'а', note: 'n' }, { en: 'b', ru: 'б', note: 'n' }, { en: 'c', ru: 'в', note: 'n' },
    ],
    grammar: [{ topicId: 'past-simple', explanation: 'Прошедшее время.', examples: ['I took the train.'] }],
  },
  questions: [question],
  retell: { keywords: ['train', 'late'], model: 'I took the wrong train.' },
  status: 'reviewed',
  ...over,
})

const current = vi.hoisted(() => ({ text: undefined as unknown as ReadingText }))
vi.mock('../../content/loader', async () => {
  const actual = await vi.importActual<typeof import('../../content/loader')>('../../content/loader')
  return {
    ...actual,
    loadText: async () => current.text,
    loadAllWords: async () => [decide],
    loadAllPhrases: async () => [phrase],
    loadIndex: async () => ({
      version: 1, topics: [{ id: 'travel', titleRu: 'Путешествия', group: 'daily', minLevel: 'A1', goals: [] }],
      units: [], grammar: [{ id: 'past-simple', title: 'Past Simple', level: 'A2', order: 1 }],
      texts: [
        { id: 't1', title: 'The Wrong Train', level: 'A2', topics: ['travel'], genre: 'story' },
        { id: 't2', title: 'At Work', level: 'B1', topics: [], genre: 'note' },
      ],
    }),
    loadMinimalPairs: async () => [
      { id: 'mp1', type: 'minimalPair', level: 'A1', skill: 'listening', ruleKey: 'ship-sheep', prompt: 'Что ты слышишь?',
        options: ['ship', 'sheep'], answerIndex: 0, status: 'reviewed' },
    ],
  }
})

import { ReadingLibrary } from './ReadingLibrary'
import { ReadingView } from './ReadingView'

const profile: Profile = {
  goal: 'speak',
  levels: { grammar: 'A2', vocabRecognition: 'A2', vocabProduction: 'A2', collocations: 'A2', reading: 'A2', listening: 'A2' },
  levelChangedAt: { grammar: 0, vocabRecognition: 0, vocabProduction: 0, collocations: 0, reading: 0, listening: 0 },
  weakGrammar: [], onboardedAt: 0, lastTestAt: 0,
}

function renderView(mode: 'read' | 'listen', onDone = vi.fn()) {
  render(
    <MemoryRouter>
      <ProfileContext.Provider value={{ profile, reload: async () => {} }}>
        <ReadingView textId="t1" mode={mode} onDone={onDone} />
      </ProfileContext.Provider>
    </MemoryRouter>,
  )
  return onDone
}

beforeEach(async () => {
  current.text = baseText()
  spoken.calls = []
  spoken.fail = false
  await Promise.all(db.tables.map((t) => t.clear()))
})

describe('ReadingView (read)', () => {
  it('tapping «decided» opens the card for «decide» and adds it to the cards', async () => {
    const user = userEvent.setup()
    renderView('read')
    await user.click(await screen.findByRole('button', { name: 'decided' }))
    const sheet = await screen.findByRole('dialog', { name: 'Слово decided' })
    expect(within(sheet).getByRole('heading', { name: 'decide' })).toBeInTheDocument()
    expect(within(sheet).getByText('решать')).toBeInTheDocument()
    expect(within(sheet).getByText('decide to do')).toBeInTheDocument()
    await user.click(within(sheet).getByRole('button', { name: 'В карточки' }))
    await waitFor(async () => expect(await db.cards.where('itemId').equals('decide').count()).toBeGreaterThan(0))
  })

  it('a glossary phrase is found by a word inside it; unknown words say «Нет в словаре»', async () => {
    const user = userEvent.setup()
    renderView('read')
    await user.click(await screen.findByRole('button', { name: 'wrong' }))
    const sheet = await screen.findByRole('dialog')
    expect(within(sheet).getByRole('heading', { name: 'take the wrong train' })).toBeInTheDocument()
    await user.click(within(sheet).getByRole('button', { name: 'Закрыть' }))
    await user.click(screen.getByRole('button', { name: 'late' }))
    expect(await screen.findByText('Нет в словаре')).toBeInTheDocument()
  })

  it('plays sentence by sentence and shows the silent-mode hint', async () => {
    const user = userEvent.setup()
    renderView('read')
    await screen.findByRole('button', { name: 'decided' })
    expect(screen.getByText(/Не слышно\?/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Слушать' }))
    await waitFor(() => expect(spoken.calls.map((c) => c.text)).toEqual([
      'I decided to leave.', 'I took the wrong train.', 'It was late.',
    ]))
  })

  it('a speech failure shows a short message and the text stays usable', async () => {
    spoken.fail = true
    const user = userEvent.setup()
    renderView('read')
    await user.click(await screen.findByRole('button', { name: 'Слушать' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Озвучка не сработала')
    expect(spoken.calls).toHaveLength(1) // the player stopped after the failed sentence
    expect(screen.getByRole('button', { name: 'Слушать' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'decided' })).toBeInTheDocument()
  })

  it('translation of the current sentence toggles', async () => {
    const user = userEvent.setup()
    renderView('read')
    await user.click(await screen.findByRole('button', { name: 'late' }))
    await user.click(screen.getByRole('button', { name: 'Закрыть' }))
    await user.click(screen.getByRole('button', { name: 'Показать перевод' }))
    expect(screen.getByText('Было поздно.')).toBeInTheDocument()
  })

  it('goes text → analysis → questions → written retell and marks the text read', async () => {
    const user = userEvent.setup()
    const onDone = renderView('read')
    const next = await screen.findByRole('button', { name: 'Дальше' })
    vi.mocked(window.scrollTo).mockClear()
    await user.click(next)
    expect(await screen.findByText('сесть не на тот поезд')).toBeInTheDocument()
    expect(window.scrollTo).toHaveBeenCalledWith(0, 0) // разбор начинается сверху, а не с середины
    expect(screen.getByRole('link', { name: /Past Simple/ })).toHaveAttribute('href', '/grammar/past-simple')
    await user.click(screen.getByRole('button', { name: 'В карточки' }))
    await waitFor(async () => expect(await db.cards.where('itemId').equals('p-wrong-train').count()).toBeGreaterThan(0))
    await user.click(screen.getByRole('button', { name: 'Дальше' }))
    expect(await screen.findByText('Where did he go?')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'coast' }))
    await user.click(screen.getByRole('button', { name: 'Проверить' }))
    await user.click(await screen.findByRole('button', { name: 'Дальше' }))
    await user.click(await screen.findByRole('button', { name: 'Письменно' }))
    await user.type(screen.getByRole('textbox'), 'I took a train.')
    await user.click(screen.getByRole('button', { name: 'Показать образец' }))
    await user.click(screen.getByRole('button', { name: 'Готово' }))
    await user.click(await screen.findByRole('button', { name: 'Дальше' }))
    await waitFor(() => expect(onDone).toHaveBeenCalledTimes(1))
    const row = await db.progress.get('text:t1')
    expect(row?.value).toBe(true)
    expect(row?.at).toBeGreaterThan(0)
  })
})

describe('ReadingView (listen)', () => {
  it('hides the text until the questions are answered', async () => {
    const user = userEvent.setup()
    renderView('listen')
    expect(await screen.findByRole('heading', { name: 'Аудирование' })).toBeInTheDocument()
    expect(screen.queryByText('decided')).not.toBeInTheDocument()
    expect(screen.queryByText('The Wrong Train')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'К вопросам' }))
    expect(await screen.findByText('Where did he go?')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'decided' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'coast' }))
    await user.click(screen.getByRole('button', { name: 'Проверить' }))
    await user.click(await screen.findByRole('button', { name: 'Дальше' }))
    expect(await screen.findByRole('button', { name: 'decided' })).toBeInTheDocument()
  })

  it('dialogue sentences are spoken with a voice per speaker', async () => {
    current.text = baseText({
      genre: 'dialogue',
      sentences: [
        { en: 'Hi, Tom.', speaker: 'Anna', para: 0 },
        { en: 'Hi, Anna.', speaker: 'Tom', para: 0 },
      ],
    })
    const user = userEvent.setup()
    renderView('listen')
    await user.click(await screen.findByRole('button', { name: 'Слушать' }))
    await waitFor(() => expect(spoken.calls).toHaveLength(2))
    expect(spoken.calls.map((c) => (c.voice as { name: string }).name)).toEqual(['v-Anna', 'v-Tom'])
  })
})

describe('ReadingLibrary', () => {
  const renderLib = async () => {
    await db.progress.put({ key: 'text:t1', value: true, at: 5 })
    render(
      <MemoryRouter initialEntries={['/reading']}>
        <Routes><Route path="reading" element={<ReadingLibrary />} /></Routes>
      </MemoryRouter>,
    )
  }

  it('lists texts with a read mark and links to read / listen modes', async () => {
    const user = userEvent.setup()
    await renderLib()
    const link = await screen.findByRole('link', { name: /The Wrong Train/ })
    expect(link).toHaveAttribute('href', '/reading/t1')
    expect(within(link).getByText('Прочитано')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Слушать' }))
    expect(screen.getByRole('link', { name: /The Wrong Train/ })).toHaveAttribute('href', '/reading/t1?mode=listen')
  })

  it('filters by level', async () => {
    const user = userEvent.setup()
    await renderLib()
    await screen.findByRole('link', { name: /At Work/ })
    await user.selectOptions(screen.getByLabelText('Уровень'), 'B1')
    expect(screen.queryByRole('link', { name: /The Wrong Train/ })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: /At Work/ })).toBeInTheDocument()
  })

  it('the minimal pairs tab runs the exercises', async () => {
    const user = userEvent.setup()
    await renderLib()
    await user.click(await screen.findByRole('button', { name: 'Похожие звуки' }))
    expect(await screen.findByText('Что ты слышишь?')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'ship' })).toBeInTheDocument()
  })
})
