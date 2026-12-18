import 'fake-indexeddb/auto'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AppDb } from '../db/db'

afterEach(() => vi.unstubAllGlobals())

const stops: Array<() => void> = []
const stopTrack = vi.fn()
let startArg: unknown

class FakeMediaRecorder {
  static isTypeSupported = (t: string) => t === 'audio/webm'
  mimeType: string
  ondataavailable: ((e: { data: Blob }) => void) | null = null
  onstop: (() => void) | null = null
  constructor(_s: unknown, o?: { mimeType?: string }) {
    this.mimeType = o?.mimeType ?? ''
  }
  start(ms?: number) {
    startArg = ms
  }
  stop() {
    this.ondataavailable?.({ data: new Blob(['abc'], { type: this.mimeType }) })
    this.onstop?.()
  }
}

function installMedia() {
  vi.stubGlobal('MediaRecorder', FakeMediaRecorder)
  Object.defineProperty(navigator, 'mediaDevices', {
    configurable: true,
    value: { getUserMedia: vi.fn(async () => ({ getTracks: () => [{ stop: stopTrack }] })) },
  })
  stops.length = 0
}

describe('pickMimeType', () => {
  it('prefers mp4, then webm, else undefined', async () => {
    const { pickMimeType } = await import('./recorder')
    expect(pickMimeType((t) => t === 'audio/webm')).toBe('audio/webm')
    expect(pickMimeType(() => true)).toBe('audio/mp4')
    expect(pickMimeType(() => false)).toBeUndefined()
  })
})

describe('startRecording', () => {
  it('records with start(1000), releases tracks on stop and returns a blob', async () => {
    vi.resetModules()
    installMedia()
    stopTrack.mockClear()
    const { startRecording } = await import('./recorder')
    const rec = await startRecording()
    expect(startArg).toBe(1000)
    expect(rec.mimeType).toBe('audio/webm')
    const blob = await rec.stop()
    expect(blob.size).toBe(3)
    expect(stopTrack).toHaveBeenCalledTimes(1)
  })

  it('refuses while an ASR session is active', async () => {
    vi.resetModules()
    installMedia()
    const gum = navigator.mediaDevices.getUserMedia as ReturnType<typeof vi.fn>
    vi.stubGlobal('webkitSpeechRecognition', class {
      start() {}
    })
    const asr = await import('./asr')
    void asr.recognizeOnce().catch(() => {})
    const { startRecording } = await import('./recorder')
    await expect(startRecording()).rejects.toMatchObject({
      userMessage: expect.stringMatching(/[а-яё]/i),
    })
    expect(gum).not.toHaveBeenCalled()
  })

  it('gives a Russian message when the microphone is denied', async () => {
    vi.resetModules()
    installMedia()
    ;(navigator.mediaDevices.getUserMedia as ReturnType<typeof vi.fn>).mockRejectedValueOnce(
      Object.assign(new Error('x'), { name: 'NotAllowedError' }),
    )
    const { startRecording } = await import('./recorder')
    await expect(startRecording()).rejects.toMatchObject({
      userMessage: 'Разреши доступ к микрофону в настройках Safari',
    })
  })
})

describe('saveRecording', () => {
  it('keeps only the newest `keep` recordings of the kind', async () => {
    const { saveRecording } = await import('./recorder')
    const db = new AppDb('rec-test')
    for (let i = 1; i <= 3; i++) {
      await db.recordings.add({
        kind: 'retell',
        refId: `r${i}`,
        blob: new Blob(['x']),
        mimeType: 'audio/mp4',
        createdAt: i,
      })
    }
    await db.recordings.add({ kind: 'phrase', refId: 'p', blob: new Blob(['x']), mimeType: 'audio/mp4', createdAt: 0 })
    await saveRecording(db, { kind: 'retell', refId: 'r4', blob: new Blob(['y']), mimeType: 'audio/mp4' }, 2)
    const retells = await db.recordings.where('kind').equals('retell').toArray()
    expect(retells.map((r) => r.refId).sort()).toEqual(['r3', 'r4'])
    expect(await db.recordings.where('kind').equals('phrase').count()).toBe(1)
    db.close()
  })
})
