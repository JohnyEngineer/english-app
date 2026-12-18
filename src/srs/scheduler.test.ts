import { describe, expect, it } from 'vitest'
import { dueAt, newState, review } from './scheduler'

const DAY = 24 * 60 * 60 * 1000
const now = new Date('2026-12-18T10:00:00')

describe('scheduler', () => {
  it('новая карточка: состояние New, due не раньше now', () => {
    const s = newState(now)
    expect(s.state).toBe(0)
    expect(s.reps).toBe(0)
    expect(dueAt(s)).toBeGreaterThanOrEqual(now.getTime())
  })

  it('Снова на новой карточке — повтор в пределах дня', () => {
    const s = review(newState(now), 1, now)
    expect(dueAt(s) - now.getTime()).toBeLessThan(DAY)
    expect(s.reps).toBe(1)
    expect(s.last_review).toBe(now.getTime())
  })

  it('Легко планирует позже, чем Хорошо', () => {
    const s = newState(now)
    expect(dueAt(review(s, 4, now))).toBeGreaterThan(dueAt(review(s, 3, now)))
  })

  it('состояние переживает JSON-сериализацию', () => {
    const s = review(newState(now), 3, now)
    const restored = JSON.parse(JSON.stringify(s))
    expect(restored).toEqual(s)
    const next = review(restored, 3, new Date(dueAt(restored)))
    expect(dueAt(next)).toBeGreaterThan(dueAt(restored))
    expect(next.reps).toBe(2)
  })

  it('провал зрелой карточки увеличивает lapses', () => {
    let s = newState(now)
    let t = now
    for (let i = 0; i < 3; i++) {
      s = review(s, 4, t)
      t = new Date(dueAt(s))
    }
    const failed = review(s, 1, t)
    expect(failed.lapses).toBe(s.lapses + 1)
    expect(failed.state).toBe(3)
  })
})
