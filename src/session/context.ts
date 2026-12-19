import { levelIndex, type Level } from '../content/levels'
import type { ContentIndex, Exercise, TopicUnit as Unit } from '../content/schema'
import type { AnswerRow, AppDb, MistakeRow } from '../db/db'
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
import { grammarStatus } from '../level/grammarStatus'
import { levelFor } from '../level/material'
import { pendingMistakes, pickExerciseForMistake } from '../practice/mistakes'
import { dueCards } from '../srs/cards'
import type { SessionContext, SessionText } from './buildDailySession'

/** Шаги юнита; юнит завершён, когда есть progress-ключи `unit:<unitId>:<step>` для всех шагов. */
export const UNIT_STEPS = ['words', 'phrases', 'texts', 'speaking', 'writing', 'discussion'] as const
export type UnitStep = (typeof UNIT_STEPS)[number]

export const unitStepKey = (unitId: string, step: UnitStep) => `unit:${unitId}:${step}`

/**
 * Незавершённые юниты по порядку тем (темы под цель профиля первыми), с уровнем ≤ speaking.
 * `done` — множество progress-ключей.
 */
export function openUnits(index: ContentIndex, profile: Profile, done: Set<string>): string[] {
  const cap = levelIndex(levelFor('speaking', profile))
  const topics = [
    ...index.topics.filter((t) => t.goals.includes(profile.goal)),
    ...index.topics.filter((t) => !t.goals.includes(profile.goal)),
  ]
  const out: string[] = []
  for (const t of topics) {
    for (const u of index.units) {
      if (u.topicId !== t.id || levelIndex(u.level) > cap) continue
      if (!UNIT_STEPS.every((s) => done.has(unitStepKey(u.id, s)))) out.push(u.id)
    }
  }
  return out
}

/** Первый незавершённый юнит (см. `openUnits`). */
export function currentUnit(index: ContentIndex, profile: Profile, done: Set<string>): string | null {
  return openUnits(index, profile, done)[0] ?? null
}

/**
 * Тема грамматики (R9): слабые темы не выше уровня grammar, не «done»; иначе первая по `order`
 * не «done» на уровне grammar; иначе — на уровень выше; иначе ближайшая по уровню.
 */
function pickGrammarTopic(index: ContentIndex, profile: Profile, answers: AnswerRow[], mistakes: MistakeRow[]): string | null {
  const target = levelIndex(levelFor('grammar', profile))
  const open = index.grammar
    .filter((g) => grammarStatus(g.id, answers, mistakes, profile.weakGrammar, profile.lastTestAt) !== 'done')
    .sort((a, b) => a.order - b.order)
  const weak = open.find((g) => profile.weakGrammar.includes(g.id) && levelIndex(g.level) <= target)
  const pick =
    weak ??
    open.find((g) => levelIndex(g.level) === target) ??
    open.find((g) => levelIndex(g.level) === target + 1)
  if (pick) return pick.id
  const dist = (l: Level) => Math.abs(levelIndex(l) - target)
  return [...index.grammar].sort((a, b) => dist(a.level) - dist(b.level) || a.order - b.order)[0]?.id ?? null
}

/** Свежесть: ещё не отвеченные, затем последний раз неверно, затем верно (давние первыми). */
function orderPool(pool: Exercise[], answers: AnswerRow[]): Exercise[] {
  const last = new Map<string, AnswerRow>()
  for (const a of [...answers].sort((x, y) => x.at - y.at)) last.set(a.exerciseId, a)
  const rank = (e: Exercise) => {
    const a = last.get(e.id)
    return a ? (a.correct ? 2 : 1) : 0
  }
  return pool
    .map((e, i) => ({ e, i }))
    .sort((x, y) => rank(x.e) - rank(y.e) || (last.get(x.e.id)?.at ?? 0) - (last.get(y.e.id)?.at ?? 0) || x.i - y.i)
    .map((x) => x.e)
}

