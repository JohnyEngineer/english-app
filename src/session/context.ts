import { levelIndex, type Level } from '../content/levels'
import type { ContentIndex, Exercise } from '../content/schema'
import type { AppDb } from '../db/db'
import { dayKey, daysBetween } from '../db/dayKey'
import { getProfile, type Profile } from '../db/kv'
import {
  loadAllPhrases,
  loadAllWords,
  loadGrammar,
  loadIndex,
  loadText,
  loadUnit,
} from '../content/loader'
import { levelFor } from '../level/material'
import { pendingMistakes } from '../practice/mistakes'
import { dueCards } from '../srs/cards'
import type { SessionContext, SessionText } from './buildDailySession'

/** Шаги юнита; юнит завершён, когда есть progress-ключи `unit:<unitId>:<step>` для всех шагов. */
export const UNIT_STEPS = ['words', 'phrases', 'texts', 'speaking', 'writing', 'discussion'] as const
export type UnitStep = (typeof UNIT_STEPS)[number]

export const unitStepKey = (unitId: string, step: UnitStep) => `unit:${unitId}:${step}`

/**
 * Первый юнит по порядку тем (темы под цель профиля первыми), с уровнем ≤ speaking
 * и незавершёнными шагами. `done` — множество progress-ключей.
 */
export function currentUnit(index: ContentIndex, profile: Profile, done: Set<string>): string | null {
  const cap = levelIndex(levelFor('speaking', profile))
  const topics = [
    ...index.topics.filter((t) => t.goals.includes(profile.goal)),
    ...index.topics.filter((t) => !t.goals.includes(profile.goal)),
  ]
  for (const t of topics) {
    for (const u of index.units) {
      if (u.topicId !== t.id || levelIndex(u.level) > cap) continue
      if (!UNIT_STEPS.every((s) => done.has(unitStepKey(u.id, s)))) return u.id
    }
  }
  return null
}

/** Тема грамматики на уровне grammar: слабая первой, иначе с наименьшим `order`; при отсутствии — ближайший уровень. */
function pickGrammarTopic(index: ContentIndex, profile: Profile): string | null {
  const target = levelIndex(levelFor('grammar', profile))
  const dist = (l: Level) => {
    const d = levelIndex(l) - target
    return d === 0 ? 0 : d < 0 ? -d : 100 + d
  }
  const sorted = [...index.grammar].sort((a, b) => dist(a.level) - dist(b.level) || a.order - b.order)
  const best = sorted.length ? dist(sorted[0].level) : 0
  const atLevel = sorted.filter((g) => dist(g.level) === best)
  return (atLevel.find((g) => profile.weakGrammar.includes(g.id)) ?? atLevel[0])?.id ?? null
}

async function loadTexts(index: ContentIndex, progress: Map<string, number>): Promise<SessionText[]> {
  const out: SessionText[] = []
  for (const meta of index.texts) {
    try {
      const t = await loadText(meta.id)
      const words = t.sentences.reduce((n, s) => n + s.en.split(/\s+/).filter(Boolean).length, 0)
      const at = progress.get(`text:${meta.id}`)
      out.push({ id: meta.id, level: t.level, words, read: at !== undefined, readAt: at })
    } catch {
      // Битый или недоступный текст пропускаем: занятие не должно ломаться из-за одного файла.
    }
  }
  return out
}

export async function loadSessionContext(db: AppDb, now: Date): Promise<SessionContext> {
  const profile = await getProfile(db)
  if (!profile) throw new Error('Профиль не найден: сначала пройди тест уровня.')
  const index = await loadIndex()

  const progressRows = await db.progress.toArray()
  const progress = new Map(progressRows.map((r) => [r.key, r.at]))
  const unitId = currentUnit(index, profile, new Set(progress.keys()))
  const unit = unitId ? await loadUnit(unitId) : null

  const newCandidates: SessionContext['newCandidates'] = []
  if (unit) {
    const [words, phrases] = await Promise.all([loadAllWords(), loadAllPhrases()])
    const wordById = new Map(words.map((w) => [w.id, w]))
    const phraseById = new Map(phrases.map((p) => [p.id, p]))
    const candidates = [
      ...unit.wordIds.map((id) => ({ id, itemType: 'word' as const, level: wordById.get(id)?.level })),
      ...[...unit.phraseIds, ...unit.conversationPhraseIds].map((id) => ({
        id,
        itemType: 'phrase' as const,
        level: phraseById.get(id)?.level,
      })),
    ]
    const seen = new Set<string>()
    for (const c of candidates) {
      if (!c.level || seen.has(c.id)) continue
      seen.add(c.id)
      if ((await db.cards.where('itemId').equals(c.id).count()) === 0) {
        newCandidates.push({ itemId: c.id, itemType: c.itemType, level: c.level })
      }
    }
  }

  const grammarId = pickGrammarTopic(index, profile)
  const grammarPool: Exercise[] = grammarId
    ? (await loadGrammar(grammarId)).exercises.filter((e) => e.type !== 'selfCheck')
    : []

  const [due, mistakes, texts] = await Promise.all([
    dueCards(db, now, 75),
    pendingMistakes(db, 20),
    loadTexts(index, progress),
  ])

  return {
    profile,
    dueCardIds: due.map((c) => c.id),
    newCandidates,
    mistakes,
    grammarPool,
    texts,
    speakPool: unit?.speaking.phrases ?? [],
    unitId,
    unitTextIds: unit?.textIds ?? [],
    dayIndex: Math.max(0, daysBetween(dayKey(new Date(profile.onboardedAt)), dayKey(now))),
  }
}
