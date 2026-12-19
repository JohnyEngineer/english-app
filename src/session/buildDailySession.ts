import { levelIndex, type Level } from '../content/levels'
import type { Exercise } from '../content/schema'
import type { Profile } from '../db/kv'
import { levelFor } from '../level/material'

export type Block =
  | { kind: 'review'; cardIds: string[] }
  /** `unitId` — юнит, из которого взяты элементы (в планах до этого поля его нет). */
  | { kind: 'new'; unitId?: string; items: { itemId: string; itemType: 'word' | 'phrase'; mode: 'introduce' | 'quickSort' }[] }
  /** `exerciseIds[i]` is the exercise that re-asks `mistakeIds[i]` for i < mistakeIds.length; fresh exercises follow. */
  | { kind: 'grammar'; exerciseIds: string[]; mistakeIds: string[] }
  | { kind: 'input'; textId: string; mode: 'read' | 'listen' }
  | { kind: 'fluency'; activity: 'speakPhrases' | 'fourThreeTwo' | 'retell'; refIds: string[] }

export type SessionText = { id: string; level: Level; words: number; read: boolean; readAt?: number }

export type SessionContext = {
  profile: Profile
  dueCardIds: string[]
  /** Элементы без карточек: из текущего юнита, а если там всё в карточках — из следующего по порядку. */
  newCandidates: { itemId: string; itemType: 'word' | 'phrase'; level: Level }[]
  /** Юнит, из которого взяты `newCandidates`. */
  newUnitId: string | null
  /** Ошибки, для которых найдено упражнение (старые первыми); без пары ошибка в контекст не попадает. */
  mistakeExercises: { mistakeId: string; exerciseId: string }[]
  /** Упражнения темы на уровне grammar (слабая тема первой), без selfCheck. */
  grammarPool: Exercise[]
  texts: SessionText[]
  speakPool: Exercise[]
  unitId: string | null
  /** Тексты текущего юнита (для пересказа берётся первый). */
  unitTextIds: string[]
  dayIndex: number
}

export type Minutes = 10 | 15 | 25

const NORMS: Record<Minutes, { review: number; new: number; grammar: number; speak: number }> = {
  10: { review: 30, new: 5, grammar: 4, speak: 5 },
  15: { review: 45, new: 8, grammar: 6, speak: 8 },
  25: { review: 75, new: 10, grammar: 10, speak: 10 },
}

const SHORT_TEXT_WORDS = 150

function newBlock(ctx: SessionContext, norm: number): Block | null {
  const wordLimit = levelIndex(levelFor('newWords', ctx.profile))
  const phraseLimit = levelIndex(levelFor('phrases', ctx.profile))
  const introduce: Extract<Block, { kind: 'new' }>['items'] = []
  const quick: Extract<Block, { kind: 'new' }>['items'] = []
  for (const c of ctx.newCandidates) {
    if (levelIndex(c.level) <= (c.itemType === 'word' ? wordLimit : phraseLimit)) {
      if (quick.length < norm * 2) quick.push({ itemId: c.itemId, itemType: c.itemType, mode: 'quickSort' })
    } else if (introduce.length < norm) {
      introduce.push({ itemId: c.itemId, itemType: c.itemType, mode: 'introduce' })
    }
  }
  const items = [...introduce, ...quick]
  if (!items.length) return null
  return ctx.newUnitId ? { kind: 'new', unitId: ctx.newUnitId, items } : { kind: 'new', items }
}

function grammarBlock(ctx: SessionContext, norm: number): Block | null {
  const pool = ctx.grammarPool.filter((e) => e.type !== 'selfCheck')
  const exerciseIds: string[] = []
  const mistakeIds: string[] = []
  // Ошибки идут первыми, но не больше половины нормы.
  for (const m of ctx.mistakeExercises) {
    if (mistakeIds.length >= Math.floor(norm / 2)) break
    if (exerciseIds.includes(m.exerciseId)) continue
    mistakeIds.push(m.mistakeId)
    exerciseIds.push(m.exerciseId)
  }
  for (const e of pool) {
    if (exerciseIds.length >= norm) break
    if (!exerciseIds.includes(e.id)) exerciseIds.push(e.id)
  }
  return exerciseIds.length ? { kind: 'grammar', exerciseIds, mistakeIds } : null
}

function pickText(ctx: SessionContext, minutes: Minutes): string | null {
  if (ctx.texts.length === 0) return null
  const target = levelIndex(levelFor('reading', ctx.profile))
  // Ближайший уровень: сначала сам уровень, затем ниже, затем выше.
  const rank = (t: SessionText) => {
    const d = levelIndex(t.level) - target
    return d === 0 ? 0 : d < 0 ? -d : 100 + d
  }
  const unread = ctx.texts.filter((t) => !t.read)
  if (unread.length) {
    const short = minutes === 10 ? unread.filter((t) => t.words <= SHORT_TEXT_WORDS) : unread
    if (short.length) return [...short].sort((a, b) => rank(a) - rank(b))[0].id
    return [...unread].sort((a, b) => a.words - b.words)[0].id
  }
  return [...ctx.texts].sort((a, b) => (a.readAt ?? 0) - (b.readAt ?? 0))[0].id
}

function fluencyBlock(ctx: SessionContext, minutes: Minutes, speakCount: number): Block | null {
  let activity: 'speakPhrases' | 'fourThreeTwo' | 'retell' = 'speakPhrases'
  if (minutes === 15) activity = ctx.dayIndex % 2 === 0 ? 'speakPhrases' : 'retell'
  if (minutes === 25) activity = (['fourThreeTwo', 'retell', 'speakPhrases'] as const)[ctx.dayIndex % 3]

  if (activity === 'retell' && ctx.unitTextIds.length) {
    return { kind: 'fluency', activity, refIds: [ctx.unitTextIds[0]] }
  }
  if (activity === 'fourThreeTwo' && ctx.unitId) {
    return { kind: 'fluency', activity, refIds: [ctx.unitId] }
  }
  const refIds = ctx.speakPool.slice(0, speakCount).map((e) => e.id)
  return refIds.length ? { kind: 'fluency', activity: 'speakPhrases', refIds } : null
}

export function buildDailySession(ctx: SessionContext, minutes: Minutes): Block[] {
  const n = NORMS[minutes]
  const blocks: (Block | null)[] = []
  blocks.push(ctx.dueCardIds.length ? { kind: 'review', cardIds: ctx.dueCardIds.slice(0, n.review) } : null)
  blocks.push(newBlock(ctx, n.new))
  blocks.push(grammarBlock(ctx, n.grammar))
  const textId = pickText(ctx, minutes)
  blocks.push(textId ? { kind: 'input', textId, mode: ctx.dayIndex % 2 === 0 ? 'read' : 'listen' } : null)
  blocks.push(fluencyBlock(ctx, minutes, n.speak))
  return blocks.filter((b): b is Block => b !== null)
}
