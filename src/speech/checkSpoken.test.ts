import { describe, expect, it } from 'vitest'
import { checkSpoken } from './checkSpoken'

describe('checkSpoken', () => {
  it('grades only the first alternative', () => {
    const r = checkSpoken(['He go to work every day', 'He goes to work every day'], ['He goes to work every day'])
    expect(r.outcome).toBe('wrong')
    expect(r.recognized).toBe('He go to work every day')
    expect(r.others).toEqual(['He goes to work every day'])
  })
  it('accepts a correct first alternative', () => {
    expect(checkSpoken(['I made a decision'], ['I made a decision']).outcome).toBe('correct')
  })
  it('is wrong with no alternatives', () => {
    const r = checkSpoken([], ['x'])
    expect(r.outcome).toBe('wrong')
    expect(r.recognized).toBe('')
  })
})
