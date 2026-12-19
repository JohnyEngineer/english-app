import { describe, expect, it } from 'vitest'
import type { AnswerRow, MistakeRow } from '../db/db'
import { grammarStatus } from './grammarStatus'

const answers = (n: number, correct: number, ruleKey = 't'): AnswerRow[] =>
  Array.from({ length: n }, (_, i) => ({
    exerciseId: `e${i}`, skill: 'grammar', level: 'A1', ruleKey, correct: i < correct, at: i,
  }))

describe('grammarStatus', () => {
  it('20 answers, 16 correct -> done', () => {
    expect(grammarStatus('t', answers(20, 16), [], [], 0)).toBe('done')
  })
  it('only the last 20 answers count', () => {
    const old = answers(10, 0).map((a) => ({ ...a, at: a.at - 100 }))
    expect(grammarStatus('t', [...old, ...answers(20, 20)], [], [], 0)).toBe('done')
  })
  it('15 of 20 correct -> learning', () => {
    expect(grammarStatus('t', answers(20, 15), [], [], 0)).toBe('learning')
  })
  it('19 answers all correct -> learning', () => {
    expect(grammarStatus('t', answers(19, 19), [], [], 0)).toBe('learning')
  })
  it('a weak topic stays weak at 100% while it has fewer than 20 answers after the test', () => {
    const beforeTest = answers(20, 20)
    const afterTest = answers(19, 19).map((a) => ({ ...a, at: 100 + a.at }))
    expect(grammarStatus('t', beforeTest, [], ['t'], 50)).toBe('weak')
    expect(grammarStatus('t', [...beforeTest, ...afterTest], [], ['t'], 50)).toBe('weak')
  })
  it('a weak topic counts as done once its answers after the test meet the done rule', () => {
    const afterTest = answers(20, 16).map((a) => ({ ...a, at: 100 + a.at }))
    expect(grammarStatus('t', afterTest, [], ['t'], 50)).toBe('done')
  })
  it('a weak topic below the done rule after the test stays weak', () => {
    const afterTest = answers(20, 15).map((a) => ({ ...a, at: 100 + a.at }))
    expect(grammarStatus('t', afterTest, [], ['t'], 50)).toBe('weak')
  })
  it('a mistake with ruleKey === topicId -> weak', () => {
    const m: MistakeRow = { id: 'x', ruleKey: 't', addedAt: 1, lastWrongAt: 1, successDays: [] }
    expect(grammarStatus('t', [], [m], [], 0)).toBe('weak')
  })
  it('a pending mistake keeps a weak topic weak even when it meets the done rule after the test', () => {
    const m: MistakeRow = { id: 'x', ruleKey: 't', addedAt: 1, lastWrongAt: 1, successDays: [] }
    const afterTest = answers(20, 20).map((a) => ({ ...a, at: 100 + a.at }))
    expect(grammarStatus('t', afterTest, [m], ['t'], 50)).toBe('weak')
  })
  it('no answers -> new; other topics answers ignored', () => {
    expect(grammarStatus('t', [], [], [], 0)).toBe('new')
    expect(grammarStatus('t', answers(5, 5, 'other'), [], [], 0)).toBe('new')
  })
})
