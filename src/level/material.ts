import { SKILLS, levelAt, levelIndex, lowerMedian, type Level, type Skill } from '../content/levels'
import type { Profile } from '../db/kv'

export type Material = 'newWords' | 'phrases' | 'grammar' | 'reading' | 'listening' | 'speaking' | 'writing'

const SKILL_OF: Record<Exclude<Material, 'speaking' | 'writing'>, Skill> = {
  newWords: 'vocabProduction',
  phrases: 'collocations',
  grammar: 'grammar',
  reading: 'reading',
  listening: 'listening',
}

/** Уровень материала по таблице §6.1a дизайна. */
export function levelFor(m: Material, p: Profile): Level {
  if (m === 'speaking' || m === 'writing') {
    const overall = lowerMedian(SKILLS.map((s) => p.levels[s]))
    const cap = levelAt(levelIndex(p.levels.grammar) + 1)
    return levelIndex(overall) <= levelIndex(cap) ? overall : cap
  }
  return p.levels[SKILL_OF[m]]
}
