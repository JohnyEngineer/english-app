import { describe, expect, it } from 'vitest'
import type { Exercise } from '../content/schema'
import type { Level } from '../content/levels'
import type { Profile } from '../db/kv'
import { buildDailySession, type Block, type SessionContext } from './buildDailySession'

const profile = (lv: Level = 'A2'): Profile => ({
  goal: 'speak',
  levels: {
    grammar: lv, vocabRecognition: lv, vocabProduction: lv, collocations: lv, reading: lv, listening: lv,
  },
  levelChangedAt: {} as Profile['levelChangedAt'],
  weakGrammar: [],
  onboardedAt: 0,
  lastTestAt: 0,
})
const ex = (id: string, ruleKey = 'r', type = 'gapFill') =>
  ({ id, level: 'A2', skill: 'grammar', ruleKey, type }) as unknown as Exercise
const pair = (mistakeId: string, exerciseId: string) => ({ mistakeId, exerciseId })
const range = (n: number, p: string) => Array.from({ length: n }, (_, i) => `${p}${i}`)

function ctx(over: Partial<SessionContext> = {}): SessionContext {
  return {
    profile: profile(),
    dueCardIds: [],
    newCandidates: [],
    mistakeExercises: [],
    grammarPool: [],
    texts: [],
    speakPool: [],
    unitId: null,
    newUnitId: null,
    unitTextIds: [],
    dayIndex: 0,
    ...over,
  }
}
const kind = <K extends Block['kind']>(bs: Block[], k: K) => bs.find((b) => b.kind === k) as Extract<Block, { kind: K }> | undefined

