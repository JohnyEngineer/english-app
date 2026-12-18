import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createDb, type AppDb, type CardRow } from '../db/db'
import { saveProfile, getProfile, type Profile } from '../db/kv'
import { BackupError, backupReminderDue, exportAll, importAll } from './backup'

const MSG = 'Это не файл копии приложения или он от другой версии.'
const DAY = 24 * 60 * 60 * 1000

const profile: Profile = {
  goal: 'general' as Profile['goal'],
  levels: {
    grammar: 'A2', vocabRecognition: 'B1', vocabProduction: 'A2',
    collocations: 'A1', reading: 'B1', listening: 'A2',
  },
  levelChangedAt: {
    grammar: 1, vocabRecognition: 1, vocabProduction: 1,
    collocations: 1, reading: 1, listening: 1,
  },
  weakGrammar: [],
  onboardedAt: 1000,
  lastTestAt: 1000,
}

function card(id: string): CardRow {
  return {
    id, itemId: id.split(':')[0], itemType: 'word', kind: 'recognition' as CardRow['kind'],
    fsrs: {} as CardRow['fsrs'], due: 5, suspended: false, known: false,
  }
}

let db: AppDb
let n = 0
beforeEach(() => {
  db = createDb(`backup-test-${n++}`)
})

async function seed() {
  await saveProfile(db, profile)
  await db.cards.bulkAdd([card('a:recognition'), card('b:recognition')])
  await db.answers.add({
    exerciseId: 'e1', skill: 'grammar', level: 'A1', ruleKey: 'r', correct: true, at: 7,
  })
  await db.days.put({ date: '2026-12-18', sessionDone: true, activeMs: 100 })
}

describe('backup', () => {
  it('export -> clear -> import restores data', async () => {
    await seed()
    const file = await exportAll(db, { includeRecordings: false })
    expect(file.format).toBe('english-app-backup')
    expect(file.version).toBe(1)
    const viaJson = JSON.parse(JSON.stringify(file))
    await Promise.all(db.tables.map((t) => t.clear()))
    await importAll(db, viaJson)
    expect((await db.cards.toArray()).map((c) => c.id).sort()).toEqual(['a:recognition', 'b:recognition'])
    expect(await db.answers.count()).toBe(1)
    expect((await db.answers.toArray())[0].exerciseId).toBe('e1')
    expect(await getProfile(db)).toEqual(profile)
    expect(await db.days.get('2026-12-18')).toBeTruthy()
  })

  // fake-indexeddb under jsdom does not preserve Blob through structured clone
  // (real Safari does), so the codec is tested with Blob rows at the table boundary.
  it('exports recordings as base64 with mimeType and decodes them back to a Blob', async () => {
    const row = {
      id: 1, kind: 'phrase' as const, refId: 'p1', mimeType: 'audio/mp4', createdAt: 9,
      blob: new Blob([new Uint8Array([1, 2, 3, 250])], { type: 'audio/mp4' }),
    }
    const rec = db.tables.find((t) => t.name === 'recordings')!
    vi.spyOn(rec, 'toArray').mockResolvedValue([row])
    const without = await exportAll(db, { includeRecordings: false })
    expect(without.tables.recordings).toBeUndefined()
    const file = JSON.parse(JSON.stringify(await exportAll(db, { includeRecordings: true })))
    expect(file.tables.recordings[0]).toMatchObject({ refId: 'p1', mimeType: 'audio/mp4', blob: { base64: 'AQID+g==' } })
    const add = vi.spyOn(rec, 'bulkAdd')
    await importAll(db, file)
    const [added] = add.mock.calls[0][0] as unknown as Array<typeof row>
    expect(added.blob).toBeInstanceOf(Blob)
    expect(added.blob.size).toBe(4)
    expect(added.blob.type).toBe('audio/mp4')
    expect(added.refId).toBe('p1')
  })

  it('import without recordings clears existing recordings', async () => {
    const file = await exportAll(db, { includeRecordings: false })
    await db.recordings.add({
      kind: 'phrase', refId: 'p1', blob: new Blob(['x']), mimeType: 'audio/mp4', createdAt: 1,
    })
    await importAll(db, file)
    expect(await db.recordings.count()).toBe(0)
  })

  it('exportAll does not mutate the db', async () => {
    await seed()
    await exportAll(db, { includeRecordings: true })
    expect(await db.cards.count()).toBe(2)
  })

  const bad: [string, unknown][] = [
    ['non-object', 'hello'],
    ['null', null],
    ['wrong format', { format: 'x' }],
    ['wrong version', { format: 'english-app-backup', version: 2, exportedAt: 1, tables: {} }],
    ['no tables', { format: 'english-app-backup', version: 1, exportedAt: 1 }],
    ['unknown table', { format: 'english-app-backup', version: 1, exportedAt: 1, tables: { evil: [] } }],
    ['table not array', { format: 'english-app-backup', version: 1, exportedAt: 1, tables: { cards: {} } }],
    ['row not object', { format: 'english-app-backup', version: 1, exportedAt: 1, tables: { cards: [1] } }],
    ['bad recording', { format: 'english-app-backup', version: 1, exportedAt: 1, tables: { recordings: [{ kind: 'phrase', blob: 'zzz' }] } }],
  ]
  it.each(bad)('rejects %s and leaves data untouched', async (_n, data) => {
    await seed()
    const err = await importAll(db, data).catch((e) => e)
    expect(err).toBeInstanceOf(BackupError)
    expect((err as BackupError).userMessage).toBe(MSG)
    expect(await db.cards.count()).toBe(2)
    expect(await getProfile(db)).toEqual(profile)
  })

  it('rolls back everything when a table fails mid-import', async () => {
    await seed()
    const file = JSON.parse(JSON.stringify(await exportAll(db, { includeRecordings: false })))
    file.tables.cards = [card('dup:recognition'), card('dup:recognition')]
    const err = await importAll(db, file).catch((e) => e)
    expect(err).toBeInstanceOf(BackupError)
    expect((await db.cards.toArray()).map((c) => c.id).sort()).toEqual(['a:recognition', 'b:recognition'])
    expect(await db.answers.count()).toBe(1)
    expect(await getProfile(db)).toEqual(profile)
  })

  it('backupReminderDue: 13 days false, 14 days true; prefers lastBackupAt', () => {
    const p = { ...profile, onboardedAt: 0 }
    expect(backupReminderDue(p, 13 * DAY)).toBe(false)
    expect(backupReminderDue(p, 14 * DAY)).toBe(true)
    const q = { ...p, lastBackupAt: 10 * DAY }
    expect(backupReminderDue(q, 14 * DAY)).toBe(false)
    expect(backupReminderDue(q, 24 * DAY)).toBe(true)
  })
})
