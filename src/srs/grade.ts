import type { CheckOutcome } from '../check/checkAnswer'
import type { Rating } from './scheduler'

export const SLOW_MS = 8000

export function gradeFromCheck(
  outcome: CheckOutcome | 'override',
  elapsedMs: number,
  opts?: { spelling?: boolean },
): Rating {
  switch (outcome) {
    case 'wrong':
      return 1
    case 'typo':
      return opts?.spelling ? 1 : 2
    case 'almost':
      return 2
    default:
      return elapsedMs > SLOW_MS ? 2 : 3
  }
}
