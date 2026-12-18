import { describe, expect, it } from 'vitest'
import { LEVELS, SKILLS, type Level, type Skill } from '../content/levels'
import type { Exercise } from '../content/schema'
import { nextItem, placementResult, recordAnswer, startPlacement, type PlacementRun } from './placement'

function ex(id: string, level: Level, skill: Skill, ruleKey = 'r'): Exercise {
  return { id, level, skill, ruleKey, type: 'mcq' } as unknown as Exercise
}

function fullBank(perLevel = 12, skills: readonly Skill[] = SKILLS): Exercise[] {
  const out: Exercise[] = []
  for (const s of skills)
    for (const l of LEVELS)
      for (let i = 0; i < perLevel; i++) out.push(ex(`${s}-${l}-${i}`, l, s, `rule-${s}-${l}-${i}`))
  return out
}

const rnd0 = () => 0

/** Прогоняет последовательность ответов для одного навыка; возвращает run и уровни выданных заданий. */
function drive(skill: Skill, answers: boolean[], bank = fullBank(), opts?: Parameters<typeof startPlacement>[0]) {
  let run = startPlacement(opts)
  const levels: Level[] = []
  for (const correct of answers) {
    const only = { ...run, order: [skill] }
    const n = nextItem(only, bank, rnd0)
    expect(n).not.toBeNull()
    levels.push(n!.item.level)
    run = recordAnswer(run, skill, n!.item, correct)
  }
  return { run, levels }
}

describe('placement', () => {
  it('starts at A2 with defaults', () => {
    const run = startPlacement()
    expect(run.maxPerSkill).toBe(10)
    expect(run.turn).toBe(0)
    expect(run.usedIds).toEqual([])
    for (const s of SKILLS) expect(run.skills[s].current).toBe(1)
  })

  it('A2✓ B1✓ B2✗ B1✓ -> done, B1', () => {
    const { run, levels } = drive('grammar', [true, true, false, true])
    expect(levels).toEqual(['A2', 'B1', 'B2', 'B1'])
    expect(run.skills.grammar.done).toBe(true)
    expect(run.skills.grammar.reversals).toBe(2)
    expect(placementResult(run).levels.grammar).toBe('B1')
  })

  it('A2✗ A1✗ A1✗ -> A1', () => {
    const { run } = drive("grammar", [false, false, false])
    expect(run.skills.grammar.done).toBe(true)
    expect(placementResult(run).levels.grammar).toBe('A1')
  })

  it('A2✓ B1✓ B2✓ C1✓ C2✓ C2✓ -> C2', () => {
    const { run, levels } = drive('reading', [true, true, true, true, true, true])
    expect(levels).toEqual(['A2', 'B1', 'B2', 'C1', 'C2', 'C2'])
    expect(run.skills.reading.done).toBe(true)
    expect(placementResult(run).levels.reading).toBe('C2')
  })

  it('first move is not a reversal', () => {
    const { run } = drive('grammar', [false])
    expect(run.skills.grammar.reversals).toBe(0)
    expect(run.skills.grammar.done).toBe(false)
  })

  it('finishes at maxPerSkill', () => {
    const { run } = drive('grammar', [true, false, true], fullBank(), { maxPerSkill: 3 })
    expect(run.skills.grammar.done).toBe(true)
  })

  it('start level is honoured', () => {
    const run = startPlacement({ start: { grammar: 'B2' } })
    const n = nextItem({ ...run, order: ['grammar'] }, fullBank(), rnd0)
    expect(n!.item.level).toBe('B2')
    expect(n!.item.skill).toBe('grammar')
  })

  it('falls back to a lower level, then higher, when the bank lacks the level', () => {
    const bank = fullBank().filter((e) => !(e.skill === 'reading' && e.level === 'B2'))
    const run = startPlacement({ start: { reading: 'B2' } })
    expect(nextItem({ ...run, order: ['reading'] }, bank, rnd0)!.item.level).toBe('B1')
    const onlyHigh = bank.filter((e) => !(e.skill === 'reading' && LEVELS.indexOf(e.level) < 3))
    expect(nextItem({ ...run, order: ['reading'] }, onlyHigh, rnd0)!.item.level).toBe('C1')
  })

  it('skills are interleaved round-robin and done skills skipped', () => {
    const bank = fullBank()
    let run = startPlacement()
    const seen: Skill[] = []
    for (let i = 0; i < SKILLS.length; i++) {
      const n = nextItem(run, bank, rnd0)!
      seen.push(n.skill)
      run = recordAnswer(run, n.skill, n.item, true)
    }
    expect(seen).toEqual([...SKILLS])
    expect(run.turn).toBe(SKILLS.length)
  })

  it('skill with an empty bank is done; null when all skills are done', () => {
    const bank = fullBank(12, ['grammar'])
    let run = startPlacement({ maxPerSkill: 2 })
    let guard = 0
    for (let n = nextItem(run, bank, rnd0); n && guard < 50; n = nextItem(run, bank, rnd0), guard++)
      run = recordAnswer(run, n.skill, n.item, true)
    expect(nextItem(run, bank, rnd0)).toBeNull()
    expect(placementResult(run).levels.reading).toBe('A1')
    expect(placementResult(run).levels.grammar).not.toBe('A1')
  })

  it('does not reuse items', () => {
    const bank = [ex('a', 'A2', 'grammar'), ex('b', 'A2', 'grammar')]
    let run = startPlacement()
    run = { ...run, order: ['grammar'] }
    const n1 = nextItem(run, bank, rnd0)!
    run = recordAnswer(run, 'grammar', n1.item, true)
    const n2 = nextItem(run, bank, rnd0)!
    expect(n2.item.id).not.toBe(n1.item.id)
  })

  it('uses rnd to pick among candidates', () => {
    const bank = [ex('a', 'A2', 'grammar'), ex('b', 'A2', 'grammar'), ex('c', 'A2', 'grammar')]
    const run = { ...startPlacement(), order: ['grammar'] as Skill[] }
    expect(nextItem(run, bank, () => 0)!.item.id).toBe('a')
    expect(nextItem(run, bank, () => 0.99)!.item.id).toBe('c')
  })

  it('weakGrammar lists ruleKeys of wrong grammar answers (unique, grammar only)', () => {
    let run: PlacementRun = startPlacement()
    run = recordAnswer(run, 'grammar', ex('g1', 'A2', 'grammar', 'tenses'), false)
    run = recordAnswer(run, 'grammar', ex('g2', 'A1', 'grammar', 'tenses'), false)
    run = recordAnswer(run, 'grammar', ex('g3', 'A1', 'grammar', 'articles'), true)
    run = recordAnswer(run, 'reading', ex('r1', 'A2', 'reading', 'gist'), false)
    expect(placementResult(run).weakGrammar).toEqual(['tenses'])
  })

  it('overall is the lower median of skill levels', () => {
    let run = startPlacement()
    run = recordAnswer(run, 'grammar', ex('g', 'B2', 'grammar'), true)
    const r = placementResult(run)
    expect(r.overall).toBe('A1')
  })

  it('recordAnswer does not mutate its input and run is JSON-serializable', () => {
    const run = startPlacement()
    const snap = JSON.stringify(run)
    const next = recordAnswer(run, 'grammar', ex('g', 'A2', 'grammar'), true)
    expect(JSON.stringify(run)).toBe(snap)
    expect(next).not.toBe(run)
    expect(JSON.parse(JSON.stringify(next))).toEqual(next)
  })
})
