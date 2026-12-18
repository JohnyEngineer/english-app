import { checkAnswer, type CheckResult } from '../check/checkAnswer'

export type SpokenResult = CheckResult & { recognized: string; others: string[] }

/**
 * Grades only the first alternative: the recognizer often returns a "corrected"
 * variant with equal confidence, which would hide the learner's grammar slip.
 * The other alternatives are returned for display only.
 */
export function checkSpoken(alternatives: string[], accepted: string[]): SpokenResult {
  const recognized = alternatives[0] ?? ''
  return { ...checkAnswer(recognized, accepted), recognized, others: alternatives.slice(1) }
}
