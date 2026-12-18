import { beforeEach, describe, expect, it } from 'vitest'
import { createDb, type AnswerRow, type AppDb } from '../db/db'
import { getProfile, saveProfile, type Profile } from '../db/kv'
import { SKILLS, type Level, type Skill } from '../content/levels'
import { evaluateSkill, updateLevels } from './tracker'

function answers(n: number, correct: number, level: Level, skill: Skill = 'grammar', startAt = 1000): AnswerRow[] {
  return Array.from({ length: n }, (_, i) => ({
    exerciseId: `e${i}`,
    skill,
    level,
    ruleKey: 'r',
    correct: i < correct,
    at: startAt + i,
  }))
}

describe('evaluateSkill', () => {
  it('promotes at >=85% over 20 answers', () => {
    expect(evaluateSkill(answers(20, 18, 'B1'), 'B1', 0)).toBe('B2')
  })
  it('does nothing with fewer than 20 answers', () => {
    expect(evaluateSkill(answers(19, 19, 'B1'), 'B1', 0)).toBe('B1')
  })
  it('demotes at <=50%', () => {
    expect(evaluateSkill(answers(20, 10, 'B1'), 'B1', 0)).toBe('A2')
  })
  it('stays between thresholds', () => {
    expect(evaluateSkill(answers(20, 14, 'B1'), 'B1', 0)).toBe('B1')
  })
  it('clamps at C2 and A1', () => {
    expect(evaluateSkill(answers(20, 20, 'C2'), 'C2', 0)).toBe('C2')
    expect(evaluateSkill(answers(20, 0, 'A1'), 'A1', 0)).toBe('A1')
  })
  it('ignores answers before since and of other levels', () => {
    const old = answers(20, 20, 'B1', 'grammar', 100)
    expect(evaluateSkill(old, 'B1', 500)).toBe('B1')
    expect(evaluateSkill(answers(20, 20, 'A2'), 'B1', 0)).toBe('B1')
  })
  it('uses only the 30 most recent answers', () => {
    const oldWrong = answers(30, 0, 'B1', 'grammar', 1000)
    const newRight = answers(30, 30, 'B1', 'grammar', 5000)
    expect(evaluateSkill([...newRight, ...oldWrong], 'B1', 0)).toBe('B2')
  })
})

describe('updateLevels', () => {
  let db: AppDb
  const base = (): Profile => ({
    goal: 'travel' as Profile['goal'],
    levels: Object.fromEntries(SKILLS.map((s) => [s, 'B1'])) as Record<Skill, Level>,
    levelChangedAt: Object.fromEntries(SKILLS.map((s) => [s, 0])) as Record<Skill, number>,
    weakGrammar: [],
    onboardedAt: 0,
    lastTestAt: 0,
  })
  beforeEach(async () => {
    db = createDb(`t-${Math.random()}`)
  })

  it('throws without a profile', async () => {
    await expect(updateLevels(db, 10)).rejects.toThrow()
  })
  it('promotes one skill, stamps only it, persists', async () => {
    await saveProfile(db, base())
    await db.answers.bulkAdd(answers(20, 19, 'B1', 'reading'))
    const p = await updateLevels(db, 9999)
    expect(p.levels.reading).toBe('B2')
    expect(p.levelChangedAt.reading).toBe(9999)
    expect(p.levels.grammar).toBe('B1')
    expect(p.levelChangedAt.grammar).toBe(0)
    expect((await getProfile(db))!.levels.reading).toBe('B2')
  })
  it('does not reuse answers from before the last level change', async () => {
    const p0 = base()
    p0.levelChangedAt.reading = 2000
    await saveProfile(db, p0)
    await db.answers.bulkAdd(answers(20, 20, 'B1', 'reading', 1000))
    expect((await updateLevels(db, 3000)).levels.reading).toBe('B1')
  })
})
