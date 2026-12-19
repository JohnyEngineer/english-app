import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ContentIndex } from '../content/schema'
import { createDb, type AppDb } from '../db/db'
import { getProfile, saveProfile, saveSettings, type Profile } from '../db/kv'
import { streak } from '../practice/streak'

vi.mock('../content/loader', () => ({
  loadIndex: vi.fn(),
  loadUnit: vi.fn(),
  loadGrammar: vi.fn(),
  loadText: vi.fn(),
  loadAllWords: vi.fn(),
  loadAllPhrases: vi.fn(),
}))
import * as loader from '../content/loader'
import { advance, completeSession, getOrCreateSession, getSession, sessionKey } from './sessionStore'

const ex = (id: string, type = 'gapFill', ruleKey = 'r') =>
  ({ id, level: 'A2', skill: 'grammar', ruleKey, type, status: 'reviewed' })

const index: ContentIndex = {
  version: 1,
  topics: [{ id: 'cafe', titleRu: 'Кафе', group: 'daily', minLevel: 'A1', goals: ['speak'] }],
  grammar: [{ id: 'g-a', title: 'A', level: 'A2', order: 1 }],
  texts: [{ id: 't1', title: 'T', level: 'A2', topics: [], genre: 'story' }],
  units: [{ id: 'cafe-A2', topicId: 'cafe', level: 'A2' }],
}

const profile = (): Profile => ({
  goal: 'speak',
  levels: { grammar: 'A2', vocabRecognition: 'A2', vocabProduction: 'A2', collocations: 'A2', reading: 'A2', listening: 'A2' },
  levelChangedAt: { grammar: 0, vocabRecognition: 0, vocabProduction: 0, collocations: 0, reading: 0, listening: 0 },
  weakGrammar: [],
  onboardedAt: new Date(2026, 11, 10, 9).getTime(),
  lastTestAt: 0,
})

/** Упражнения темы g-a: смена префикса показывает, собран ли план заново. */
const grammarExercises = (prefix: string) => {
  vi.mocked(loader.loadGrammar).mockImplementation(async (id: string) => ({
    id, exercises: [ex(`${prefix}-1`, 'gapFill', id), ex(`${prefix}-2`, 'choice', id)],
  }) as never)
}

const day1 = new Date(2026, 11, 12, 9)
const day1Evening = new Date(2026, 11, 12, 22)
const day2 = new Date(2026, 11, 13, 8)

let db: AppDb
let n = 0
beforeEach(async () => {
  db = createDb(`store-db-${++n}-${Math.random()}`)
  vi.mocked(loader.loadIndex).mockResolvedValue(index)
  vi.mocked(loader.loadUnit).mockResolvedValue({
    id: 'cafe-A2', topicId: 'cafe', level: 'A2',
    wordIds: ['w1'], phraseIds: [], conversationPhraseIds: [], textIds: ['t1'],
    writing: [ex('wr1', 'selfCheck', 'p-order')],
    speaking: { phrases: [ex('s1', 'speakPhrase')], fourThreeTwo: { question: '', model: '', usefulPhrases: [] } },
    discussion: [], status: 'reviewed',
  } as never)
  vi.mocked(loader.loadAllWords).mockResolvedValue([{ id: 'w1', level: 'B1' }] as never)
  vi.mocked(loader.loadAllPhrases).mockResolvedValue([] as never)
  vi.mocked(loader.loadText).mockResolvedValue({
    id: 't1', level: 'A2', sentences: [{ en: 'one two three', para: 0 }], questions: [],
  } as never)
  grammarExercises('a')
  await saveProfile(db, profile())
})
afterEach(async () => {
  db.close()
  await db.delete()
})

