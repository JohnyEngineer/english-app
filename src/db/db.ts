import Dexie, { type Table } from 'dexie'
import type { Level, Skill } from '../content/levels'
import type { CardKind, FsrsState } from '../srs/types'

export type KvRow = { key: string; value: unknown }

export type CardRow = {
  id: string // `${itemId}:${kind}`
  itemId: string
  itemType: 'word' | 'phrase'
  kind: CardKind
  fsrs: FsrsState
  due: number
  suspended: boolean
  known: boolean
}

export type ReviewLogRow = { id?: number; cardId: string; rating: 1 | 2 | 3 | 4; at: number }

export type AnswerRow = {
  id?: number
  exerciseId: string
  skill: Skill
  level: Level
  ruleKey: string
  correct: boolean
  at: number
}

export type MistakeRow = {
  id: string
  ruleKey: string
  addedAt: number
  lastWrongAt: number
  successDays: string[]
}

export type ProgressRow = { key: string; value: unknown; at: number }

export type RecordingRow = {
  id?: number
  kind: 'phrase' | 'fourThreeTwo' | 'retell' | 'discussion'
  refId: string
  blob: Blob
  mimeType: string
  createdAt: number
}

export type ReportRow = {
  id?: number
  kind: 'contentError' | 'acceptedCandidate'
  itemId: string
  text: string
  at: number
}

export type DayRow = { date: string; sessionDone: boolean; activeMs: number }

export class AppDb extends Dexie {
  kv!: Table<KvRow, string>
  cards!: Table<CardRow, string>
  reviewLogs!: Table<ReviewLogRow, number>
  answers!: Table<AnswerRow, number>
  mistakes!: Table<MistakeRow, string>
  progress!: Table<ProgressRow, string>
  recordings!: Table<RecordingRow, number>
  reports!: Table<ReportRow, number>
  days!: Table<DayRow, string>

  constructor(name = 'english-app') {
    super(name)
    this.version(1).stores({
      kv: '&key',
      cards: '&id, itemId, kind, due, suspended',
      reviewLogs: '++id, cardId, at',
      answers: '++id, skill, ruleKey, at',
      mistakes: '&id, ruleKey, lastWrongAt',
      progress: '&key',
      recordings: '++id, kind, refId, createdAt',
      reports: '++id, kind, itemId, at',
      days: '&date',
    })
  }
}

export function createDb(name?: string): AppDb {
  return new AppDb(name)
}

export const db = createDb('english-app')
