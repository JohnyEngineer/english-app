import { describe, expect, it } from 'vitest'
import { gradeFromCheck, SLOW_MS } from './grade'

describe('gradeFromCheck', () => {
  it('SLOW_MS = 8000', () => expect(SLOW_MS).toBe(8000))
  it.each([
    ['wrong', 1000, undefined, 1],
    ['wrong', 20000, undefined, 1],
    ['typo', 1000, undefined, 2],
    ['typo', 1000, { spelling: true }, 1],
    ['typo', 1000, { spelling: false }, 2],
    ['almost', 1000, undefined, 2],
    ['correct', 1000, undefined, 3],
    ['correct', 8000, undefined, 3],
    ['correct', 9000, undefined, 2],
    ['override', 1000, undefined, 3],
    ['override', 9000, undefined, 2],
  ] as const)('%s, %i мс, %j -> %i', (outcome, ms, opts, expected) => {
    expect(gradeFromCheck(outcome, ms, opts)).toBe(expected)
  })
})
