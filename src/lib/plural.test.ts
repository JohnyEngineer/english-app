import { describe, expect, it } from 'vitest'
import { plural } from './plural'

describe('plural', () => {
  it('picks the Russian form for the number', () => {
    const f = (n: number) => plural(n, 'день', 'дня', 'дней')
    expect([1, 2, 5, 11, 14, 21, 22, 25, 101, 111].map(f)).toEqual([
      'день', 'дня', 'дней', 'дней', 'дней', 'день', 'дня', 'дней', 'день', 'дней',
    ])
  })
})
