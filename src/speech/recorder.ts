import type { AppDb, RecordingRow } from '../db/db'
import { isAsrActive, waitForMicGap } from './asr'

export class RecorderError extends Error {
  userMessage: string
  constructor(userMessage: string) {
    super(userMessage)
    this.name = 'RecorderError'
    this.userMessage = userMessage
  }
}

const MIME_CANDIDATES = ['audio/mp4', 'audio/webm']

export function pickMimeType(isSupported: (t: string) => boolean): string | undefined {
  return MIME_CANDIDATES.find((t) => isSupported(t))
}

export async function startRecording(): Promise<{
  mimeType: string
  stop(): Promise<Blob>
  /** Вызывается, если запись оборвалась сама (до `stop`). */
  onError(cb: (e: RecorderError) => void): void
}> {
  if (isAsrActive()) {
    throw new RecorderError('Подожди, пока закончится распознавание речи, и попробуй ещё раз.')
  }
  const MR = (globalThis as { MediaRecorder?: typeof MediaRecorder }).MediaRecorder
  const devices = typeof navigator !== 'undefined' ? navigator.mediaDevices : undefined
  if (!MR || !devices?.getUserMedia) {
    throw new RecorderError('Запись голоса не поддерживается на этом устройстве.')
  }
  // микрофон освобождается не сразу после распознавания: иначе запись выходит пустой (спайк)
  await waitForMicGap()
  let stream: MediaStream
  try {
    stream = await devices.getUserMedia({ audio: true })
  } catch (e) {
    const denied = e instanceof Error && (e.name === 'NotAllowedError' || e.name === 'SecurityError')
    throw new RecorderError(
      denied ? 'Разреши доступ к микрофону в настройках Safari.' : 'Не удалось включить микрофон — попробуй ещё раз.',
    )
  }
  let released = false
  const release = () => {
    if (released) return
    released = true
    stream.getTracks().forEach((t) => t.stop())
  }
  try {
    const picked = pickMimeType((t) => MR.isTypeSupported?.(t) ?? false)
    const recorder = picked ? new MR(stream, { mimeType: picked }) : new MR(stream)
    const mimeType = recorder.mimeType || picked || 'audio/mp4'
    const chunks: Blob[] = []
    recorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) chunks.push(e.data)
    }
    const interrupted = () => new RecorderError('Запись прервалась — попробуй ещё раз.')
    let failed = false
    let pendingReject: ((e: RecorderError) => void) | undefined
    let errorListener: ((e: RecorderError) => void) | undefined
    let stopPromise: Promise<Blob> | undefined
    recorder.onerror = () => {
      failed = true
      release()
      pendingReject?.(interrupted())
      errorListener?.(interrupted())
    }
    recorder.start(1000)
    return {
      mimeType,
      onError: (cb) => {
        errorListener = cb
      },
      stop: () => {
        stopPromise ??= new Promise<Blob>((resolve, reject) => {
          if (failed) return reject(interrupted())
          pendingReject = reject
          recorder.onstop = () => {
            release()
            resolve(new Blob(chunks, { type: mimeType }))
          }
          try {
            recorder.stop()
          } catch {
            release()
            reject(interrupted())
          }
        })
        return stopPromise
      },
    }
  } catch {
    release()
    throw new RecorderError('Не удалось начать запись — попробуй ещё раз.')
  }
}

/** Saves a recording and trims the same kind to the `keep` newest. */
export async function saveRecording(
  db: AppDb,
  r: { kind: RecordingRow['kind']; refId: string; blob: Blob; mimeType: string },
  keep: number,
): Promise<void> {
  await db.recordings.add({ ...r, createdAt: Date.now() })
  const rows = await db.recordings.where('kind').equals(r.kind).toArray()
  rows.sort((a, b) => b.createdAt - a.createdAt || (b.id ?? 0) - (a.id ?? 0))
  const stale = rows.slice(Math.max(keep, 0)).map((x) => x.id!)
  if (stale.length) await db.recordings.bulkDelete(stale)
}
