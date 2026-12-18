import { describe, expect, it } from 'vitest'
import type { AnswerRow, MistakeRow } from '../db/db'
import { grammarStatus } from './grammarStatus'

const answers = (n: number, correct: number, ruleKey = 't'): AnswerRow[] =>
  Array.from({ length: n }, (_, i) => ({
    exerciseId: `e${i}`, skill: 'grammar', level: 'A1', ruleKey, correct: i < correct, at: i,
  }))

describe('grammarStatus', () => {
  it('20 answers, 16 correct -> done', () => {
    expect(grammarStatus('t', answers(20, 16), [], [])).toBe('done')
  })
  it('only the last 20 answers count', () => {
    const old = answers(10, 0).map((a) => ({ ...a, at: a.at - 100 }))
    expect(grammarStatus('t', [...old, ...answers(20, 20)], [], [])).toBe('done')
  })
  it('15 of 20 correct -> learning', () => {
    expect(grammarStatus('t', answers(20, 15), [], [])).toBe('learning')
  })
  it('19 answers all correct -> learning', () => {
    expect(grammarStatus('t', answers(19, 19), [], [])).toBe('learning')
  })
  it('weakGrammar wins even at 100%', () => {
    expect(grammarStatus('t', answers(20, 20), [], ['t'])).toBe('weak')
  })
  it('a mistake with ruleKey === topicId -> weak', () => {
    const m: MistakeRow = { id: 'x', ruleKey: 't', addedAt: 1, lastWrongAt: 1, successDays: [] }
    expect(grammarStatus('t', [], [m], [])).toBe('weak')
  })
  it('no answers -> new; other topics answers ignored', () => {
    expect(grammarStatus('t', [], [], [])).toBe('new')
    expect(grammarStatus('t', answers(5, 5, 'other'), [], [])).toBe('new')
  })
})
