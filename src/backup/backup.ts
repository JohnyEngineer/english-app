import type { AppDb } from '../db/db'
import type { Profile } from '../db/kv'

export type BackupFile = {
  format: 'english-app-backup'
  version: 1
  exportedAt: number
  tables: Record<string, unknown[]>
}

const FORMAT = 'english-app-backup'
const VERSION = 1
const USER_MESSAGE = 'Это не файл копии приложения или он от другой версии.'
const REMINDER_DAYS = 14
const DAY_MS = 24 * 60 * 60 * 1000

export class BackupError extends Error {
  userMessage: string
  constructor(detail: string, userMessage: string = USER_MESSAGE) {
    super(detail)
    this.name = 'BackupError'
    this.userMessage = userMessage
  }
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(reader.error)
    reader.onload = () => {
      const bytes = new Uint8Array(reader.result as ArrayBuffer)
      let bin = ''
      for (let i = 0; i < bytes.length; i += 0x8000) {
        bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
      }
      resolve(btoa(bin))
    }
    reader.readAsArrayBuffer(blob)
  })
}

function base64ToBlob(b64: string, type: string): Blob {
  const bin = atob(b64)
  const bytes = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
  return new Blob([bytes], { type })
}

export async function exportAll(db: AppDb, o: { includeRecordings: boolean }): Promise<BackupFile> {
  const tables: Record<string, unknown[]> = {}
  for (const t of db.tables) {
    if (t.name === 'recordings') {
      if (!o.includeRecordings) continue
      const rows = (await t.toArray()) as Array<{ blob: Blob } & Record<string, unknown>>
      tables.recordings = await Promise.all(
        rows.map(async (r) => ({ ...r, blob: { base64: await blobToBase64(r.blob) } })),
      )
    } else {
      tables[t.name] = await t.toArray()
    }
  }
  return { format: FORMAT, version: VERSION, exportedAt: Date.now(), tables }
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}

/** Validates the whole file and decodes recordings. Throws BackupError; touches no DB. */
function parse(db: AppDb, data: unknown): Map<string, unknown[]> {
  if (!isPlainObject(data) || data.format !== FORMAT || data.version !== VERSION || !isPlainObject(data.tables)) {
    throw new BackupError('bad header')
  }
  const known = new Set(db.tables.map((t) => t.name))
  const out = new Map<string, unknown[]>()
  for (const [name, rows] of Object.entries(data.tables)) {
    if (!known.has(name)) throw new BackupError(`unknown table ${name}`)
    if (!Array.isArray(rows) || !rows.every(isPlainObject)) throw new BackupError(`bad rows in ${name}`)
    if (name === 'recordings') {
      out.set(name, rows.map((r) => decodeRecording(r as Record<string, unknown>)))
    } else {
      out.set(name, rows)
    }
  }
  return out
}

function decodeRecording(r: Record<string, unknown>): Record<string, unknown> {
  const b = r.blob
  if (!isPlainObject(b) || typeof b.base64 !== 'string' || typeof r.mimeType !== 'string') {
    throw new BackupError('bad recording')
  }
  try {
    return { ...r, blob: base64ToBlob(b.base64, r.mimeType) }
  } catch {
    throw new BackupError('bad recording base64')
  }
}

/** Validates a backup file without touching the DB: lets the UI confirm before the destructive import. */
export function validateBackup(db: AppDb, data: unknown): { hasRecordings: boolean } {
  const parsed = parse(db, data)
  return { hasRecordings: parsed.has('recordings') }
}

/**
 * Replaces ALL tables with the file's content in one transaction.
 * A table absent from the file (e.g. recordings exported without audio) is cleared:
 * the file is the full truth.
 */
export async function importAll(db: AppDb, data: unknown): Promise<void> {
  const parsed = parse(db, data)
  try {
    await db.transaction('rw', db.tables, async () => {
      for (const t of db.tables) {
        await t.clear()
        const rows = parsed.get(t.name)
        if (rows && rows.length) await t.bulkAdd(rows)
      }
    })
  } catch (e) {
    throw new BackupError(`write failed: ${(e as Error).message}`)
  }
}

export function backupReminderDue(p: Profile, now: number): boolean {
  return now - (p.lastBackupAt ?? p.onboardedAt) >= REMINDER_DAYS * DAY_MS
}
