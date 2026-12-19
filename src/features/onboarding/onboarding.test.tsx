import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { LEVELS, SKILLS, levelIndex, type Level, type Skill } from '../../content/levels'
import type { Exercise } from '../../content/schema'
import { db } from '../../db/db'
import { getProfile, getSettings, getTestHistory, saveProfile, type Profile } from '../../db/kv'
import { ProfileContext } from '../../profile'
import { ErrorBoundary } from '../../ui/ErrorBoundary'

vi.mock('../../speech/tts', () => ({
  speak: async () => {},
  listEnglishVoices: async () => [],
  currentVoices: () => [],
  cancelSpeech: () => {},
  pickVoice: () => undefined,
}))

const content = vi.hoisted(() => ({ bank: [] as unknown[], bankFails: false }))
vi.mock('../../content/loader', async () => {
  const actual = await vi.importActual<typeof import('../../content/loader')>('../../content/loader')
  return {
    ...actual,
    loadTestBank: async () => {
      if (content.bankFails) throw new actual.ContentError('fetch test/bank.json failed')
      return content.bank
    },
    loadIndex: async () => ({
      version: 1, topics: [], texts: [], units: [],
      grammar: [{ id: 'past-perfect', title: 'Past Perfect', level: 'B1', order: 35 }],
    }),
  }
})

import { LevelTest } from './LevelTest'
import { Onboarding } from './Onboarding'
import { TestResults } from './TestResults'
import { TestRunner } from './TestRunner'
import { profileAfterMonthly, profileFromPlacement } from './testProfile'

const choice = (level: Level, n: number, skill: Skill = 'grammar', ruleKey = 'past-perfect'): Exercise =>
  ({
    id: `${skill}-${level}-${n}`, type: 'choice', level, skill, ruleKey, status: 'reviewed',
    prompt: 'Выбери.', question: `q-${skill}-${level}-${n}`, options: ['right', 'wrong'], answerIndex: 0,
  }) as Exercise

const grammarBank = (): Exercise[] => [
  choice('A1', 1), choice('A1', 2), choice('A2', 1), choice('A2', 2),
  choice('B1', 1), choice('B1', 2), choice('B1', 3),
  choice('B2', 1), choice('B2', 2), choice('B2', 3), choice('C1', 1),
]

const rnd = () => 0
const allLevels = (l: Level) => Object.fromEntries(SKILLS.map((s) => [s, l])) as Record<Skill, Level>

const questionLevel = () => {
  const m = /^q-\w+-(A1|A2|B1|B2|C1|C2)-\d+$/.exec(screen.getByText(/^q-/).textContent ?? '')
  return m![1] as Level
}

/** Отвечает верно до B1 включительно, выше — неверно, пока тест не закончится. */
async function answerUntilDone(user: ReturnType<typeof userEvent.setup>, rightUpTo: Level) {
  for (let i = 0; i < 40; i++) {
    const q = screen.queryByText(/^q-/)
    if (!q) return
    const right = levelIndex(questionLevel()) <= levelIndex(rightUpTo)
    await user.click(screen.getByRole('button', { name: right ? 'right' : 'wrong' }))
    await user.click(screen.getByRole('button', { name: 'Проверить' }))
    const next = await screen.findByRole('button', { name: 'Дальше' })
    await user.click(next)
    await waitFor(() => expect(next.isConnected).toBe(false))
  }
}

const profile = (over: Partial<Profile> = {}): Profile => ({
  goal: 'work',
  levels: allLevels('A2'),
  levelChangedAt: Object.fromEntries(SKILLS.map((s) => [s, 100])) as Record<Skill, number>,
  weakGrammar: ['old-rule'],
  onboardedAt: 100,
  lastTestAt: 100,
  ...over,
})

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()))
  content.bank = grammarBank()
  content.bankFails = false
})

