import { SKILLS, levelAt, levelIndex, type Level } from '../content/levels'
import type { AnswerRow, AppDb } from '../db/db'
import { getProfile, saveProfile, type Profile } from '../db/kv'

const WINDOW = 30
const MIN_ANSWERS = 20
const PROMOTE_AT = 0.85
const DEMOTE_AT = 0.5

/** Новый уровень навыка по последним ответам на текущем уровне (не раньше `since`). */
export function evaluateSkill(answers: AnswerRow[], current: Level, since: number): Level {
  const recent = answers
    .filter((a) => a.level === current && a.at >= since)
    .sort((a, b) => b.at - a.at)
    .slice(0, WINDOW)
  if (recent.length < MIN_ANSWERS) return current
  const accuracy = recent.filter((a) => a.correct).length / recent.length
  if (accuracy >= PROMOTE_AT) return levelAt(levelIndex(current) + 1)
  if (accuracy <= DEMOTE_AT) return levelAt(levelIndex(current) - 1)
  return current
}

/** Переоценивает все навыки (не более шага за вызов); вызывается после онбординга. */
export async function updateLevels(db: AppDb, now: number): Promise<Profile> {
  const profile = await getProfile(db)
  if (!profile) throw new Error('updateLevels: профиль не найден (онбординг не пройден)')
  const levels = { ...profile.levels }
  const levelChangedAt = { ...profile.levelChangedAt }
  for (const skill of SKILLS) {
    const since = profile.levelChangedAt[skill] ?? 0
    const answers = await db.answers.where('skill').equals(skill).toArray()
    const next = evaluateSkill(answers, profile.levels[skill], since)
    if (next !== profile.levels[skill]) {
      levels[skill] = next
      levelChangedAt[skill] = now
    }
  }
  const updated: Profile = { ...profile, levels, levelChangedAt }
  await saveProfile(db, updated)
  return updated
}
