import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useCallback, useState, type ReactNode } from 'react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Exercise, Word } from '../../content/schema'
import { db } from '../../db/db'
import { getProfile, saveProfile, type Profile } from '../../db/kv'
import { ProfileContext } from '../../profile'
import type { Block } from '../../session/buildDailySession'
import { getSession, sessionKey, type DailySession } from '../../session/sessionStore'
import { applyCardReview, introduceItem } from '../../srs/cards'

vi.mock('../../speech/tts', () => ({
  speak: async () => {},
  listEnglishVoices: async () => [],
  currentVoices: () => [],
  cancelSpeech: () => {},
  pickVoice: () => undefined,
  assignVoices: () => new Map(),
}))

// сбой записи зачёта ошибки m1 (остальные вызовы — настоящие)
const mistakeFail = vi.hoisted(() => ({ n: 0 }))
vi.mock('../../practice/mistakes', async () => {
  const actual = await vi.importActual<typeof import('../../practice/mistakes')>('../../practice/mistakes')
  return {
    ...actual,
    recordMistakeSuccess: async (...a: Parameters<typeof actual.recordMistakeSuccess>) => {
      if (a[1] === 'm1' && mistakeFail.n > 0) {
        mistakeFail.n--
        throw new Error('quota')
      }
      return actual.recordMistakeSuccess(...a)
    },
  }
})

const content = vi.hoisted(() => ({ words: [] as unknown[], unitWords: [] as string[] }))
vi.mock('../../content/loader', async () => {
  const actual = await vi.importActual<typeof import('../../content/loader')>('../../content/loader')
  return {
    ...actual,
    loadAllWords: async () => content.words,
    loadAllPhrases: async () => [],
    loadUnit: async (id: string) => ({
      id, topicId: 'cafe', level: 'A2', wordIds: content.unitWords, phraseIds: [], conversationPhraseIds: [],
      textIds: [], writing: [], speaking: { phrases: [], fourThreeTwo: { question: '', model: '', usefulPhrases: [] } },
      discussion: [], status: 'reviewed',
    }),
    loadIndex: async () => ({
      version: 1, topics: [], units: [], grammar: [],
      texts: [{ id: 't1', title: 'The Wrong Train', level: 'A2', topics: [], genre: 'story' }],
    }),
    loadText: async (id: string) => ({
      id, title: 'The Wrong Train', level: 'A2', topics: [], genre: 'story',
      sentences: [{ en: 'I took the wrong train.', para: 0 }], glossary: [], allowList: [],
      analysis: { expressions: [], grammar: [] }, questions: [], retell: { keywords: [], model: '' }, status: 'reviewed',
    }),
  }
})

import { HomeScreen } from '../home/HomeScreen'
import { SessionRunner } from './SessionRunner'

const decide = {
  id: 'decide', en: 'decide', pos: 'verb', ipa: '/dɪˈsaɪd/', ru: [{ tr: 'решать' }],
  collocations: ['decide to do'], examples: [{ en: 'I decided to stay home.', ru: 'Я решил остаться дома.' }],
  family: [], forms: ['decides', 'decided', 'deciding'], register: 'neutral', level: 'A2', topics: [], status: 'reviewed',
} as Word
const decision = {
  id: 'decision', en: 'decision', pos: 'noun', ipa: '/dɪˈsɪʒn/', ru: [{ tr: 'решение' }],
  collocations: [], examples: [{ en: 'It was a hard decision.', ru: 'Это было трудное решение.' }],
  family: [], forms: ['decisions'], register: 'neutral', level: 'B1', topics: [], status: 'reviewed',
} as Word
const table = {
  id: 'table', en: 'table', pos: 'noun', ipa: '/ˈteɪbl/', ru: [{ tr: 'стол' }], collocations: [],
  examples: [{ en: 'The table is big.', ru: 'Стол большой.' }], family: [], forms: ['tables'],
  register: 'neutral', level: 'A1', topics: [], status: 'reviewed',
} as Word

const choice = (id: string, ruleKey = 'g-a'): Exercise =>
  ({
    id, type: 'choice', level: 'A2', skill: 'grammar', ruleKey, status: 'reviewed',
    prompt: 'Выбери.', question: `q-${id}`, options: ['right', 'wrong'], answerIndex: 0,
  }) as Exercise

