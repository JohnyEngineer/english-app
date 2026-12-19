import { useCallback, useEffect, useRef, useState } from 'react'
import { db } from '../../db/db'
import type { RecordingRow } from '../../db/db'
import { getSettings } from '../../db/kv'
import { RecorderError, saveRecording, startRecording } from '../../speech/recorder'

export type Take = { blob: Blob; mimeType: string }

type Handle = Awaited<ReturnType<typeof startRecording>>

const message = (e: unknown) =>
  e instanceof RecorderError ? e.userMessage : 'Не удалось включить запись — попробуй ещё раз.'

/**
 * Запись голоса для одного экрана: `begin` включает микрофон, `end` останавливает и отдаёт запись.
 * При уходе с экрана запись останавливается, а микрофон отпускается. Сбой не бросается, а попадает в `error`.
 */
export function useRecorder() {
  const handle = useRef<Handle | null>(null)
  const starting = useRef(false)
  const alive = useRef(true)
  const [recording, setRecording] = useState(false)
  const [error, setError] = useState<string>()

  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
      const h = handle.current
      handle.current = null
      h?.stop().catch(() => {})
    }
  }, [])

  const begin = useCallback(async (): Promise<boolean> => {
    if (starting.current || handle.current) return false
    starting.current = true
    setError(undefined)
    try {
      const h = await startRecording()
      if (!alive.current) {
        h.stop().catch(() => {})
        return false
      }
      handle.current = h
      h.onError?.((e) => {
        if (handle.current !== h) return
        handle.current = null
        if (alive.current) {
          setRecording(false)
          setError(message(e))
        }
      })
      setRecording(true)
      return true
    } catch (e) {
      if (alive.current) setError(message(e))
      return false
    } finally {
      starting.current = false
    }
  }, [])

  const end = useCallback(async (): Promise<Take | null> => {
    const h = handle.current
    handle.current = null
    if (!h) return null
    if (alive.current) setRecording(false)
    try {
      return { blob: await h.stop(), mimeType: h.mimeType }
    } catch (e) {
      if (alive.current) setError(message(e))
      return null
    }
  }, [])

  return { recording, error, begin, end, clearError: () => setError(undefined) }
}

/** Сохраняет запись в базе (лишние старые того же вида удаляются). `false` — не удалось сохранить. */
export async function persistTake(kind: RecordingRow['kind'], refId: string, take: Take): Promise<boolean> {
  try {
    const { keepRecordings } = await getSettings(db)
    await saveRecording(db, { kind, refId, blob: take.blob, mimeType: take.mimeType }, keepRecordings)
    return true
  } catch {
    return false
  }
}
