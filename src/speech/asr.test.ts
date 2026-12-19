import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest'

type Script = { error?: string; alts?: string[]; endOnly?: boolean }

let scripts: Script[] = []
let starts: number[] = []
let instances: FakeRecognition[] = []

class FakeRecognition {
  lang = ''
  interimResults = true
  continuous = true
  maxAlternatives = 1
  onresult: ((e: unknown) => void) | null = null
  onerror: ((e: { error: string }) => void) | null = null
  onend: (() => void) | null = null
  constructor() {
    instances.push(this)
  }
  start() {
    starts.push(Date.now())
    const s = scripts.shift() ?? { error: 'other' }
    setTimeout(() => {
      if (s.error) this.onerror?.({ error: s.error })
      else if (s.alts) {
        const res = Object.assign(
          s.alts.map((t) => ({ transcript: t, confidence: 0.9 })),
          { isFinal: true },
        )
        this.onresult?.({ results: [res], resultIndex: 0 })
      }
      this.onend?.()
    }, 10)
  }
  abort() {}
  stop() {}
}

async function load() {
  vi.resetModules()
  return import('./asr')
}

beforeEach(() => {
  vi.useFakeTimers()
  scripts = []
  starts = []
  instances = []
  vi.stubGlobal('webkitSpeechRecognition', FakeRecognition)
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('isAsrSupported', () => {
  it('is false in jsdom', async () => {
    vi.unstubAllGlobals()
    const { isAsrSupported } = await load()
    expect(isAsrSupported()).toBe(false)
  })
  it('is true with webkitSpeechRecognition', async () => {
    const { isAsrSupported } = await load()
    expect(isAsrSupported()).toBe(true)
  })
})

describe('recognizeOnce', () => {
  it('configures the recognizer and returns the alternatives in order', async () => {
    const { recognizeOnce } = await load()
    scripts.push({ alts: ['He go', 'He goes'] })
    const p = recognizeOnce()
    await vi.advanceTimersByTimeAsync(20)
    await expect(p).resolves.toEqual(['He go', 'He goes'])
    const r = instances[0]
    expect(r.lang).toBe('en-US')
    expect(r.interimResults).toBe(false)
    expect(r.continuous).toBe(false)
    expect(r.maxAlternatives).toBe(3)
  })

  it('honours lang and maxAlternatives', async () => {
    const { recognizeOnce } = await load()
    scripts.push({ alts: ['a'] })
    const p = recognizeOnce({ lang: 'en-GB', maxAlternatives: 5 })
    await vi.advanceTimersByTimeAsync(20)
    await p
    expect(instances[0].lang).toBe('en-GB')
    expect(instances[0].maxAlternatives).toBe(5)
  })

  it('retries once after aborted', async () => {
    const { recognizeOnce } = await load()
    scripts.push({ error: 'aborted' }, { alts: ['ok'] })
    const p = recognizeOnce()
    await vi.advanceTimersByTimeAsync(2000)
    await expect(p).resolves.toEqual(['ok'])
    expect(starts).toHaveLength(2)
    expect(starts[1] - starts[0]).toBeGreaterThanOrEqual(1000)
  })

  it('fails with code aborted after two aborted in a row', async () => {
    const { recognizeOnce, AsrError } = await load()
    scripts.push({ error: 'aborted' }, { error: 'aborted' })
    const p = recognizeOnce()
    const assertion = expect(p).rejects.toMatchObject({ code: 'aborted' })
    await vi.advanceTimersByTimeAsync(3000)
    await assertion
    await p.catch((e) => {
      expect(e).toBeInstanceOf(AsrError)
      expect(e.userMessage).toBe('Не получилось распознать — попробуй ещё раз.')
    })
    expect(starts).toHaveLength(2)
  })

  it('waits at least 1000 ms after the previous recognition ended', async () => {
    const { recognizeOnce } = await load()
    scripts.push({ alts: ['one'] }, { alts: ['two'] })
    const p1 = recognizeOnce()
    await vi.advanceTimersByTimeAsync(20)
    await p1
    const p2 = recognizeOnce()
    await vi.advanceTimersByTimeAsync(500)
    expect(starts).toHaveLength(1)
    await vi.advanceTimersByTimeAsync(600)
    expect(starts).toHaveLength(2)
    await vi.advanceTimersByTimeAsync(20)
    await expect(p2).resolves.toEqual(['two'])
  })

  it.each([
    ['not-allowed', 'not-allowed', 'Разреши доступ к микрофону в настройках Safari.'],
    ['service-not-allowed', 'not-allowed', 'Разреши доступ к микрофону в настройках Safari.'],
    ['no-speech', 'no-speech', 'Ничего не слышно — попробуй ещё раз.'],
    ['network', 'network', 'Для распознавания речи нужен интернет. Проверь подключение.'],
    ['language-not-supported', 'other', 'Не получилось распознать — попробуй ещё раз.'],
    ['audio-capture', 'other', 'Не получилось распознать — попробуй ещё раз.'],
  ])('maps %s to code %s', async (err, code, msg) => {
    const { recognizeOnce } = await load()
    scripts.push({ error: err })
    const p = recognizeOnce()
    const assertion = expect(p).rejects.toMatchObject({ code, userMessage: msg })
    await vi.advanceTimersByTimeAsync(50)
    await assertion
    expect(starts).toHaveLength(1)
  })

  it('treats an end without result as no-speech', async () => {
    const { recognizeOnce } = await load()
    scripts.push({ endOnly: true })
    const p = recognizeOnce()
    const assertion = expect(p).rejects.toMatchObject({ code: 'no-speech' })
    await vi.advanceTimersByTimeAsync(50)
    await assertion
  })

  it('rejects with unsupported when there is no recognizer', async () => {
    vi.unstubAllGlobals()
    const { recognizeOnce } = await load()
    await expect(recognizeOnce()).rejects.toMatchObject({
      code: 'unsupported',
      userMessage: 'Распознавание речи не поддерживается на этом устройстве.',
    })
  })

  it('times out after 15 s without events, aborts, and clears the active flag', async () => {
    const { recognizeOnce, isAsrActive } = await load()
    const abort = vi.spyOn(FakeRecognition.prototype, 'abort')
    const origStart = FakeRecognition.prototype.start
    FakeRecognition.prototype.start = function () {
      starts.push(Date.now())
    }
    onTestFinished(() => {
      FakeRecognition.prototype.start = origStart
      abort.mockRestore()
    })
    const p = recognizeOnce()
    const assertion = expect(p).rejects.toMatchObject({ code: 'other' })
    await vi.advanceTimersByTimeAsync(15000)
    await assertion
    expect(abort).toHaveBeenCalled()
    expect(starts).toHaveLength(1)
    expect(isAsrActive()).toBe(false)
  })

  it('clears the active flag after an error and after a failed retry', async () => {
    const { recognizeOnce, isAsrActive } = await load()
    scripts.push({ error: 'network' })
    const p1 = recognizeOnce()
    const a1 = expect(p1).rejects.toBeDefined()
    await vi.advanceTimersByTimeAsync(50)
    await a1
    expect(isAsrActive()).toBe(false)
    scripts.push({ error: 'aborted' }, { error: 'aborted' })
    const p2 = recognizeOnce()
    const a2 = expect(p2).rejects.toBeDefined()
    await vi.advanceTimersByTimeAsync(4000)
    await a2
    expect(isAsrActive()).toBe(false)
  })

  it('marks the session active while running', async () => {
    const { recognizeOnce, isAsrActive } = await load()
    scripts.push({ alts: ['x'] })
    expect(isAsrActive()).toBe(false)
    const p = recognizeOnce()
    expect(isAsrActive()).toBe(true)
    await vi.advanceTimersByTimeAsync(20)
    await p
    expect(isAsrActive()).toBe(false)
  })
})

describe('waitForMicGap', () => {
  it('resolves at once before any recognition, and 1 s after the last one ended', async () => {
    const { recognizeOnce, waitForMicGap } = await load()
    let first = false
    void waitForMicGap().then(() => (first = true))
    await vi.advanceTimersByTimeAsync(0)
    expect(first).toBe(true)

    scripts = [{ alts: ['hello'] }]
    const p = recognizeOnce()
    await vi.advanceTimersByTimeAsync(10)
    await p
    let gap = false
    void waitForMicGap().then(() => (gap = true))
    await vi.advanceTimersByTimeAsync(999)
    expect(gap).toBe(false)
    await vi.advanceTimersByTimeAsync(1)
    expect(gap).toBe(true)
  })
})
