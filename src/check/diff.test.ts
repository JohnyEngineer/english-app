import { describe, expect, it } from 'vitest'
import { wordDiff } from './diff'

describe('wordDiff', () => {
  it('marks wrong and missing words', () => {
    expect(wordDiff('I made a decision', 'I did decision').map((t) => t.kind)).toEqual([
      'same', 'wrong', 'missing', 'same',
    ])
  })
  it('marks extra words', () => {
    expect(wordDiff('I made it', 'I made it up')).toEqual([
      { text: 'i', kind: 'same' },
      { text: 'made', kind: 'same' },
      { text: 'it', kind: 'same' },
      { text: 'up', kind: 'extra' },
    ])
  })
  it('is all same for equal sentences after normalization', () => {
    expect(wordDiff('I’m here.', "i am  here").every((t) => t.kind === 'same')).toBe(true)
  })
  it('handles empty input', () => {
    expect(wordDiff('a cat', '').map((t) => t.kind)).toEqual(['missing', 'missing'])
  })
})
