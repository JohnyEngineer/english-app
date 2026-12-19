import { SKILLS, type Level, type Skill } from '../../content/levels'
import type { Goal } from '../../content/schema'
import type { Profile } from '../../db/kv'
import type { PlacementRun } from '../../level/placement'
import { placementResult } from '../../level/placement'

/** Итог теста: результат placement + сколько заданий отвечено по каждому навыку. */
export type TestOutcome = ReturnType<typeof placementResult> & { answered: Record<Skill, number> }

export function outcomeOf(run: PlacementRun): TestOutcome {
  const answered = {} as Record<Skill, number>
  for (const s of SKILLS) answered[s] = run.skills[s].history.length
  return { ...placementResult(run), answered }
}

const stamp = (t: number) => Object.fromEntries(SKILLS.map((s) => [s, t])) as Record<Skill, number>

/** Профиль после первого теста: уровни, окно «уровня навыка» начинается сейчас по всем навыкам. */
export function profileFromPlacement(goal: Goal, outcome: Pick<TestOutcome, 'levels' | 'weakGrammar'>, now: number): Profile {
  return {
    goal,
    levels: outcome.levels,
    levelChangedAt: stamp(now),
    weakGrammar: outcome.weakGrammar,
    onboardedAt: now,
    lastTestAt: now,
  }
}

/** Профиль без теста: все навыки A1. */
export function zeroProfile(now: number): Profile {
  const levels = Object.fromEntries(SKILLS.map((s) => [s, 'A1'])) as Record<Skill, Level>
  return profileFromPlacement('zero', { levels, weakGrammar: [] }, now)
}

/**
 * Контрольный тест: навыки без отвеченных заданий сохраняют уровень, `levelChangedAt` — только у изменившихся.
 * Без ответов по грамматике список слабых тем тоже сохраняется.
 */
export function profileAfterMonthly(profile: Profile, outcome: TestOutcome, now: number): Profile {
  const levels = { ...profile.levels }
  const levelChangedAt = { ...profile.levelChangedAt }
  for (const s of SKILLS) {
    if (outcome.answered[s] === 0) continue
    if (outcome.levels[s] !== profile.levels[s]) levelChangedAt[s] = now
    levels[s] = outcome.levels[s]
  }
  const weakGrammar = outcome.answered.grammar === 0 ? profile.weakGrammar : outcome.weakGrammar
  return { ...profile, levels, levelChangedAt, weakGrammar, lastTestAt: now }
}
