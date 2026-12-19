import 'fake-indexeddb/auto'
import { afterEach, describe, expect, it, onTestFinished, vi } from 'vitest'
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
  state = 'inactive'
  static failStart = false
  static last: FakeMediaRecorder | undefined
  onerror: (() => void) | null = null
  start(ms?: number) {
    if (FakeMediaRecorder.failStart) throw new Error('start failed')
    startArg = ms
    this.state = 'recording'
    FakeMediaRecorder.last = this
  }
  stop() {
    if (this.state === 'inactive') throw new DOMException('inactive', 'InvalidStateError')
    this.state = 'inactive'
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
  it('waits for the 1 s gap after the last recognition before taking the microphone (spike)', async () => {
    vi.resetModules()
    installMedia()
    let release = () => {}
    vi.doMock('./asr', () => ({
      isAsrActive: () => false,
      waitForMicGap: () => new Promise<void>((r) => (release = r)),
    }))
    onTestFinished(() => {
      vi.doUnmock('./asr')
    })
    const { startRecording } = await import('./recorder')
    const started = startRecording()
    await new Promise((r) => setTimeout(r, 0))
    expect(navigator.mediaDevices.getUserMedia).not.toHaveBeenCalled()
    release()
    const rec = await started
    expect(navigator.mediaDevices.getUserMedia).toHaveBeenCalledTimes(1)
    await rec.stop()
  })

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
      userMessage: 'Разреши доступ к микрофону в настройках Safari.',
    })
  })
})

describe('startRecording failure handling', () => {
  async function setup() {
    vi.resetModules()
    installMedia()
    FakeMediaRecorder.failStart = false
    stopTrack.mockClear()
    return (await import('./recorder')).startRecording
  }

  it('stop() twice returns the same blob and stops tracks once', async () => {
    const start = await setup()
    const rec = await start()
    const a = rec.stop()
    const b = rec.stop()
    expect(a).toBe(b)
    expect((await a).size).toBe(3)
    await rec.stop()
    expect(stopTrack).toHaveBeenCalledTimes(1)
  })

  it('rejects with RecorderError and releases tracks when the recorder is already inactive', async () => {
    const start = await setup()
    const rec = await start()
    FakeMediaRecorder.last!.state = 'inactive'
    await expect(rec.stop()).rejects.toMatchObject({
      name: 'RecorderError',
      userMessage: 'Запись прервалась — попробуй ещё раз.',
    })
    expect(stopTrack).toHaveBeenCalledTimes(1)
  })

  it('releases tracks on recorder error and fails a later stop()', async () => {
    const start = await setup()
    const rec = await start()
    FakeMediaRecorder.last!.onerror!()
    expect(stopTrack).toHaveBeenCalledTimes(1)
    await expect(rec.stop()).rejects.toMatchObject({ name: 'RecorderError' })
    expect(stopTrack).toHaveBeenCalledTimes(1)
  })

  it('rejects a pending stop() when the recorder errors', async () => {
    const start = await setup()
    const rec = await start()
    FakeMediaRecorder.last!.stop = () => {}
    const p = rec.stop()
    FakeMediaRecorder.last!.onerror!()
    await expect(p).rejects.toMatchObject({ name: 'RecorderError' })
    expect(stopTrack).toHaveBeenCalledTimes(1)
  })

  it('releases tracks when MediaRecorder.start throws', async () => {
    const start = await setup()
    FakeMediaRecorder.failStart = true
    await expect(start()).rejects.toMatchObject({ name: 'RecorderError' })
    expect(stopTrack).toHaveBeenCalledTimes(1)
    FakeMediaRecorder.failStart = false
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
