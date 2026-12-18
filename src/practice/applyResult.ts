import type { AppDb } from '../db/db'
import type { CheckOutcome } from '../check/checkAnswer'
import type { Exercise } from '../content/schema'
import { dayKey } from '../db/dayKey'
import { addMistake, recordMistakeSuccess } from './mistakes'

export type ExerciseResult = {
  exerciseId: string
  outcome: CheckOutcome | 'override'
  elapsedMs: number
  answer: string
}

export async function applyExerciseResult(
  db: AppDb,
  ex: Exercise,
  r: ExerciseResult,
  now: number,
): Promise<void> {
  const correct = r.outcome === 'correct' || r.outcome === 'typo' || r.outcome === 'override'
  const day = dayKey(new Date(now))
  await db.transaction('rw', [db.answers, db.mistakes, db.reports, db.days], async () => {
    await db.answers.add({
      exerciseId: ex.id,
      skill: ex.skill,
      level: ex.level,
      ruleKey: ex.ruleKey,
      correct,
      at: now,
    })
    if (!correct) await addMistake(db, ex.id, ex.ruleKey, now)
    else await recordMistakeSuccess(db, ex.id, day)
    if (r.outcome === 'override') {
      await db.reports.add({ kind: 'acceptedCandidate', itemId: ex.id, text: r.answer, at: now })
    }
    const row = await db.days.get(day)
    await db.days.put({ date: day, sessionDone: row?.sessionDone ?? false, activeMs: (row?.activeMs ?? 0) + r.elapsedMs })
  })
}
