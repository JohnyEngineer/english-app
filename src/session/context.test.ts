import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import 'fake-indexeddb/auto'
import { createDb, type AppDb } from '../db/db'
import { saveProfile, type Profile } from '../db/kv'
import type { ContentIndex } from '../content/schema'
import { currentUnit, loadSessionContext, UNIT_STEPS } from './context'
import { buildDailySession } from './buildDailySession'

const ex = (id: string, type = 'gapFill', ruleKey = 'r') =>
  ({ id, level: 'A2', skill: 'grammar', ruleKey, type, status: 'reviewed' })

vi.mock('../content/loader', () => ({
  loadIndex: vi.fn(),
  loadUnit: vi.fn(),
  loadGrammar: vi.fn(),
  loadText: vi.fn(),
  loadAllWords: vi.fn(),
  loadAllPhrases: vi.fn(),
}))
import * as loader from '../content/loader'

const index: ContentIndex = {
  version: 1,
  topics: [
    { id: 'work', titleRu: 'Работа', group: 'daily', minLevel: 'A1', goals: ['work'] },
    { id: 'cafe', titleRu: 'Кафе', group: 'daily', minLevel: 'A1', goals: ['speak'] },
  ],
  grammar: [
    { id: 'g-b', title: 'B', level: 'A2', order: 5 },
    { id: 'g-a', title: 'A', level: 'A2', order: 1 },
    { id: 'g-weak', title: 'W', level: 'A2', order: 9 },
  ],
  texts: [{ id: 't1', title: 'T', level: 'A2', topics: [], genre: 'story' }],
  units: [
    { id: 'work-A2', topicId: 'work', level: 'A2' },
    { id: 'cafe-A2', topicId: 'cafe', level: 'A2' },
    { id: 'cafe-C1', topicId: 'cafe', level: 'C1' },
  ],
}

const profile = (over: Partial<Profile> = {}): Profile => ({
  goal: 'speak',
  levels: { grammar: 'A2', vocabRecognition: 'A2', vocabProduction: 'A2', collocations: 'A2', reading: 'A2', listening: 'A2' },
  levelChangedAt: {} as Profile['levelChangedAt'],
  weakGrammar: [],
  onboardedAt: new Date(2026, 11, 10, 9).getTime(),
  lastTestAt: 0,
  ...over,
})

describe('currentUnit', () => {
  it('exports the unit steps (ruling R4)', () => {
    expect(UNIT_STEPS).toEqual(['words', 'phrases', 'texts', 'speaking', 'writing', 'discussion'])
  })
  it('picks the first unit of the goal topic, within speaking level', () => {
    expect(currentUnit(index, profile(), new Set())).toBe('cafe-A2')
    expect(currentUnit(index, profile({ goal: 'work' }), new Set())).toBe('work-A2')
  })
  it('skips completed units and keeps a partly done unit current', () => {
    const done = new Set(UNIT_STEPS.map((s) => `unit:cafe-A2:${s}`))
    expect(currentUnit(index, profile(), done)).toBe('work-A2')
    expect(currentUnit(index, profile(), new Set(['unit:cafe-A2:words']))).toBe('cafe-A2')
  })
  it('returns null when everything is done or above level', () => {
    const done = new Set(['cafe-A2', 'work-A2'].flatMap((u) => UNIT_STEPS.map((s) => `unit:${u}:${s}`)))
    expect(currentUnit(index, profile(), done)).toBeNull()
  })
})

const range12 = () => Array.from({ length: 12 }, (_, i) => ex(`x${i}`))

