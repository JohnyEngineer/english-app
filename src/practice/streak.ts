import { daysBetween } from '../db/dayKey'

/** Consecutive done days ending today or yesterday; otherwise 0. */
export function streak(doneDays: string[], today: string): number {
  const days = [...new Set(doneDays)].sort().reverse()
  if (days.length === 0 || daysBetween(days[0], today) > 1) return 0
  let count = 1
  while (count < days.length && daysBetween(days[count], days[count - 1]) === 1) count++
  return count
}