describe('profile from test result', () => {
  const outcome = (levels: Record<Skill, Level>, answered: Partial<Record<Skill, number>> = {}) => ({
    levels, overall: 'A2' as Level, weakGrammar: ['past-perfect'],
    answered: Object.fromEntries(SKILLS.map((s) => [s, answered[s] ?? 3])) as Record<Skill, number>,
  })

  it('placement sets every skill level timestamp and both dates', () => {
    const p = profileFromPlacement('travel', outcome(allLevels('B1')), 5000)
    expect(p).toMatchObject({ goal: 'travel', onboardedAt: 5000, lastTestAt: 5000, weakGrammar: ['past-perfect'] })
    expect(p.levels).toEqual(allLevels('B1'))
    expect(Object.keys(p.levelChangedAt).sort()).toEqual([...SKILLS].sort())
    expect(Object.values(p.levelChangedAt).every((t) => t === 5000)).toBe(true)
  })

  it('monthly re-test touches levelChangedAt only for changed skills and keeps unanswered skills', () => {
    const levels = { ...allLevels('A2'), grammar: 'B1' as Level, reading: 'A1' as Level }
    const next = profileAfterMonthly(profile(), outcome(levels, { reading: 0 }), 9000)
    expect(next.levels.grammar).toBe('B1')
    expect(next.levels.reading).toBe('A2') // нет заданий в банке: уровень сохраняется
    expect(next.levelChangedAt.grammar).toBe(9000)
    expect(next.levelChangedAt.reading).toBe(100)
    expect(next.levelChangedAt.listening).toBe(100)
    expect(next.lastTestAt).toBe(9000)
    expect(next.onboardedAt).toBe(100)
    expect(next.weakGrammar).toEqual(['past-perfect'])
  })

  it('monthly re-test without grammar answers keeps the old weak grammar list', () => {
    const o = { ...outcome(allLevels('A2'), { grammar: 0 }), weakGrammar: [] }
    expect(profileAfterMonthly(profile(), o, 9000).weakGrammar).toEqual(['old-rule'])
  })
})

describe('TestRunner', () => {
  it('places the user at B1 when answers are right up to B1 and wrong above, without writing answer rows', async () => {
    const onFinish = vi.fn()
    const user = userEvent.setup()
    render(<TestRunner mode="placement" onFinish={onFinish} rnd={rnd} />)
    await screen.findByText(/^q-/)
    await answerUntilDone(user, 'B1')
    await waitFor(() => expect(onFinish).toHaveBeenCalledTimes(1))
    const res = onFinish.mock.calls[0][0]
    expect(res.levels.grammar).toBe('B1')
    // навыки без заданий в банке не роняют тест
    expect(res.levels.listening).toBe('A1')
    expect(res.answered.listening).toBe(0)
    expect(await db.answers.count()).toBe(0)
    expect(await db.mistakes.count()).toBe(0)
    expect(await db.kv.get('test:inProgress')).toBeUndefined()
  })

  it('resumes an interrupted test on the same item, or restarts on request', async () => {
    const user = userEvent.setup()
    const first = render(<TestRunner mode="placement" onFinish={vi.fn()} rnd={rnd} />)
    await screen.findByText(/^q-/)
    await user.click(screen.getByRole('button', { name: 'right' }))
    await user.click(screen.getByRole('button', { name: 'Проверить' }))
    await user.click(await screen.findByRole('button', { name: 'Дальше' }))
    await waitFor(async () => expect(((await db.kv.get('test:inProgress'))?.value as { run: { turn: number } }).run.turn).toBe(1))
    const pending = `q-${((await db.kv.get('test:inProgress'))?.value as { pending: { itemId: string } }).pending.itemId}`
    first.unmount()

    // другой rnd: без сохранённого задания выбор мог бы отличаться
    render(<TestRunner mode="placement" onFinish={vi.fn()} rnd={() => 0.99} />)
    await user.click(await screen.findByRole('button', { name: 'Продолжить тест' }))
    expect((await screen.findByText(/^q-/)).textContent).toBe(pending)
  })

  it('starts over from «Начать заново»', async () => {
    const user = userEvent.setup()
    const first = render(<TestRunner mode="placement" onFinish={vi.fn()} rnd={rnd} />)
    await screen.findByText(/^q-/)
    await user.click(screen.getByRole('button', { name: 'right' }))
    await user.click(screen.getByRole('button', { name: 'Проверить' }))
    await user.click(await screen.findByRole('button', { name: 'Дальше' }))
    await screen.findByText(/^q-/)
    await waitFor(async () => expect(((await db.kv.get('test:inProgress'))?.value as { run: { turn: number } }).run.turn).toBe(1))
    first.unmount()

    render(<TestRunner mode="placement" onFinish={vi.fn()} rnd={rnd} />)
    await user.click(await screen.findByRole('button', { name: 'Начать заново' }))
    await screen.findByText(/^q-/)
    expect(questionLevel()).toBe('A2')
    expect(((await db.kv.get('test:inProgress'))?.value as { run: { turn: number } }).run.turn).toBe(0)
  })

  it('a bank that fails to load shows «Проверь интернет»', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    content.bankFails = true
    render(
      <ErrorBoundary>
        <TestRunner mode="placement" onFinish={vi.fn()} rnd={rnd} />
      </ErrorBoundary>,
    )
    expect(await screen.findByRole('alert')).toHaveTextContent('Проверь интернет')
    vi.mocked(console.error).mockRestore()
  })

  it('finishes at once with an empty bank', async () => {
    content.bank = []
    const onFinish = vi.fn()
    render(<TestRunner mode="placement" onFinish={onFinish} rnd={rnd} />)
    await waitFor(() => expect(onFinish).toHaveBeenCalledTimes(1))
    expect(onFinish.mock.calls[0][0].levels).toEqual(allLevels('A1'))
  })

  it('monthly mode starts from the current levels', async () => {
    render(<TestRunner mode="monthly" start={allLevels('B2')} onFinish={vi.fn()} rnd={rnd} />)
    await screen.findByText(/^q-/)
    expect(questionLevel()).toBe('B2')
    const saved = (await db.kv.get('test:inProgress'))?.value as { mode: string; run: { maxPerSkill: number } }
    expect(saved.mode).toBe('monthly')
    expect(saved.run.maxPerSkill).toBe(6)
  })
})

