import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createDb, type AppDb } from './db'
import { addTestResult, DEFAULT_SETTINGS, getProfile, getSettings, getTestHistory, saveProfile, saveSettings, type Profile } from './kv'
import { dayKey, daysBetween } from './dayKey'

let db: AppDb
let n = 0
beforeEach(() => {
  db = createDb(`test-db-${++n}-${Math.random()}`)
})
afterEach(async () => {
  db.close()
  await db.delete()
})

describe('settings', () => {
  it('returns defaults on empty db', async () => {
    expect(await getSettings(db)).toEqual(DEFAULT_SETTINGS)
  })
  it('saveSettings keeps other fields', async () => {
    await saveSettings(db, { sessionMinutes: 25 })
    await saveSettings(db, { ttsRate: 1.25 })
    expect(await getSettings(db)).toEqual({ ...DEFAULT_SETTINGS, sessionMinutes: 25, ttsRate: 1.25 })
  })
})

describe('profile and test history', () => {
  const levels = { grammar: 'A1', vocabRecognition: 'A1', vocabProduction: 'A1', collocations: 'A1', reading: 'A1', listening: 'A1' } as const
  it('profile is undefined then round-trips', async () => {
    expect(await getProfile(db)).toBeUndefined()
    const p: Profile = { goal: 'speak', levels: { ...levels }, levelChangedAt: { grammar: 0, vocabRecognition: 0, vocabProduction: 0, collocations: 0, reading: 0, listening: 0 }, weakGrammar: [], onboardedAt: 1, lastTestAt: 2 }
    await saveProfile(db, p)
    expect(await getProfile(db)).toEqual(p)
  })
  it('test history appends', async () => {
    expect(await getTestHistory(db)).toEqual([])
    await addTestResult(db, { at: 1, levels: { ...levels } })
    await addTestResult(db, { at: 2, levels: { ...levels } })
    expect((await getTestHistory(db)).map((r) => r.at)).toEqual([1, 2])
  })
})

describe('tables', () => {
  it('has all v1 tables', () => {
    expect(db.tables.map((t) => t.name).sort()).toEqual(
      ['answers', 'cards', 'days', 'kv', 'mistakes', 'progress', 'recordings', 'reports', 'reviewLogs'],
    )
  })
})

describe('dayKey', () => {
  it('uses local date', () => {
    expect(dayKey(new Date(2026, 11, 18, 23, 30))).toBe('2026-12-18')
    expect(dayKey(new Date(2026, 0, 5, 0, 5))).toBe('2026-01-05')
  })
  it('daysBetween', () => {
    expect(daysBetween('2026-12-31', '2027-01-02')).toBe(2)
    expect(daysBetween('2026-03-28', '2026-03-30')).toBe(2)
    expect(daysBetween('2026-12-18', '2026-12-17')).toBe(-1)
  })
})
