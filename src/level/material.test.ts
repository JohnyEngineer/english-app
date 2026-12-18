import { describe, expect, it } from 'vitest'
import { SKILLS, type Level, type Skill } from '../content/levels'
import type { Profile } from '../db/kv'
import { levelFor } from './material'

function prof(over: Partial<Record<Skill, Level>>, rest: Level = 'C1'): Profile {
  return {
    goal: 'travel' as Profile['goal'],
    levels: { ...Object.fromEntries(SKILLS.map((s) => [s, rest])), ...over } as Record<Skill, Level>,
    levelChangedAt: Object.fromEntries(SKILLS.map((s) => [s, 0])) as Record<Skill, number>,
    weakGrammar: [],
    onboardedAt: 0,
    lastTestAt: 0,
  }
}

describe('levelFor', () => {
  it('maps materials to skills', () => {
    const p = prof({ vocabProduction: 'A2', collocations: 'B1', grammar: 'B2', reading: 'C1', listening: 'C2' })
    expect(levelFor('newWords', p)).toBe('A2')
    expect(levelFor('phrases', p)).toBe('B1')
    expect(levelFor('grammar', p)).toBe('B2')
    expect(levelFor('reading', p)).toBe('C1')
    expect(levelFor('listening', p)).toBe('C2')
  })
  it('caps speaking/writing at grammar + 1', () => {
    const p = prof({ grammar: 'B1' })
    expect(levelFor('speaking', p)).toBe('B2')
    expect(levelFor('writing', p)).toBe('B2')
  })
  it('uses overall median when lower than grammar + 1', () => {
    const p = prof({}, 'A2')
    p.levels.grammar = 'C2'
    expect(levelFor('speaking', p)).toBe('A2')
  })
  it('clamps grammar + 1 at C2', () => {
    expect(levelFor('writing', prof({}, 'C2'))).toBe('C2')
  })
})