describe('TestResults', () => {
  const result = { levels: { ...allLevels('A2'), grammar: 'B1' as Level }, overall: 'A2' as Level, weakGrammar: ['past-perfect', 'unknown-rule'] }

  it('shows levels, overall level and weak topics by title', async () => {
    render(
      <MemoryRouter>
        <TestResults result={result} />
      </MemoryRouter>,
    )
    expect(screen.getAllByRole('progressbar')).toHaveLength(6)
    expect(screen.getByText('Общий уровень')).toBeTruthy()
    expect(await screen.findByText('Past Perfect')).toBeTruthy()
    expect(screen.queryByText('unknown-rule')).toBeNull()
  })

  it('marks growth against the previous result with a word, not only an arrow', () => {
    render(
      <MemoryRouter>
        <TestResults result={result} previous={allLevels('A2')} />
      </MemoryRouter>,
    )
    expect(screen.getByText(/Грамматика: A2 → B1/)).toBeTruthy()
    expect(screen.getByText('Вырос')).toBeTruthy()
  })
})

function renderOnboarding(reload = vi.fn(async () => {})) {
  const user = userEvent.setup()
  render(
    <ProfileContext.Provider value={{ profile: undefined, reload }}>
      <MemoryRouter initialEntries={['/onboarding']}>
        <Routes>
          <Route path="/onboarding" element={<Onboarding rnd={rnd} />} />
          <Route path="/" element={<p>home-screen</p>} />
        </Routes>
      </MemoryRouter>
    </ProfileContext.Provider>,
  )
  return { user, reload }
}

