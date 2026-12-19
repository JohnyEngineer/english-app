import type { Exercise } from '../content/schema'
import type { AppDb } from '../db/db'
import { dayKey } from '../db/dayKey'
import { getSettings } from '../db/kv'
import { updateLevels } from '../level/tracker'
import { buildDailySession, type Block, type Minutes } from './buildDailySession'
import { loadSessionContext } from './context'
import { findExercises } from './exerciseLookup'

/** `block` — индекс блока; `item` — индекс шага внутри блока (карточка, слово, упражнение). */
export type SessionPosition = { block: number; item: number }

/** План занятия на день: собирается один раз и дальше только продвигается. */
export type DailySession = {
  date: string
  minutes: Minutes
  blocks: Block[]
  /** Упражнения блоков grammar и fluency (speakPhrases): занятие продолжается и без повторной загрузки материала. */
  exercises: Exercise[]
  position: SessionPosition
  done: boolean
}

const PREFIX = 'session:'
export const sessionKey = (date: string) => `${PREFIX}${date}`

export async function getSession(db: AppDb, date: string): Promise<DailySession | undefined> {
  return (await db.kv.get(sessionKey(date)))?.value as DailySession | undefined
}

function exerciseIdsOf(blocks: Block[]): string[] {
  return blocks.flatMap((b) => {
    if (b.kind === 'grammar') return b.exerciseIds
    if (b.kind === 'fluency' && b.activity === 'speakPhrases') return b.refIds
    return []
  })
}

/**
 * План на сегодня (`kv` `session:<день>`). Уже сохранённый план возвращается как есть — даже если
 * данные или настройки изменились; планы прошлых дней удаляются при сборке нового.
 */
export async function getOrCreateSession(db: AppDb, now: Date): Promise<DailySession> {
  const date = dayKey(now)
  const existing = await getSession(db, date)
  if (existing) return existing

  const [ctx, settings] = await Promise.all([loadSessionContext(db, now), getSettings(db)])
  const blocks = buildDailySession(ctx, settings.sessionMinutes)
  const exercises = await findExercises(exerciseIdsOf(blocks), [...ctx.grammarPool, ...ctx.speakPool])
  const built: DailySession = {
    date,
    minutes: settings.sessionMinutes,
    blocks,
    exercises,
    position: { block: 0, item: 0 },
    done: false,
  }
  // Параллельная сборка (главная и занятие сразу) не должна дать два разных плана: побеждает первый записанный.
  return db.transaction('rw', db.kv, async () => {
    const raced = await getSession(db, date)
    if (raced) return raced
    await db.kv.where('key').startsWith(PREFIX).delete()
    await db.kv.put({ key: sessionKey(date), value: built })
    return built
  })
}

async function update(db: AppDb, date: string, patch: Partial<DailySession>): Promise<void> {
  await db.transaction('rw', db.kv, async () => {
    const s = await getSession(db, date)
    if (s) await db.kv.put({ key: sessionKey(date), value: { ...s, ...patch } })
  })
}

/** Сохраняет позицию после шага; план другого (удалённого) дня не воскрешается. */
export function advance(db: AppDb, date: string, position: SessionPosition): Promise<void> {
  return update(db, date, { position })
}

/** Занятие завершено: день засчитан в серию, уровни переоценены. */
export async function completeSession(db: AppDb, date: string, now = Date.now()): Promise<void> {
  await db.transaction('rw', [db.kv, db.days], async () => {
    const s = await getSession(db, date)
    if (s) await db.kv.put({ key: sessionKey(date), value: { ...s, done: true, position: { block: s.blocks.length, item: 0 } } })
    const row = await db.days.get(date)
    await db.days.put({ date, sessionDone: true, activeMs: row?.activeMs ?? 0 })
  })
  await updateLevels(db, now)
}

/** Начато ли занятие (есть пройденные шаги). */
export const isStarted = (s: DailySession) => s.position.block > 0 || s.position.item > 0
