import type { AppDb, MistakeRow } from '../db/db'
import type { Exercise } from '../content/schema'

/** Upsert: a repeated mistake keeps `addedAt`, refreshes `lastWrongAt`, resets progress. */
export async function addMistake(db: AppDb, id: string, ruleKey: string, now: number): Promise<void> {
  const existing = await db.mistakes.get(id)
  await db.mistakes.put({
    id,
    ruleKey,
    addedAt: existing?.addedAt ?? now,
    lastWrongAt: now,
    successDays: [],
  })
}

/** A success on 2 different days removes the mistake; same-day repeats count once. */
export async function recordMistakeSuccess(db: AppDb, id: string, day: string): Promise<void> {
  const m = await db.mistakes.get(id)
  if (!m) return
  const days = m.successDays.at(-1) === day ? m.successDays : [...m.successDays, day]
  if (days.length >= 2) await db.mistakes.delete(id)
  else await db.mistakes.put({ ...m, successDays: days })
}

/**
 * A wrong answer that re-asks an existing mistake (by another exercise): progress starts over,
 * `addedAt` and `ruleKey` stay. Unknown id — no-op.
 */
export async function resetMistake(db: AppDb, id: string, now: number): Promise<void> {
  const m = await db.mistakes.get(id)
  if (m) await db.mistakes.put({ ...m, lastWrongAt: now, successDays: [] })
}

/** Oldest mistakes first. */
export function pendingMistakes(db: AppDb, limit: number): Promise<MistakeRow[]> {
  return db.mistakes.orderBy('lastWrongAt').limit(limit).toArray()
}

export function pickExerciseForMistake(m: MistakeRow, pool: Exercise[]): Exercise | null {
  const same = pool.filter((e) => e.ruleKey === m.ruleKey)
  return same.find((e) => e.id !== m.id) ?? same.find((e) => e.id === m.id) ?? null
}