describe('getOrCreateSession', () => {
  it('first day with an empty database builds a non-empty plan (review focus 3)', async () => {
    const s = await getOrCreateSession(db, day1)
    expect(s.date).toBe('2026-12-12')
    expect(s.blocks.map((b) => b.kind)).toEqual(['new', 'grammar', 'input', 'fluency'])
    expect(s.position).toEqual({ block: 0, item: 0 })
    expect(s.done).toBe(false)
    expect(s.minutes).toBe(15)
  })

  it('returns the same plan twice in a day even when the data behind it changed (review focus 2)', async () => {
    const first = await getOrCreateSession(db, day1)
    grammarExercises('b')
    await saveSettings(db, { sessionMinutes: 25 })
    const again = await getOrCreateSession(db, day1Evening)
    expect(again.blocks).toEqual(first.blocks)
    expect(again.minutes).toBe(15)
    const grammar = again.blocks.find((b) => b.kind === 'grammar')
    expect(grammar).toMatchObject({ exerciseIds: ['a-1', 'a-2'] })
  })

  it('builds a new plan on the next day and drops the old one', async () => {
    const first = await getOrCreateSession(db, day1)
    await advance(db, first.date, { block: 1, item: 1 })
    grammarExercises('b')
    const next = await getOrCreateSession(db, day2)
    expect(next.date).toBe('2026-12-13')
    expect(next.position).toEqual({ block: 0, item: 0 })
    expect(next.blocks.find((b) => b.kind === 'grammar')).toMatchObject({ exerciseIds: ['b-1', 'b-2'] })
    expect(await db.kv.get(sessionKey('2026-12-13'))).toBeDefined()
    expect(await db.kv.get(sessionKey('2026-12-12'))).toBeUndefined()
  })

  it('stores the exercises the plan needs, including a mistake substitute from a unit', async () => {
    await db.mistakes.put({ id: 'm1', ruleKey: 'p-order', addedAt: 1, lastWrongAt: 1, successDays: [] })
    const s = await getOrCreateSession(db, day1)
    expect(s.blocks.find((b) => b.kind === 'grammar')).toEqual({
      kind: 'grammar', exerciseIds: ['wr1', 'a-1', 'a-2'], mistakeIds: ['m1'],
    })
    expect(s.exercises.map((e) => e.id).sort()).toEqual(['a-1', 'a-2', 's1', 'wr1'])
  })

  it('two parallel calls on a new day settle on one stored plan', async () => {
    const [a, b] = await Promise.all([getOrCreateSession(db, day1), getOrCreateSession(db, day1)])
    expect(b).toEqual(a)
    expect(await getSession(db, '2026-12-12')).toEqual(a)
  })
})

describe('advance and completeSession', () => {
  it('advance + reopen on the same day resumes at the saved position', async () => {
    const s = await getOrCreateSession(db, day1)
    await advance(db, s.date, { block: 2, item: 0 })
    const reopened = await getOrCreateSession(db, day1Evening)
    expect(reopened.position).toEqual({ block: 2, item: 0 })
    expect(reopened.blocks).toEqual(s.blocks)
  })

  it('completeSession marks the day done (streak 1), keeps active time and re-evaluates levels', async () => {
    const s = await getOrCreateSession(db, day1)
    await db.days.put({ date: s.date, sessionDone: false, activeMs: 5000 })
    for (let i = 0; i < 20; i++) {
      await db.answers.add({ exerciseId: `e${i}`, skill: 'grammar', level: 'A2', ruleKey: 'g-a', correct: true, at: 100 + i })
    }
    await completeSession(db, s.date, day1Evening.getTime())
    expect(await db.days.get(s.date)).toEqual({ date: s.date, sessionDone: true, activeMs: 5000 })
    const done = (await db.days.toArray()).filter((d) => d.sessionDone).map((d) => d.date)
    expect(streak(done, s.date)).toBe(1)
    expect((await getSession(db, s.date))?.done).toBe(true)
    expect((await getProfile(db))?.levels.grammar).toBe('B1')
    // завершённое занятие при повторном открытии остаётся завершённым, новое не собирается
    expect((await getOrCreateSession(db, day1Evening)).done).toBe(true)
  })
})