const profile: Profile = {
  goal: 'speak',
  levels: { grammar: 'A2', vocabRecognition: 'A2', vocabProduction: 'A2', collocations: 'A2', reading: 'A2', listening: 'A2' },
  levelChangedAt: { grammar: 0, vocabRecognition: 0, vocabProduction: 0, collocations: 0, reading: 0, listening: 0 },
  weakGrammar: [],
  onboardedAt: new Date(2026, 11, 10).getTime(),
  lastTestAt: new Date(2026, 11, 10).getTime(),
  lastBackupAt: new Date(2026, 11, 10).getTime(),
}

const TODAY = '2026-12-12'
const NOW = new Date(2026, 11, 12, 9)

async function seed(blocks: Block[], over: Partial<DailySession> = {}) {
  const s: DailySession = {
    date: TODAY, minutes: 15, blocks, exercises: [choice('e1'), choice('e2')],
    position: { block: 0, item: 0 }, done: false, ...over,
  }
  await db.kv.put({ key: sessionKey(TODAY), value: s })
}

/** Как в App: reload перечитывает профиль из базы. */
const profileReload = { fails: false }

function LiveProfile({ initial, children }: { initial: Profile; children: ReactNode }) {
  const [p, setP] = useState(initial)
  const reload = useCallback(async () => {
    if (profileReload.fails) throw new Error('db read failed')
    const fresh = await getProfile(db)
    if (fresh) setP(fresh)
  }, [])
  return <ProfileContext.Provider value={{ profile: p, reload }}>{children}</ProfileContext.Provider>
}

function renderApp(path = '/session', p: Profile = profile) {
  return render(
    <LiveProfile initial={p}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/" element={<HomeScreen />} />
          <Route path="/session" element={<SessionRunner />} />
        </Routes>
      </MemoryRouter>
    </LiveProfile>,
  )
}

async function answer(user: ReturnType<typeof userEvent.setup>, option: 'right' | 'wrong') {
  await user.click(screen.getByRole('button', { name: option }))
  await user.click(screen.getByRole('button', { name: 'Проверить' }))
  const next = await screen.findByRole('button', { name: 'Дальше' })
  await user.click(next)
  await waitFor(() => expect(next.isConnected).toBe(false))
}

const grammarAndText: Block[] = [
  { kind: 'grammar', exerciseIds: ['e1', 'e2'], mistakeIds: ['m1'] },
  { kind: 'input', textId: 't1', mode: 'read' },
]

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(NOW)
  await Promise.all(db.tables.map((t) => t.clear()))
  await saveProfile(db, profile)
  profileReload.fails = false
  content.words = [decide, decision, table]
  content.unitWords = []
})
afterEach(() => {
  vi.useRealTimers()
})