describe('buildDailySession', () => {
  it('caps review by minutes (100 due, 15 min -> 45)', () => {
    const bs = buildDailySession(ctx({ dueCardIds: range(100, 'c') }), 15)
    expect(kind(bs, 'review')!.cardIds).toHaveLength(45)
    expect(kind(buildDailySession(ctx({ dueCardIds: range(100, 'c') }), 10), 'review')!.cardIds).toHaveLength(30)
    expect(kind(buildDailySession(ctx({ dueCardIds: range(100, 'c') }), 25), 'review')!.cardIds).toHaveLength(75)
  })

  it('has no review block without due cards', () => {
    expect(kind(buildDailySession(ctx(), 15), 'review')).toBeUndefined()
  })

  it('empty first day still builds new, grammar, input, fluency', () => {
    const c = ctx({
      unitId: 'cafe-A2',
      unitTextIds: ['t1'],
      newCandidates: range(20, 'w').map((itemId) => ({ itemId, itemType: 'word' as const, level: 'A2' as Level })),
      grammarPool: range(10, 'g').map((id) => ex(id, id)),
      texts: [{ id: 't1', level: 'A2', words: 80, read: false }],
      speakPool: range(10, 's').map((id) => ex(id, id, 'speakPhrase')),
    })
    const kinds = buildDailySession(c, 15).map((b) => b.kind)
    expect(kinds).toEqual(['new', 'grammar', 'input', 'fluency'])
  })

  it('3 mistakes at 15 min -> 3 mistakeIds and 3 exerciseIds (pool holds only those)', () => {
    const c = ctx({
      mistakeExercises: [pair('m1', 'e1'), pair('m2', 'e2'), pair('m3', 'e3')],
      grammarPool: [ex('e1', 'a'), ex('e2', 'b'), ex('e3', 'c')],
    })
    const g = kind(buildDailySession(c, 15), 'grammar')!
    expect(g.mistakeIds).toEqual(['m1', 'm2', 'm3'])
    expect(g.exerciseIds).toHaveLength(3)
  })

  it('mistakes take at most half the norm, their exercises first, rest fresh without duplicates', () => {
    const c = ctx({
      mistakeExercises: range(5, 'm').map((id, i) => pair(id, `e${i}`)),
      grammarPool: [...range(5, 'e').map((id, i) => ex(id, `k${i}`)), ...range(5, 'f').map((id) => ex(id, 'other'))],
    })
    const g = kind(buildDailySession(c, 15), 'grammar')!
    expect(g.mistakeIds).toEqual(['m0', 'm1', 'm2'])
    expect(g.exerciseIds).toHaveLength(6)
    expect(g.exerciseIds.slice(0, 3)).toEqual(['e0', 'e1', 'e2'])
    expect(new Set(g.exerciseIds).size).toBe(6)
  })

  it('excludes selfCheck from fresh exercises; mistake exercises stay paired by index', () => {
    const c = ctx({
      mistakeExercises: [pair('m1', 'wr1')],
      grammarPool: [ex('s1', 'r', 'selfCheck'), ex('e1', 'r')],
    })
    const g = kind(buildDailySession(c, 10), 'grammar')!
    expect(g.mistakeIds).toEqual(['m1'])
    expect(g.exerciseIds).toEqual(['wr1', 'e1'])
  })

  it('grammar norm per duration', () => {
    const c = ctx({ grammarPool: range(30, 'g').map((id) => ex(id, id)) })
    expect(kind(buildDailySession(c, 10), 'grammar')!.exerciseIds).toHaveLength(4)
    expect(kind(buildDailySession(c, 25), 'grammar')!.exerciseIds).toHaveLength(10)
  })

  it('above level -> introduce (norm), at/below level -> quickSort (2x norm)', () => {
    const c = ctx({
      newCandidates: [
        { itemId: 'eq', itemType: 'word' as const, level: 'A2' as Level },
        ...range(30, 'lo').map((itemId) => ({ itemId, itemType: 'word' as const, level: 'A1' as Level })),
        ...range(30, 'hi').map((itemId) => ({ itemId, itemType: 'phrase' as const, level: 'B2' as Level })),
      ],
    })
    const items = kind(buildDailySession(c, 15), 'new')!.items
    expect(items.filter((i) => i.mode === 'introduce')).toHaveLength(8)
    expect(items.filter((i) => i.mode === 'quickSort')).toHaveLength(16)
    expect(items.find((i) => i.itemId === 'hi0')).toMatchObject({ itemType: 'phrase', mode: 'introduce' })
    expect(items.find((i) => i.itemId === 'lo0')!.mode).toBe('quickSort')
    expect(items.find((i) => i.itemId === 'eq')!.mode).toBe('quickSort')
  })

  it('phrases split by the collocations level, words by the vocabProduction level', () => {
    const p = profile('A2')
    p.levels.collocations = 'B1'
    const c = ctx({
      profile: p,
      newCandidates: [
        { itemId: 'w', itemType: 'word', level: 'B1' },
        { itemId: 'p', itemType: 'phrase', level: 'B1' },
      ],
    })
    const items = kind(buildDailySession(c, 15), 'new')!.items
    expect(items.find((i) => i.itemId === 'w')!.mode).toBe('introduce')
    expect(items.find((i) => i.itemId === 'p')!.mode).toBe('quickSort')
  })

  it('10 min fluency is speakPhrases with 5 refIds', () => {
    const c = ctx({ speakPool: range(10, 's').map((id) => ex(id)) })
    expect(kind(buildDailySession(c, 10), 'fluency')).toEqual({
      kind: 'fluency', activity: 'speakPhrases', refIds: ['s0', 's1', 's2', 's3', 's4'],
    })
  })

  it('15 min fluency alternates by dayIndex', () => {
    const base = { speakPool: range(10, 's').map((id) => ex(id)), unitTextIds: ['t1'], unitId: 'u' }
    const even = kind(buildDailySession(ctx({ ...base, dayIndex: 2 }), 15), 'fluency')!
    expect(even.activity).toBe('speakPhrases')
    expect(even.refIds).toHaveLength(8)
    expect(kind(buildDailySession(ctx({ ...base, dayIndex: 3 }), 15), 'fluency')).toEqual({
      kind: 'fluency', activity: 'retell', refIds: ['t1'],
    })
  })

  it('25 min fluency cycles fourThreeTwo / retell / speakPhrases x10', () => {
    const base = { speakPool: range(12, 's').map((id) => ex(id)), unitTextIds: ['t1'], unitId: 'u1' }
    const at = (d: number) => kind(buildDailySession(ctx({ ...base, dayIndex: d }), 25), 'fluency')!
    expect(at(0)).toEqual({ kind: 'fluency', activity: 'fourThreeTwo', refIds: ['u1'] })
    expect(at(1).activity).toBe('retell')
    expect(at(2).activity).toBe('speakPhrases')
    expect(at(2).refIds).toHaveLength(10)
    expect(at(3).activity).toBe('fourThreeTwo')
  })

  it('falls back to speakPhrases when retell/fourThreeTwo has no material; no fluency without any', () => {
    const pool = range(10, 's').map((id) => ex(id))
    expect(kind(buildDailySession(ctx({ speakPool: pool, dayIndex: 1 }), 15), 'fluency')!.activity).toBe('speakPhrases')
    expect(kind(buildDailySession(ctx({ dayIndex: 1 }), 15), 'fluency')).toBeUndefined()
  })

  it('input mode: even dayIndex reads, odd listens', () => {
    const texts = [{ id: 't1', level: 'A2' as Level, words: 100, read: false }]
    expect(kind(buildDailySession(ctx({ texts, dayIndex: 4 }), 15), 'input')).toEqual({ kind: 'input', textId: 't1', mode: 'read' })
    expect(kind(buildDailySession(ctx({ texts, dayIndex: 5 }), 15), 'input')!.mode).toBe('listen')
  })

  it('10 min prefers unread text up to 150 words', () => {
    const texts = [
      { id: 'long', level: 'A2' as Level, words: 300, read: false },
      { id: 'short', level: 'A2' as Level, words: 120, read: false },
    ]
    expect(kind(buildDailySession(ctx({ texts }), 10), 'input')!.textId).toBe('short')
    expect(kind(buildDailySession(ctx({ texts }), 15), 'input')!.textId).toBe('long')
  })

  it('10 min still gets an unread text when all exceed 150 words (shortest)', () => {
    const texts = [
      { id: 'a', level: 'A2' as Level, words: 400, read: false },
      { id: 'b', level: 'A2' as Level, words: 200, read: false },
    ]
    expect(kind(buildDailySession(ctx({ texts }), 10), 'input')!.textId).toBe('b')
  })

  it('text level preference: reading level, then below, then above', () => {
    const t = (id: string, level: Level) => ({ id, level, words: 100, read: false })
    expect(kind(buildDailySession(ctx({ texts: [t('hi', 'B1'), t('lo', 'A1')] }), 15), 'input')!.textId).toBe('lo')
    expect(kind(buildDailySession(ctx({ texts: [t('hi', 'B1'), t('same', 'A2'), t('lo', 'A1')] }), 15), 'input')!.textId).toBe('same')
    expect(kind(buildDailySession(ctx({ texts: [t('c1', 'C1'), t('b1', 'B1')] }), 15), 'input')!.textId).toBe('b1')
  })

  it('all read -> the one read longest ago', () => {
    const texts = [
      { id: 'new', level: 'A2' as Level, words: 100, read: true, readAt: 500 },
      { id: 'old', level: 'A2' as Level, words: 100, read: true, readAt: 100 },
    ]
    expect(kind(buildDailySession(ctx({ texts }), 15), 'input')!.textId).toBe('old')
  })

  it('omits empty blocks entirely', () => {
    expect(buildDailySession(ctx(), 15)).toEqual([])
  })
})