/** Подбирает упражнение для каждой ошибки: тема грамматики → юниты → вопросы текстов. Без пары — пропуск. */
async function resolveMistakes(
  mistakes: MistakeRow[],
  index: ContentIndex,
  profile: Profile,
  unitId: string | null,
): Promise<{ mistakeId: string; exerciseId: string }[]> {
  const speakingCap = levelIndex(levelFor('speaking', profile))
  const readingCap = levelIndex(levelFor('reading', profile))
  let unitPool: Exercise[] | null = null
  let textPool: Exercise[] | null = null
  const getUnitPool = async () => {
    if (unitPool) return unitPool
    const ids = [
      ...(unitId ? [unitId] : []),
      ...index.units.filter((u) => u.id !== unitId && levelIndex(u.level) <= speakingCap).map((u) => u.id),
    ]
    unitPool = []
    for (const id of ids) {
      try {
        const u = await loadUnit(id)
        unitPool.push(...u.writing, ...u.speaking.phrases)
      } catch {
        // недоступный юнит пропускаем
      }
    }
    return unitPool
  }
  const getTextPool = async () => {
    if (textPool) return textPool
    textPool = []
    for (const t of index.texts.filter((t) => levelIndex(t.level) <= readingCap)) {
      try {
        textPool.push(...(await loadText(t.id)).questions)
      } catch {
        // недоступный текст пропускаем
      }
    }
    return textPool
  }

  const out: { mistakeId: string; exerciseId: string }[] = []
  for (const m of mistakes) {
    let e: Exercise | null = null
    if (index.grammar.some((g) => g.id === m.ruleKey)) {
      try {
        e = pickExerciseForMistake(m, (await loadGrammar(m.ruleKey)).exercises)
      } catch {
        e = null
      }
    }
    e ??= pickExerciseForMistake(m, await getUnitPool())
    e ??= pickExerciseForMistake(m, await getTextPool())
    if (e) out.push({ mistakeId: m.id, exerciseId: e.id })
  }
  return out
}

/** Слова, сочетания и разговорные фразы юнита, у которых ещё нет карточек (элементы без контента пропускаются). */
async function unitCandidates(db: AppDb, unit: Unit, levels: Map<string, Level>): Promise<SessionContext['newCandidates']> {
  const candidates = [
    ...unit.wordIds.map((id) => ({ id, itemType: 'word' as const })),
    ...[...unit.phraseIds, ...unit.conversationPhraseIds].map((id) => ({ id, itemType: 'phrase' as const })),
  ]
  const out: SessionContext['newCandidates'] = []
  const seen = new Set<string>()
  for (const c of candidates) {
    const level = levels.get(c.id)
    if (!level || seen.has(c.id)) continue
    seen.add(c.id)
    if ((await db.cards.where('itemId').equals(c.id).count()) === 0) {
      out.push({ itemId: c.id, itemType: c.itemType, level })
    }
  }
  return out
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

  // Новое берётся из текущего юнита; когда у него всё уже в карточках — из следующего по порядку,
  // поэтому занятие продвигается, даже если юнит не проходят целиком в «Темах».
  let newCandidates: SessionContext['newCandidates'] = []
  let newUnitId: string | null = null
  const order = openUnits(index, profile, new Set(progress.keys()))
  if (unit) {
    const [words, phrases] = await Promise.all([loadAllWords(), loadAllPhrases()])
    const levels = new Map<string, Level>([...words, ...phrases].map((x) => [x.id, x.level]))
    for (const id of order) {
      let u: Unit
      try {
        u = id === unit.id ? unit : await loadUnit(id)
      } catch {
        continue // недоступный юнит пропускаем
      }
      newCandidates = await unitCandidates(db, u, levels)
      if (newCandidates.length) {
        newUnitId = id
        break
      }
    }
  }

  const [answers, allMistakes] = await Promise.all([db.answers.toArray(), db.mistakes.toArray()])
  const grammarId = pickGrammarTopic(index, profile, answers, allMistakes)
  const grammarPool: Exercise[] = grammarId
    ? orderPool(
        (await loadGrammar(grammarId)).exercises.filter((e) => e.type !== 'selfCheck'),
        answers,
      )
    : []

  const [due, pending, texts] = await Promise.all([
    dueCards(db, now, 75),
    pendingMistakes(db, 100),
    loadTexts(index, progress),
  ])
  const mistakeExercises = await resolveMistakes(pending, index, profile, unitId)

  return {
    profile,
    dueCardIds: due.map((c) => c.id),
    newCandidates,
    mistakeExercises,
    grammarPool,
    texts,
    speakPool: unit?.speaking.phrases ?? [],
    unitId,
    newUnitId,
    unitTextIds: unit?.textIds ?? [],
    dayIndex: Math.max(0, daysBetween(dayKey(new Date(profile.onboardedAt)), dayKey(now))),
  }
}