describe('loadSessionContext', () => {
  let db: AppDb
  let n = 0
  beforeEach(async () => {
    db = createDb(`ctx-db-${++n}-${Math.random()}`)
    vi.mocked(loader.loadIndex).mockResolvedValue(index)
    vi.mocked(loader.loadUnit).mockResolvedValue({
      id: 'cafe-A2', topicId: 'cafe', level: 'A2',
      wordIds: ['w1', 'w2'], phraseIds: ['p1'], conversationPhraseIds: [], textIds: ['t1'],
      writing: [], speaking: { phrases: [ex('s1', 'speakPhrase')], fourThreeTwo: { question: '', model: '', usefulPhrases: [] } },
      discussion: [], status: 'reviewed',
    } as never)
    vi.mocked(loader.loadAllWords).mockResolvedValue([
      { id: 'w1', level: 'A1' }, { id: 'w2', level: 'B2' },
    ] as never)
    vi.mocked(loader.loadAllPhrases).mockResolvedValue([{ id: 'p1', level: 'A2' }] as never)
    vi.mocked(loader.loadText).mockResolvedValue({
      id: 't1', level: 'A2', sentences: [{ en: 'one two three', para: 0 }, { en: 'four five', para: 0 }],
    } as never)
    vi.mocked(loader.loadGrammar).mockImplementation(async (id: string) => ({
      id, exercises: [ex(`${id}-1`, 'gapFill', id), ex(`${id}-self`, 'selfCheck', id)],
    }) as never)
    await saveProfile(db, profile())
  })
  afterEach(async () => {
    db.close()
    await db.delete()
  })

  it('empty database gives a non-empty session (review focus 3)', async () => {
    const now = new Date(2026, 11, 12, 20)
    const c = await loadSessionContext(db, now)
    expect(c.unitId).toBe('cafe-A2')
    expect(c.dayIndex).toBe(2)
    expect(c.newCandidates.map((x) => x.itemId)).toEqual(['w1', 'w2', 'p1'])
    expect(c.newCandidates[0]).toEqual({ itemId: 'w1', itemType: 'word', level: 'A1' })
    expect(c.texts).toEqual([{ id: 't1', level: 'A2', words: 5, read: false, readAt: undefined }])
    expect(c.grammarPool.map((e) => e.id)).toEqual(['g-a-1'])
    expect(c.speakPool.map((e) => e.id)).toEqual(['s1'])
    expect(c.unitTextIds).toEqual(['t1'])
    expect(buildDailySession(c, 15).map((b) => b.kind)).toEqual(['new', 'grammar', 'input', 'fluency'])
  })

  it('excludes items with cards, marks read texts, prefers weak grammar, loads due cards and mistakes', async () => {
    await saveProfile(db, profile({ weakGrammar: ['g-weak'] }))
    const now = new Date(2026, 11, 12, 20)
    const card = (id: string, itemId: string, due: number) => ({
      id, itemId, itemType: 'word' as const, kind: 'recall' as const, fsrs: {} as never, due, suspended: false, known: false,
    })
    await db.cards.bulkAdd([card('w1:recall', 'w1', 1), card('x:recall', 'x', now.getTime() + 1e9)])
    await db.progress.put({ key: 'text:t1', value: true, at: 777 })
    await db.mistakes.put({ id: 'm1', ruleKey: 'g-weak', addedAt: 1, lastWrongAt: 1, successDays: [] })
    const c = await loadSessionContext(db, now)
    expect(c.newCandidates.map((x) => x.itemId)).toEqual(['w2', 'p1'])
    expect(c.dueCardIds).toEqual(['w1:recall'])
    expect(c.texts[0]).toMatchObject({ read: true, readAt: 777 })
    expect(c.grammarPool.map((e) => e.id)).toEqual(['g-weak-1'])
    expect(c.mistakeExercises).toEqual([{ mistakeId: 'm1', exerciseId: 'g-weak-1' }])
  })

  const mk = (id: string, ruleKey: string, lastWrongAt: number) =>
    ({ id, ruleKey, addedAt: 1, lastWrongAt, successDays: [] })
  const grammarWith = (extra: Record<string, unknown[]> = {}) =>
    vi.mocked(loader.loadGrammar).mockImplementation(async (id: string) => ({
      id, exercises: extra[id] ?? [ex(`${id}-1`, 'gapFill', id), ex(`${id}-2`, 'gapFill', id)],
    }) as never)

  it('a mistake whose ruleKey is a phrase id resolves via the unit writing', async () => {
    vi.mocked(loader.loadUnit).mockResolvedValue({
      id: 'cafe-A2', topicId: 'cafe', level: 'A2', wordIds: [], phraseIds: [], conversationPhraseIds: [], textIds: [],
      writing: [ex('wr1', 'selfCheck', 'p-order')], speaking: { phrases: [], fourThreeTwo: {} }, discussion: [], status: 'reviewed',
    } as never)
    await db.mistakes.put(mk('m1', 'p-order', 1))
    const c = await loadSessionContext(db, new Date(2026, 11, 12))
    expect(c.mistakeExercises).toEqual([{ mistakeId: 'm1', exerciseId: 'wr1' }])
    const g = buildDailySession(c, 15).find((b) => b.kind === 'grammar') as { mistakeIds: string[]; exerciseIds: string[] }
    expect(g.mistakeIds).toEqual(['m1'])
    expect(g.exerciseIds[0]).toBe('wr1')
  })

  it('a mistake from another grammar topic resolves by id === ruleKey', async () => {
    await db.mistakes.put(mk('m1', 'g-b', 1))
    const c = await loadSessionContext(db, new Date(2026, 11, 12))
    expect(c.mistakeExercises).toEqual([{ mistakeId: 'm1', exerciseId: 'g-b-1' }])
  })

  it('a mistake can resolve via a text question', async () => {
    vi.mocked(loader.loadText).mockResolvedValue({
      id: 't1', level: 'A2', sentences: [{ en: 'a', para: 0 }], questions: [ex('q1', 'gapFill', 'q-rule')],
    } as never)
    await db.mistakes.put(mk('m1', 'q-rule', 1))
    expect((await loadSessionContext(db, new Date(2026, 11, 12))).mistakeExercises).toEqual([
      { mistakeId: 'm1', exerciseId: 'q1' },
    ])
  })

  it('25 old unmatchable mistakes do not block one matchable new one', async () => {
    for (let i = 0; i < 25; i++) await db.mistakes.put(mk(`old${i}`, `nothing${i}`, i))
    await db.mistakes.put(mk('fresh', 'g-b', 1000))
    const c = await loadSessionContext(db, new Date(2026, 11, 12))
    expect(c.mistakeExercises).toEqual([{ mistakeId: 'fresh', exerciseId: 'g-b-1' }])
  })

  it('answering the first 6 exercises correctly changes the next grammar pool', async () => {
    grammarWith({ 'g-a': range12() })
    const day1 = await loadSessionContext(db, new Date(2026, 11, 12))
    expect(day1.grammarPool.slice(0, 6).map((e) => e.id)).toEqual(range12().slice(0, 6).map((e) => e.id))
    for (const [i, e] of range12().slice(0, 6).entries()) {
      await db.answers.add({ exerciseId: e.id, skill: 'grammar', level: 'A2', ruleKey: 'g-a', correct: true, at: i })
    }
    const day2 = await loadSessionContext(db, new Date(2026, 11, 13))
    expect(day2.grammarPool.slice(0, 6).map((e) => e.id)).toEqual(range12().slice(6).map((e) => e.id))
  })

  it('previously wrong exercises come before correct ones', async () => {
    grammarWith({ 'g-a': range12().slice(0, 3) })
    await db.answers.bulkAdd([
      { exerciseId: 'x0', skill: 'grammar', level: 'A2', ruleKey: 'g-a', correct: true, at: 1 },
      { exerciseId: 'x1', skill: 'grammar', level: 'A2', ruleKey: 'g-a', correct: false, at: 2 },
    ])
    const c = await loadSessionContext(db, new Date(2026, 11, 12))
    expect(c.grammarPool.map((e) => e.id)).toEqual(['x2', 'x1', 'x0'])
  })

  it('a done topic is skipped in favor of the next by order', async () => {
    for (let i = 0; i < 20; i++) {
      await db.answers.add({ exerciseId: `a${i}`, skill: 'grammar', level: 'A2', ruleKey: 'g-a', correct: true, at: i })
    }
    const c = await loadSessionContext(db, new Date(2026, 11, 12))
    expect(c.grammarPool.map((e) => e.id)).toEqual(['g-b-1'])
  })

  it('a weak topic below the grammar level is chosen first', async () => {
    vi.mocked(loader.loadIndex).mockResolvedValue({
      ...index, grammar: [...index.grammar, { id: 'g-low', title: 'L', level: 'A1', order: 50 }],
    })
    await saveProfile(db, profile({ weakGrammar: ['g-low'] }))
    const c = await loadSessionContext(db, new Date(2026, 11, 12))
    expect(c.grammarPool.map((e) => e.id)).toEqual(['g-low-1'])
  })

  it('a weak topic answered well after the last test is no longer picked every day', async () => {
    await saveProfile(db, profile({ weakGrammar: ['g-weak'], lastTestAt: 1000 }))
    for (let i = 0; i < 20; i++) {
      await db.answers.add({ exerciseId: `w${i}`, skill: 'grammar', level: 'A2', ruleKey: 'g-weak', correct: true, at: 2000 + i })
    }
    const c = await loadSessionContext(db, new Date(2026, 11, 12))
    expect(c.grammarPool.map((e) => e.id)).toEqual(['g-a-1'])
  })

  it('a completed unit advances to the next one via progress keys', async () => {
    for (const s of UNIT_STEPS) await db.progress.put({ key: `unit:cafe-A2:${s}`, value: true, at: 1 })
    const c = await loadSessionContext(db, new Date(2026, 11, 12))
    expect(c.unitId).toBe('work-A2')
  })

  it('after the current unit\'s words all have cards, the new block offers the next unit\'s words', async () => {
    vi.mocked(loader.loadUnit).mockImplementation(async (id: string) => ({
      id, topicId: id === 'cafe-A2' ? 'cafe' : 'work', level: 'A2',
      wordIds: id === 'cafe-A2' ? ['w1', 'w2'] : ['w3'], phraseIds: id === 'cafe-A2' ? ['p1'] : [],
      conversationPhraseIds: [], textIds: ['t1'], writing: [],
      speaking: { phrases: [ex(`${id}-s1`, 'speakPhrase')], fourThreeTwo: { question: '', model: '', usefulPhrases: [] } },
      discussion: [], status: 'reviewed',
    }) as never)
    vi.mocked(loader.loadAllWords).mockResolvedValue([
      { id: 'w1', level: 'A1' }, { id: 'w2', level: 'B2' }, { id: 'w3', level: 'A2' },
    ] as never)
    const card = (itemId: string) => ({
      id: `${itemId}:recall`, itemId, itemType: 'word' as const, kind: 'recall' as const, fsrs: {} as never,
      due: Date.now() + 1e9, suspended: false, known: false,
    })
    await db.cards.bulkPut([card('w1'), card('w2'), card('p1')])
    const c = await loadSessionContext(db, new Date(2026, 11, 12))
    expect(c.unitId).toBe('cafe-A2')
    expect(c.newCandidates).toEqual([{ itemId: 'w3', itemType: 'word', level: 'A2' }])
    expect(c.newUnitId).toBe('work-A2')
    const block = buildDailySession(c, 15).find((b) => b.kind === 'new')
    expect(block).toEqual({ kind: 'new', unitId: 'work-A2', items: [{ itemId: 'w3', itemType: 'word', mode: 'quickSort' }] })
  })

  it('the new block names the current unit while it still has new items', async () => {
    const c = await loadSessionContext(db, new Date(2026, 11, 12))
    expect(c.newUnitId).toBe('cafe-A2')
    expect(buildDailySession(c, 15).find((b) => b.kind === 'new')).toMatchObject({ unitId: 'cafe-A2' })
  })

  it('throws a clear error without a profile', async () => {
    await db.kv.delete('profile')
    await expect(loadSessionContext(db, new Date())).rejects.toThrow('Профиль')
  })
})