describe('Onboarding', () => {
  it('"Нет, совсем с нуля" saves an all-A1 zero profile with no test', async () => {
    const { user, reload } = renderOnboarding()
    await user.click(await screen.findByRole('button', { name: 'Начать' }))
    await user.click(screen.getByRole('button', { name: 'Работа' }))
    await user.click(screen.getByRole('button', { name: '25 минут' }))
    await user.click(screen.getByRole('button', { name: 'Дальше' }))
    await user.click(screen.getByRole('button', { name: 'Нет, совсем с нуля' }))
    expect(await screen.findByText(/На экран „Домой“/)).toBeTruthy()
    const p = (await getProfile(db))!
    expect(p.goal).toBe('zero')
    expect(p.levels).toEqual(allLevels('A1'))
    expect(Object.values(p.levelChangedAt).every((t) => t > 0)).toBe(true)
    expect(p.onboardedAt).toBeGreaterThan(0)
    expect((await getSettings(db)).sessionMinutes).toBe(25)
    expect(reload).toHaveBeenCalled()
    expect(screen.queryByText(/^q-/)).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Готово' }))
    expect(await screen.findByText('home-screen')).toBeTruthy()
  })

  it('goal «С нуля» skips the question and the test', async () => {
    const { user } = renderOnboarding()
    await user.click(await screen.findByRole('button', { name: 'Начать' }))
    await user.click(screen.getByRole('button', { name: 'С нуля' }))
    await user.click(screen.getByRole('button', { name: 'Дальше' }))
    expect(await screen.findByText(/На экран „Домой“/)).toBeTruthy()
    expect((await getProfile(db))!.goal).toBe('zero')
  })

  it('runs the test, saves the profile with results and history', async () => {
    const { user, reload } = renderOnboarding()
    await user.click(await screen.findByRole('button', { name: 'Начать' }))
    await user.click(screen.getByRole('button', { name: 'Путешествия' }))
    await user.click(screen.getByRole('button', { name: 'Дальше' }))
    await user.click(screen.getByRole('button', { name: 'Да, проверим уровень' }))
    await screen.findByText(/^q-/)
    await answerUntilDone(user, 'B1')
    expect(await screen.findByText('Общий уровень')).toBeTruthy()
    const p = (await getProfile(db))!
    expect(p.goal).toBe('travel')
    expect(p.levels.grammar).toBe('B1')
    expect(Object.keys(p.levelChangedAt)).toHaveLength(6)
    expect((await getTestHistory(db))).toHaveLength(1)
    expect(reload).toHaveBeenCalled()
    expect(await db.kv.get('onboarding:draft')).toBeUndefined()
    await user.click(screen.getByRole('button', { name: 'Дальше' }))
    expect(await screen.findByText(/На экран „Домой“/)).toBeTruthy()
  })

  it('after closing mid-test it returns to the test and offers to continue', async () => {
    const first = renderOnboarding()
    await first.user.click(await screen.findByRole('button', { name: 'Начать' }))
    await first.user.click(screen.getByRole('button', { name: 'Работа' }))
    await first.user.click(screen.getByRole('button', { name: 'Дальше' }))
    await first.user.click(screen.getByRole('button', { name: 'Да, проверим уровень' }))
    await screen.findByText(/^q-/)
    await first.user.click(screen.getByRole('button', { name: 'right' }))
    await first.user.click(screen.getByRole('button', { name: 'Проверить' }))
    await first.user.click(await screen.findByRole('button', { name: 'Дальше' }))
    await screen.findByText(/^q-/)
    await waitFor(async () => expect(((await db.kv.get('test:inProgress'))?.value as { run: { turn: number } }).run.turn).toBe(1))
    document.body.innerHTML = ''

    const second = renderOnboarding()
    expect(await screen.findByRole('button', { name: 'Продолжить тест' })).toBeTruthy()
    await second.user.click(screen.getByRole('button', { name: 'Продолжить тест' }))
    await screen.findByText(/^q-/)
    await answerUntilDone(second.user, 'B1')
    await waitFor(async () => expect((await getProfile(db))?.goal).toBe('work'))
  })
})

describe('LevelTest (monthly)', () => {
  it('updates levels, changed-at for changed skills, lastTestAt and weak grammar, and shows growth', async () => {
    await saveProfile(db, profile({ levels: allLevels('A2') }))
    const reload = vi.fn(async () => {})
    const user = userEvent.setup()
    render(
      <ProfileContext.Provider value={{ profile: profile({ levels: allLevels('A2') }), reload }}>
        <MemoryRouter>
          <LevelTest rnd={rnd} />
        </MemoryRouter>
      </ProfileContext.Provider>,
    )
    await screen.findByText(/^q-/)
    await answerUntilDone(user, 'B1')
    await screen.findByText('Общий уровень')
    const p = (await getProfile(db))!
    expect(p.levels.grammar).toBe('B1')
    expect(p.levels.listening).toBe('A2') // в банке нет заданий: не сбрасывается
    expect(p.levelChangedAt.grammar).toBeGreaterThan(100)
    expect(p.levelChangedAt.listening).toBe(100)
    expect(p.lastTestAt).toBeGreaterThan(100)
    expect(p.weakGrammar).not.toContain('old-rule')
    expect(await getTestHistory(db)).toHaveLength(1)
    expect(reload).toHaveBeenCalled()
    expect(screen.getByText(/Грамматика: A2 → B1/)).toBeTruthy()
  })
})

void LEVELS
