import { LEVELS, SKILLS, levelAt, levelIndex, lowerMedian, type Level, type Skill } from '../content/levels'
import type { Exercise } from '../content/schema'

export type SkillRun = {
  /** Индекс текущего уровня (0 = A1 … 5 = C2). */
  current: number
  lastDir: -1 | 0 | 1
  reversals: number
  history: { itemId: string; level: Level; correct: boolean; ruleKey: string }[]
  done: boolean
}

export type PlacementRun = {
  skills: Record<Skill, SkillRun>
  order: Skill[]
  turn: number
  maxPerSkill: number
  usedIds: string[]
}

const START_LEVEL: Level = 'A2'
const MAX_REVERSALS = 2

export function startPlacement(opts?: {
  start?: Partial<Record<Skill, Level>>
  maxPerSkill?: number
}): PlacementRun {
  const skills = {} as Record<Skill, SkillRun>
  for (const s of SKILLS) {
    skills[s] = {
      current: levelIndex(opts?.start?.[s] ?? START_LEVEL),
      lastDir: 0,
      reversals: 0,
      history: [],
      done: false,
    }
  }
  return { skills, order: [...SKILLS], turn: 0, maxPerSkill: opts?.maxPerSkill ?? 10, usedIds: [] }
}

/** Неиспользованное задание навыка: текущий уровень, затем ближайшие ниже, затем выше. */
function pickForSkill(run: PlacementRun, skill: Skill, bank: Exercise[], rnd: () => number): Exercise | null {
  const used = new Set(run.usedIds)
  const free = bank.filter((e) => e.skill === skill && !used.has(e.id))
  if (free.length === 0) return null
  const cur = run.skills[skill].current
  const tryLevel = (i: number): Exercise | null => {
    const cands = free.filter((e) => levelIndex(e.level) === i)
    if (cands.length === 0) return null
    return cands[Math.min(cands.length - 1, Math.floor(rnd() * cands.length))]
  }
  for (let i = cur; i >= 0; i--) {
    const e = tryLevel(i)
    if (e) return e
  }
  for (let i = cur + 1; i < LEVELS.length; i++) {
    const e = tryLevel(i)
    if (e) return e
  }
  return null
}

export function nextItem(
  run: PlacementRun,
  bank: Exercise[],
  rnd: () => number = Math.random,
): { skill: Skill; item: Exercise } | null {
  const n = run.order.length
  for (let k = 0; k < n; k++) {
    const skill = run.order[(run.turn + k) % n]
    if (run.skills[skill].done) continue
    const item = pickForSkill(run, skill, bank, rnd)
    if (item) return { skill, item }
  }
  return null
}

export function recordAnswer(run: PlacementRun, skill: Skill, item: Exercise, correct: boolean): PlacementRun {
  const prev = run.skills[skill]
  const dir: -1 | 1 = correct ? 1 : -1
  const reversals = prev.lastDir !== 0 && prev.lastDir !== dir ? prev.reversals + 1 : prev.reversals
  const history = [...prev.history, { itemId: item.id, level: item.level, correct, ruleKey: item.ruleKey }]
  const current = levelIndex(levelAt(prev.current + dir))
  const atTop = history.filter((h) => h.level === 'C2' && h.correct).length >= 2
  const atBottom = history.filter((h) => h.level === 'A1' && !h.correct).length >= 2
  const done = reversals >= MAX_REVERSALS || history.length >= run.maxPerSkill || atTop || atBottom
  return {
    ...run,
    skills: { ...run.skills, [skill]: { current, lastDir: dir, reversals, history, done } },
    turn: run.turn + 1,
    usedIds: [...run.usedIds, item.id],
  }
}

function skillLevel(sr: SkillRun): Level {
  let best: Level = 'A1'
  for (const lvl of LEVELS) {
    const at = sr.history.filter((h) => h.level === lvl)
    const right = at.filter((h) => h.correct).length
    if (right > at.length - right) best = lvl
  }
  return best
}

export function placementResult(run: PlacementRun): {
  levels: Record<Skill, Level>
  overall: Level
  weakGrammar: string[]
} {
  const levels = {} as Record<Skill, Level>
  for (const s of SKILLS) levels[s] = skillLevel(run.skills[s])
  const weakGrammar = [
    ...new Set(run.skills.grammar.history.filter((h) => !h.correct).map((h) => h.ruleKey)),
  ]
  return { levels, overall: lowerMedian(SKILLS.map((s) => levels[s])), weakGrammar }
}