describe('SessionRunner', () => {
  it('saves the position after every step and resumes there after reopening (review focus 2)', async () => {
    await seed(grammarAndText)
    const user = userEvent.setup()
    const view = renderApp()
    expect(await screen.findByText('q-e1')).toBeInTheDocument()
    expect(screen.getByText('Грамматика, задание 1 из 2')).toBeInTheDocument()
    await answer(user, 'right')
    expect(await screen.findByText('q-e2')).toBeInTheDocument()
    await waitFor(async () => expect((await getSession(db, TODAY))?.position).toEqual({ block: 0, item: 1 }))
    view.unmount()

    renderApp()
    expect(await screen.findByText('q-e2')).toBeInTheDocument()
    expect(screen.queryByText('q-e1')).not.toBeInTheDocument()
  })

  it('shows the session progress in the top bar', async () => {
    await seed(grammarAndText)
    renderApp()
    await screen.findByText('q-e1')
    expect(screen.getByRole('progressbar', { name: 'Занятие' })).toHaveAttribute('aria-valuenow', '0')
  })

  it('a correct substitute exercise also counts as a success for the mistake it re-asks', async () => {
    await db.mistakes.put({ id: 'm1', ruleKey: 'other-rule', addedAt: 1, lastWrongAt: 1, successDays: [] })
    await seed(grammarAndText)
    const user = userEvent.setup()
    renderApp()
    await screen.findByText('q-e1')
    await answer(user, 'right')
    await screen.findByText('q-e2')
    await waitFor(async () => expect((await db.mistakes.get('m1'))?.successDays).toEqual([TODAY]))
  })

  it('a wrong substitute resets the mistake: right, wrong, right keeps it pending; a second right day resolves it', async () => {
    await db.mistakes.put({ id: 'm1', ruleKey: 'other-rule', addedAt: 1, lastWrongAt: 1, successDays: [] })
    const user = userEvent.setup()
    const playDay = async (day: number, option: 'right' | 'wrong') => {
      vi.setSystemTime(new Date(2026, 11, day, 9))
      const date = `2026-12-${day}`
      await db.kv.put({
        key: sessionKey(date),
        value: {
          date, minutes: 15, exercises: [choice('e1')], position: { block: 0, item: 0 }, done: false,
          blocks: [{ kind: 'grammar', exerciseIds: ['e1'], mistakeIds: ['m1'] }, { kind: 'input', textId: 't1', mode: 'read' }],
        } satisfies DailySession,
      })
      const view = renderApp()
      await screen.findByText('q-e1')
      await answer(user, option)
      await screen.findByText('The Wrong Train')
      view.unmount()
    }
    await playDay(12, 'right')
    expect((await db.mistakes.get('m1'))?.successDays).toEqual(['2026-12-12'])
    await playDay(13, 'wrong')
    expect(await db.mistakes.get('m1')).toMatchObject({ successDays: [], addedAt: 1, ruleKey: 'other-rule' })
    expect((await db.mistakes.get('m1'))?.lastWrongAt).toBe(new Date(2026, 11, 13, 9).getTime())
    await playDay(14, 'right')
    expect((await db.mistakes.get('m1'))?.successDays).toEqual(['2026-12-14'])
    await playDay(15, 'right')
    expect(await db.mistakes.get('m1')).toBeUndefined()
  })

  it('a failed mistake credit is shown and can be retried before moving on', async () => {
    await db.mistakes.put({ id: 'm1', ruleKey: 'other-rule', addedAt: 1, lastWrongAt: 1, successDays: [] })
    mistakeFail.n = 1
    await seed(grammarAndText)
    const user = userEvent.setup()
    renderApp()
    await screen.findByText('q-e1')
    await user.click(screen.getByRole('button', { name: 'right' }))
    await user.click(screen.getByRole('button', { name: 'Проверить' }))
    await user.click(await screen.findByRole('button', { name: 'Дальше' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Не удалось сохранить ответ')
    expect((await getSession(db, TODAY))?.position).toEqual({ block: 0, item: 0 })
    await user.click(screen.getByRole('button', { name: 'Повторить' }))
    expect(await screen.findByText('q-e2')).toBeInTheDocument()
    expect((await db.mistakes.get('m1'))?.successDays).toEqual([TODAY])
  })

  it('a fresh exercise after the substitutes does not credit any mistake', async () => {
    await db.mistakes.put({ id: 'm1', ruleKey: 'other-rule', addedAt: 1, lastWrongAt: 1, successDays: [] })
    await seed(grammarAndText, { position: { block: 0, item: 1 } })
    const user = userEvent.setup()
    renderApp()
    await screen.findByText('q-e2')
    await answer(user, 'right')
    await screen.findByText('The Wrong Train')
    expect((await db.mistakes.get('m1'))?.successDays).toEqual([])
  })

  it('«Прервать занятие» goes home and keeps the position', async () => {
    await seed(grammarAndText, { position: { block: 0, item: 1 } })
    const user = userEvent.setup()
    renderApp()
    await screen.findByText('q-e2')
    await user.click(screen.getByRole('button', { name: 'Прервать занятие' }))
    expect(await screen.findByRole('link', { name: /Продолжить/ })).toBeInTheDocument()
    expect((await getSession(db, TODAY))?.position).toEqual({ block: 0, item: 1 })
  })

  it('the reading step is marked done after the text and the retell, and the last block finishes the session', async () => {
    await seed([{ kind: 'input', textId: 't1', mode: 'read' }])
    const user = userEvent.setup()
    renderApp()
    expect(await screen.findByText('The Wrong Train')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'train' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Дальше' }))
    await user.click(await screen.findByRole('button', { name: 'Пропустить пересказ' }))
    expect(await screen.findByRole('heading', { name: 'Занятие готово' })).toBeInTheDocument()
    expect(await screen.findByText(/1 день подряд/)).toBeInTheDocument()
    await waitFor(async () => expect((await db.days.get(TODAY))?.sessionDone).toBe(true))
    expect((await getSession(db, TODAY))?.done).toBe(true)
    expect((await db.progress.get('text:t1'))?.value).toBe(true)
  })

  it('finishing reloads the profile: home shows a level raised by updateLevels', async () => {
    for (const skill of ['grammar', 'vocabRecognition', 'vocabProduction', 'collocations', 'reading', 'listening'] as const) {
      for (let i = 0; i < 20; i++) {
        await db.answers.add({ exerciseId: `${skill}-${i}`, skill, level: 'A2', ruleKey: 'r', correct: true, at: 100 + i })
      }
    }
    await seed([{ kind: 'input', textId: 't1', mode: 'read' }])
    const user = userEvent.setup()
    renderApp()
    await user.click(await screen.findByRole('button', { name: 'Дальше' }))
    await user.click(await screen.findByRole('button', { name: 'Пропустить пересказ' }))
    await user.click(await screen.findByRole('link', { name: 'На главную' }))
    await screen.findByText('Общий уровень')
    expect(await screen.findByText('B1')).toBeInTheDocument()
    expect(screen.queryByText('A2')).not.toBeInTheDocument()
  })

  it('a failed profile reload after finishing still shows the finish screen', async () => {
    profileReload.fails = true
    await seed([{ kind: 'input', textId: 't1', mode: 'read' }])
    const user = userEvent.setup()
    renderApp()
    await user.click(await screen.findByRole('button', { name: 'Дальше' }))
    await user.click(await screen.findByRole('button', { name: 'Пропустить пересказ' }))
    expect(await screen.findByRole('heading', { name: 'Занятие готово' })).toBeInTheDocument()
    expect((await getSession(db, TODAY))?.done).toBe(true)
    expect((await db.days.get(TODAY))?.sessionDone).toBe(true)
  })

  it('the retell block records (or continues without the microphone) and finishes with «Готово»', async () => {
    await seed([
      { kind: 'fluency', activity: 'retell', refIds: ['t1'] },
      { kind: 'input', textId: 't1', mode: 'listen' },
    ])
    const user = userEvent.setup()
    renderApp()
    expect(await screen.findByRole('heading', { name: 'Пересказ' })).toBeInTheDocument()
    // в jsdom нет MediaRecorder: приложение предлагает продолжить без записи
    await user.click(await screen.findByRole('button', { name: 'Начать запись' }))
    await user.click(await screen.findByRole('button', { name: 'Продолжить без записи' }))
    await user.click(screen.getByRole('button', { name: 'Готово' }))
    expect(await screen.findByRole('heading', { name: 'Аудирование' })).toBeInTheDocument()
  })

  it('reopening a finished session shows the finish screen', async () => {
    await seed(grammarAndText, { done: true, position: { block: 2, item: 0 } })
    renderApp()
    expect(await screen.findByRole('heading', { name: 'Занятие готово' })).toBeInTheDocument()
  })

  it('«Знаю отлично» in the review block skips the item’s other cards', async () => {
    const past = new Date(NOW.getTime() - 60_000)
    await introduceItem(db, decide, 'word', 'B1', past)
    await introduceItem(db, table, 'word', 'B1', past)
    await seed([
      { kind: 'review', cardIds: ['decide:recall', 'table:recall', 'decide:speak'] },
      { kind: 'input', textId: 't1', mode: 'read' },
    ])
    const user = userEvent.setup()
    renderApp()
    await user.type(await screen.findByLabelText('Твой ответ'), 'decide')
    await user.click(screen.getByRole('button', { name: 'Проверить' }))
    await user.click(await screen.findByRole('button', { name: 'Знаю отлично' }))
    expect(await screen.findByText('стол')).toBeInTheDocument()
    await waitFor(async () => expect((await getSession(db, TODAY))?.position).toEqual({ block: 0, item: 1 }))
    await user.type(screen.getByLabelText('Твой ответ'), 'table')
    await user.click(screen.getByRole('button', { name: 'Проверить' }))
    await user.click(await screen.findByRole('button', { name: 'Дальше' }))
    // decide:speak пропущена — сразу следующий блок
    expect(await screen.findByText('The Wrong Train')).toBeInTheDocument()
  })

  it('a card already reviewed via «Повторить» is skipped in the review block and gets no second log', async () => {
    const past = new Date(NOW.getTime() - 60_000)
    await introduceItem(db, decide, 'word', 'B1', past)
    await introduceItem(db, table, 'word', 'B1', past)
    await seed([
      { kind: 'review', cardIds: ['decide:recall', 'table:recall'] },
      { kind: 'input', textId: 't1', mode: 'read' },
    ])
    // карточку уже повторили на /review после того, как план занятия был составлен
    await applyCardReview(db, 'decide:recall', 3, NOW)
    expect(await db.reviewLogs.where('cardId').equals('decide:recall').count()).toBe(1)
    const user = userEvent.setup()
    renderApp()
    expect(await screen.findByText('стол')).toBeInTheDocument()
    expect(screen.getByText('Повторение, карточка 2 из 2')).toBeInTheDocument()
    await user.type(screen.getByLabelText('Твой ответ'), 'table')
    await user.click(screen.getByRole('button', { name: 'Проверить' }))
    await user.click(await screen.findByRole('button', { name: 'Дальше' }))
    expect(await screen.findByText('The Wrong Train')).toBeInTheDocument()
    expect(await db.reviewLogs.where('cardId').equals('decide:recall').count()).toBe(1)
  })

  it('a reviewed card before the saved position keeps later indices aligned on resume', async () => {
    const past = new Date(NOW.getTime() - 60_000)
    await introduceItem(db, decide, 'word', 'B1', past)
    await introduceItem(db, table, 'word', 'B1', past)
    await seed(
      [
        { kind: 'review', cardIds: ['decide:recall', 'table:recall'] },
        { kind: 'input', textId: 't1', mode: 'read' },
      ],
      { position: { block: 0, item: 1 } },
    )
    await applyCardReview(db, 'decide:recall', 3, NOW)
    renderApp()
    expect(await screen.findByText('стол')).toBeInTheDocument()
    expect(screen.getByText('Повторение, карточка 2 из 2')).toBeInTheDocument()
  })

  it('the new block introduces a word (cards created) and then runs the quick sort', async () => {
    await seed([
      {
        kind: 'new',
        items: [
          { itemId: 'decision', itemType: 'word', mode: 'introduce' },
          { itemId: 'table', itemType: 'word', mode: 'quickSort' },
          { itemId: 'decide', itemType: 'word', mode: 'quickSort' },
        ],
      },
    ])
    const user = userEvent.setup()
    renderApp()
    expect(await screen.findByRole('heading', { name: 'decision' })).toBeInTheDocument()
    expect(screen.getByText('Новое слово 1 из 1')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Дальше' }))
    await waitFor(async () => expect(await db.cards.where('itemId').equals('decision').count()).toBeGreaterThan(0))
    expect(await screen.findByText('Слово 1 из 2')).toBeInTheDocument()
    await waitFor(async () => expect((await getSession(db, TODAY))?.position).toEqual({ block: 0, item: 1 }))
  })

  it('finishing the new block marks the unit\'s words step once all its words have cards', async () => {
    content.unitWords = ['table', 'decide']
    await introduceItem(db, decide, 'word', 'A2', NOW)
    await seed([
      { kind: 'new', unitId: 'u1', items: [{ itemId: 'table', itemType: 'word', mode: 'quickSort' }] },
      { kind: 'input', textId: 't1', mode: 'read' },
    ])
    const user = userEvent.setup()
    renderApp()
    await user.type(await screen.findByLabelText('Твой ответ'), 'table')
    await user.click(screen.getByRole('button', { name: 'Проверить' }))
    await user.click(await screen.findByRole('button', { name: 'Дальше' }))
    expect(await screen.findByText('The Wrong Train')).toBeInTheDocument()
    await waitFor(async () => expect(await db.progress.get('unit:u1:words')).toBeDefined())
    expect(await db.progress.get('unit:u1:phrases')).toBeDefined()
  })

  it('the words step stays open while some of the unit\'s words have no cards', async () => {
    content.unitWords = ['table', 'decide']
    await seed([
      { kind: 'new', unitId: 'u1', items: [{ itemId: 'table', itemType: 'word', mode: 'quickSort' }] },
      { kind: 'input', textId: 't1', mode: 'read' },
    ])
    const user = userEvent.setup()
    renderApp()
    await user.type(await screen.findByLabelText('Твой ответ'), 'table')
    await user.click(screen.getByRole('button', { name: 'Проверить' }))
    await user.click(await screen.findByRole('button', { name: 'Дальше' }))
    expect(await screen.findByText('The Wrong Train')).toBeInTheDocument()
    await waitFor(async () => expect((await getSession(db, TODAY))?.position).toEqual({ block: 1, item: 0 }))
    expect(await db.progress.get('unit:u1:words')).toBeUndefined()
  })

  it('a quick sort resumed after reopening skips words that already got cards', async () => {
    await introduceItem(db, table, 'word', 'A2', NOW)
    await seed(
      [
        {
          kind: 'new',
          items: [
            { itemId: 'table', itemType: 'word', mode: 'quickSort' },
            { itemId: 'decide', itemType: 'word', mode: 'quickSort' },
          ],
        },
      ],
    )
    renderApp()
    expect(await screen.findByText('Слово 1 из 1')).toBeInTheDocument()
    expect(screen.getByText('решать')).toBeInTheDocument()
  })
})

describe('HomeScreen', () => {
  it('offers today’s session with its length and blocks', async () => {
    await seed(grammarAndText)
    renderApp('/')
    const today = await screen.findByRole('link', { name: /Занятие на сегодня/ })
    expect(today).toHaveAttribute('href', '/session')
    expect(within(today).getByText('Начать')).toBeInTheDocument()
    expect(within(today).getByText('~15 мин · 2 блока')).toBeInTheDocument()
    expect(within(today).getByText('Грамматика')).toBeInTheDocument()
    expect(await within(today).findByText('The Wrong Train')).toBeInTheDocument()
  })

  it('shows «Продолжить» for a started session', async () => {
    await seed(grammarAndText, { position: { block: 0, item: 1 } })
    renderApp('/')
    expect(await screen.findByRole('link', { name: /Продолжить/ })).toBeInTheDocument()
  })

  it('shows «Готово» for a finished session and the streak', async () => {
    await seed(grammarAndText, { done: true, position: { block: 2, item: 0 } })
    await db.days.bulkPut([
      { date: '2026-12-11', sessionDone: true, activeMs: 0 },
      { date: TODAY, sessionDone: true, activeMs: 0 },
    ])
    renderApp('/')
    expect(await screen.findByText('Готово')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /Занятие на сегодня/ })).not.toBeInTheDocument()
    expect(await screen.findByText('2 дня подряд')).toBeInTheDocument()
    expect(screen.getByText('Общий уровень')).toBeInTheDocument()
  })

  it('shows due cards and mistakes counts', async () => {
    await seed(grammarAndText)
    await introduceItem(db, table, 'word', 'A2', new Date(NOW.getTime() - 60_000))
    await db.mistakes.bulkPut([
      { id: 'm1', ruleKey: 'r', addedAt: 1, lastWrongAt: 1, successDays: [] },
      { id: 'm2', ruleKey: 'r', addedAt: 1, lastWrongAt: 1, successDays: [] },
      { id: 'm3', ruleKey: 'r', addedAt: 1, lastWrongAt: 1, successDays: [] },
    ])
    renderApp('/')
    expect(await screen.findByRole('link', { name: /Повторить\s*2 карточки/ })).toHaveAttribute('href', '/review')
    expect(screen.getByText('Ошибки на отработку').closest('li')).toHaveTextContent('3')
  })

  it('shows the monthly test, backup and install banners when due', async () => {
    await seed(grammarAndText)
    const old = { ...profile, lastTestAt: new Date(2026, 10, 1).getTime(), lastBackupAt: new Date(2026, 10, 1).getTime() }
    renderApp('/', old)
    expect(await screen.findByRole('link', { name: 'Пройти тест' })).toHaveAttribute('href', '/test')
    expect(screen.getByRole('link', { name: 'Сохранить копию' })).toHaveAttribute('href', '/settings')
    expect(screen.getByText(/На экран „Домой“/)).toBeInTheDocument()
  })

  it('hides the test and backup banners when they are not due', async () => {
    await seed(grammarAndText)
    renderApp('/')
    await screen.findByRole('link', { name: /Занятие на сегодня/ })
    expect(screen.queryByRole('link', { name: 'Пройти тест' })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Сохранить копию' })).not.toBeInTheDocument()
  })
})
