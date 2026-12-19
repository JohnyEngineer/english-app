import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createDb, type AppDb } from '../db/db'
import type { Exercise } from '../content/schema'
import { addMistake, pendingMistakes, pickExerciseForMistake, recordMistakeSuccess, resetMistake } from './mistakes'
import { applyExerciseResult } from './applyResult'
import { streak } from './streak'

let db: AppDb
let n = 0
beforeEach(() => {
  db = createDb(`practice-db-${++n}-${Math.random()}`)
})
afterEach(async () => {
  db.close()
  await db.delete()
})

const ex = (id: string, ruleKey = 'r1') => ({ id, level: 'A1', skill: 'grammar', ruleKey }) as unknown as Exercise
const at = (s: string) => new Date(s).getTime()

describe('mistakes queue', () => {
  it('two successes on the same day keep the record', async () => {
    await addMistake(db, 'e1', 'r1', 1)
    await recordMistakeSuccess(db, 'e1', '2026-12-18')
    await recordMistakeSuccess(db, 'e1', '2026-12-18')
    expect((await db.mistakes.get('e1'))?.successDays).toEqual(['2026-12-18'])
  })
  it('successes on two different days remove it', async () => {
    await addMistake(db, 'e1', 'r1', 1)
    await recordMistakeSuccess(db, 'e1', '2026-12-18')
    await recordMistakeSuccess(db, 'e1', '2026-12-19')
    expect(await db.mistakes.get('e1')).toBeUndefined()
  })
  it('success, mistake, success leaves one success day and keeps addedAt', async () => {
    await addMistake(db, 'e1', 'r1', 100)
    await recordMistakeSuccess(db, 'e1', '2026-12-18')
    await addMistake(db, 'e1', 'r1', 200)
    const m = await db.mistakes.get('e1')
    expect(m).toMatchObject({ addedAt: 100, lastWrongAt: 200, successDays: [] })
    await recordMistakeSuccess(db, 'e1', '2026-12-19')
    expect((await db.mistakes.get('e1'))?.successDays.length).toBe(1)
  })
  it('resetMistake drops the success days, refreshes lastWrongAt and keeps addedAt and ruleKey', async () => {
    await addMistake(db, 'e1', 'r1', 100)
    await recordMistakeSuccess(db, 'e1', '2026-12-18')
    await resetMistake(db, 'e1', 300)
    expect(await db.mistakes.get('e1')).toEqual({ id: 'e1', ruleKey: 'r1', addedAt: 100, lastWrongAt: 300, successDays: [] })
  })
  it('resetMistake for an unknown id is a no-op', async () => {
    await resetMistake(db, 'nope', 300)
    expect(await db.mistakes.count()).toBe(0)
  })
  it('success for an unknown id is a no-op', async () => {
    await recordMistakeSuccess(db, 'nope', '2026-12-18')
    expect(await db.mistakes.count()).toBe(0)
  })
  it('pendingMistakes returns oldest first, limited', async () => {
    await addMistake(db, 'b', 'r', 20)
    await addMistake(db, 'a', 'r', 10)
    await addMistake(db, 'c', 'r', 30)
    expect((await pendingMistakes(db, 2)).map((m) => m.id)).toEqual(['a', 'b'])
  })
  it('pickExerciseForMistake prefers another exercise with same ruleKey', () => {
    const m = { id: 'e1', ruleKey: 'r1', addedAt: 0, lastWrongAt: 0, successDays: [] }
    expect(pickExerciseForMistake(m, [ex('e1'), ex('e2'), ex('e3', 'r2')])?.id).toBe('e2')
    expect(pickExerciseForMistake(m, [ex('e1'), ex('e3', 'r2')])?.id).toBe('e1')
    expect(pickExerciseForMistake(m, [ex('e3', 'r2')])).toBeNull()
  })
})

describe('applyExerciseResult', () => {
  const now = at('2026-12-18T10:00:00')
  it('records a correct answer and active time', async () => {
    await applyExerciseResult(db, ex('e1'), { exerciseId: 'e1', outcome: 'typo', elapsedMs: 3000, answer: 'x' }, now)
    await applyExerciseResult(db, ex('e1'), { exerciseId: 'e1', outcome: 'correct', elapsedMs: 2000, answer: 'x' }, now)
    const rows = await db.answers.toArray()
    expect(rows).toHaveLength(2)
    expect(rows[0]).toMatchObject({ exerciseId: 'e1', skill: 'grammar', level: 'A1', ruleKey: 'r1', correct: true, at: now })
    expect(await db.days.get('2026-12-18')).toEqual({ date: '2026-12-18', sessionDone: false, activeMs: 5000 })
  })
  it('wrong and almost add a mistake; later correct records success', async () => {
    await applyExerciseResult(db, ex('e1'), { exerciseId: 'e1', outcome: 'almost', elapsedMs: 1, answer: 'x' }, now)
    expect((await db.answers.toArray())[0].correct).toBe(false)
    expect(await db.mistakes.get('e1')).toMatchObject({ ruleKey: 'r1', lastWrongAt: now })
    await applyExerciseResult(db, ex('e1'), { exerciseId: 'e1', outcome: 'correct', elapsedMs: 1, answer: 'x' }, now)
    expect((await db.mistakes.get('e1'))?.successDays).toEqual(['2026-12-18'])
  })
  it('override logs a candidate report and creates no mistake', async () => {
    await applyExerciseResult(db, ex('e1'), { exerciseId: 'e1', outcome: 'override', elapsedMs: 1, answer: 'my text' }, now)
    expect(await db.mistakes.count()).toBe(0)
    expect(await db.reports.toArray()).toMatchObject([{ kind: 'acceptedCandidate', itemId: 'e1', text: 'my text', at: now }])
    expect((await db.answers.toArray())[0].correct).toBe(true)
  })
})

describe('streak', () => {
  it('counts consecutive days ending today or yesterday', () => {
    expect(streak(['2026-12-16', '2026-12-17'], '2026-12-18')).toBe(2)
    expect(streak(['2026-12-17', '2026-12-18', '2026-12-18'], '2026-12-18')).toBe(2)
    expect(streak(['2026-12-15'], '2026-12-18')).toBe(0)
    expect(streak(['2026-12-14', '2026-12-16', '2026-12-17'], '2026-12-18')).toBe(2)
    expect(streak([], '2026-12-18')).toBe(0)
  })
})
