import type { Goal } from '../content/schema'
import type { Level, Skill } from '../content/levels'
import type { AppDb } from './db'

export type Settings = {
  sessionMinutes: 10 | 15 | 25
  ttsRate: 0.75 | 1 | 1.25
  voiceURI?: string
  asrMode: 'auto' | 'selfCheck'
  keepRecordings: number
}

export const DEFAULT_SETTINGS: Settings = {
  sessionMinutes: 15,
  ttsRate: 1,
  asrMode: 'auto',
  keepRecordings: 50,
}

export type Profile = {
  goal: Goal
  levels: Record<Skill, Level>
  levelChangedAt: Record<Skill, number>
  weakGrammar: string[]
  onboardedAt: number
  lastTestAt: number
  lastBackupAt?: number
}

export type TestResult = { at: number; levels: Record<Skill, Level> }

let snapshot: Settings = DEFAULT_SETTINGS

/**
 * Настройки, прочитанные или сохранённые последними (до первого чтения — по умолчанию). Нужны там,
 * где ждать базу нельзя: озвучка должна стартовать синхронно в обработчике нажатия.
 */
export function settingsSnapshot(): Settings {
  return snapshot
}

export async function getSettings(db: AppDb): Promise<Settings> {
  const row = await db.kv.get('settings')
  snapshot = { ...DEFAULT_SETTINGS, ...((row?.value as Partial<Settings> | undefined) ?? {}) }
  return snapshot
}

export async function saveSettings(db: AppDb, patch: Partial<Settings>): Promise<Settings> {
  const next = { ...(await getSettings(db)), ...patch }
  await db.kv.put({ key: 'settings', value: next })
  snapshot = next
  return next
}

export async function getProfile(db: AppDb): Promise<Profile | undefined> {
  return (await db.kv.get('profile'))?.value as Profile | undefined
}

export async function saveProfile(db: AppDb, p: Profile): Promise<void> {
  await db.kv.put({ key: 'profile', value: p })
}

export async function getTestHistory(db: AppDb): Promise<TestResult[]> {
  return ((await db.kv.get('testHistory'))?.value as TestResult[] | undefined) ?? []
}

export async function addTestResult(db: AppDb, r: TestResult): Promise<void> {
  const history = await getTestHistory(db)
  await db.kv.put({ key: 'testHistory', value: [...history, r] })
}
