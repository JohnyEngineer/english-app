export const LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'] as const
export type Level = (typeof LEVELS)[number]

export const SKILLS = [
  'grammar',
  'vocabRecognition',
  'vocabProduction',
  'collocations',
  'reading',
  'listening',
] as const
export type Skill = (typeof SKILLS)[number]

export function levelIndex(l: Level): number {
  return LEVELS.indexOf(l)
}

/** Уровень по индексу; индекс зажимается в 0..5. */
export function levelAt(i: number): Level {
  return LEVELS[Math.min(LEVELS.length - 1, Math.max(0, Math.round(i)))]
}

/** Нижняя медиана: при чётном числе берётся меньший из двух средних. */
export function lowerMedian(levels: Level[]): Level {
  if (levels.length === 0) throw new Error('lowerMedian: empty list')
  const sorted = levels.map(levelIndex).sort((a, b) => a - b)
  return levelAt(sorted[Math.floor((sorted.length - 1) / 2)])
}
