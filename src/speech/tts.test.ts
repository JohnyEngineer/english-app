import { afterEach, describe, expect, it, vi } from 'vitest'
import { ACCENT_ORDER, assignVoices, cancelSpeech, currentVoices, listEnglishVoices, pickableVoices, pickVoice, speak } from './tts'

function v(name: string, lang: string, voiceURI = name, localService = true): SpeechSynthesisVoice {
  return { name, lang, voiceURI, localService, default: false } as SpeechSynthesisVoice
}
const US = v('Samantha', 'en-US', 'com.apple.voice.compact.en-US.Samantha')
const GB = v('Daniel', 'en-GB', 'com.apple.voice.compact.en-GB.Daniel')
const AU = v('Karen', 'en-AU', 'com.apple.voice.compact.en-AU.Karen')

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('ACCENT_ORDER', () => {
  it('has the six accents in order', () => {
    expect(ACCENT_ORDER).toEqual(['en-US', 'en-GB', 'en-AU', 'en-IE', 'en-ZA', 'en-IN'])
  })
})

describe('pickVoice', () => {
  it('prefers the verified voice over novelty voices of the same accent', () => {
    const bad = v('Плохие новости', 'en-US', 'com.apple.speech.synthesis.voice.BadNews')
    const bells = v('Bells', 'en-US', 'com.apple.speech.synthesis.voice.Bells')
    expect(pickVoice([bad, bells, US], 'en-US')).toBe(US)
  })
  it('matches verified voices by Russian name', () => {
    const bad = v('Bubbles', 'en-US', 'com.apple.speech.synthesis.voice.Bubbles')
    const dan = v('Дэниэл', 'en_GB', 'x-opaque-1')
    expect(pickVoice([bad, dan], 'en-GB')).toBe(dan)
    expect(pickVoice([v('Риши', 'en-IN', 'opaque')], 'en-IN')?.name).toBe('Риши')
  })
  it('accepts underscore langs', () => {
    expect(pickVoice([v('Moira', 'en_IE')], 'en-IE')?.name).toBe('Moira')
  })
  it('falls back to a non-novelty local voice, skipping novelty and eloquence', () => {
    const novelty = v('Zarvox', 'en-US', 'com.apple.speech.synthesis.voice.Zarvox')
    const eloq = v('Rocko', 'en-US', 'com.apple.eloquence.en-US.Rocko')
    const remote = v('Remote', 'en-US', 'remote', false)
    const other = v('Nicky', 'en-US', 'com.apple.voice.compact.en-US.Nicky')
    expect(pickVoice([novelty, eloq, remote, other], 'en-US')).toBe(other)
  })
  it('prefers a local voice over a non-local one among non-novelty', () => {
    const remote = v('Remote', 'en-US', 'remote', false)
    const local = v('Local', 'en-US', 'local', true)
    expect(pickVoice([remote, local], 'en-US')).toBe(local)
  })
  it('uses any voice of the accent as a last resort, undefined if none', () => {
    const novelty = v('Zarvox', 'en-US', 'com.apple.speech.synthesis.voice.Zarvox')
    expect(pickVoice([novelty], 'en-US')).toBe(novelty)
    expect(pickVoice([US], 'en-GB')).toBeUndefined()
  })
})

describe('assignVoices', () => {
  it('gives different accents in ACCENT_ORDER', () => {
    const m = assignVoices(['A', 'B'], [US, GB, AU])
    expect(m.get('A')).toBe(US)
    expect(m.get('B')).toBe(GB)
  })
  it('shares the only voice', () => {
    const m = assignVoices(['A', 'B'], [US])
    expect(m.get('A')).toBe(US)
    expect(m.get('B')).toBe(US)
  })
  it('cycles when speakers outnumber accents', () => {
    const m = assignVoices(['A', 'B', 'C'], [US, GB])
    expect(m.get('C')).toBe(US)
  })
  it('gives undefined with no voices', () => {
    expect(assignVoices(['A'], []).get('A')).toBeUndefined()
  })
})

describe('listEnglishVoices', () => {
  it('returns english voices immediately when available', async () => {
    vi.stubGlobal('speechSynthesis', { getVoices: () => [US, v('Anna', 'de-DE')] })
    expect(await listEnglishVoices()).toEqual([US])
  })
  it('waits for voiceschanged', async () => {
    let list: SpeechSynthesisVoice[] = []
    let cb: (() => void) | undefined
    vi.stubGlobal('speechSynthesis', {
      getVoices: () => list,
      addEventListener: (_: string, f: () => void) => (cb = f),
      removeEventListener: () => {},
    })
    const p = listEnglishVoices()
    list = [GB]
    cb!()
    expect(await p).toEqual([GB])
  })
  it('gives up after 3 s', async () => {
    vi.useFakeTimers()
    vi.stubGlobal('speechSynthesis', {
      getVoices: () => [],
      addEventListener: () => {},
      removeEventListener: () => {},
    })
    const p = listEnglishVoices()
    await vi.advanceTimersByTimeAsync(3000)
    expect(await p).toEqual([])
  })
  it('returns [] when speech synthesis is missing', async () => {
    expect(await listEnglishVoices()).toEqual([])
  })
})

class FakeUtterance {
  text: string
  voice: SpeechSynthesisVoice | null = null
  rate = 1
  lang = ''
  onend: (() => void) | null = null
  onerror: ((e: { error: string }) => void) | null = null
  constructor(text: string) {
    this.text = text
  }
}

describe('speak / cancelSpeech', () => {
  it('resolves true on end and applies voice and rate', async () => {
    const spoken: FakeUtterance[] = []
    const synth = { speaking: false, pending: false, cancel: vi.fn(), speak: (u: FakeUtterance) => spoken.push(u) }
    vi.stubGlobal('speechSynthesis', synth)
    vi.stubGlobal('SpeechSynthesisUtterance', FakeUtterance)
    const p = speak('hello', { voice: GB, rate: 0.8 })
    expect(spoken[0].voice).toBe(GB)
    expect(spoken[0].rate).toBe(0.8)
    expect(synth.cancel).not.toHaveBeenCalled()
    spoken[0].onend!()
    await expect(p).resolves.toBe(true)
  })
  it('cancels a current utterance only if speaking or pending', async () => {
    const synth = { speaking: true, pending: false, cancel: vi.fn(), speak: (u: FakeUtterance) => u.onend?.() }
    vi.stubGlobal('speechSynthesis', synth)
    vi.stubGlobal('SpeechSynthesisUtterance', FakeUtterance)
    await speak('x', { rate: 1 })
    expect(synth.cancel).toHaveBeenCalledTimes(1)
  })
  it('resolves false (does not throw) on a real synthesis error', async () => {
    const synth = {
      speaking: false, pending: false, cancel: vi.fn(),
      speak: (u: FakeUtterance) => u.onerror?.({ error: 'synthesis-failed' }),
    }
    vi.stubGlobal('speechSynthesis', synth)
    vi.stubGlobal('SpeechSynthesisUtterance', FakeUtterance)
    await expect(speak('x', { rate: 1 })).resolves.toBe(false)
  })
  it.each(['interrupted', 'canceled'])('resolves true when our own cancel ends it (%s)', async (error) => {
    const synth = { speaking: false, pending: false, cancel: vi.fn(), speak: (u: FakeUtterance) => u.onerror?.({ error }) }
    vi.stubGlobal('speechSynthesis', synth)
    vi.stubGlobal('SpeechSynthesisUtterance', FakeUtterance)
    await expect(speak('x', { rate: 1 })).resolves.toBe(true)
  })
  it('resolves false when speech is unsupported', async () => {
    await expect(speak('x', { rate: 1 })).resolves.toBe(false)
  })
  it('cancelSpeech is safe without support and cancels only while speaking or pending (spike)', () => {
    expect(() => cancelSpeech()).not.toThrow()
    const synth = { speaking: false, pending: false, cancel: vi.fn() }
    vi.stubGlobal('speechSynthesis', synth)
    cancelSpeech()
    expect(synth.cancel).not.toHaveBeenCalled()
    synth.pending = true
    cancelSpeech()
    expect(synth.cancel).toHaveBeenCalledTimes(1)
  })
  it('resolves false after a safety timeout when neither end nor error fires', async () => {
    vi.useFakeTimers()
    const synth = { speaking: false, pending: false, cancel: vi.fn(), speak: vi.fn() }
    vi.stubGlobal('speechSynthesis', synth)
    vi.stubGlobal('SpeechSynthesisUtterance', FakeUtterance)
    let result: boolean | undefined
    void speak('hi', { rate: 1 }).then((r) => (result = r))
    await vi.advanceTimersByTimeAsync(3999)
    expect(result).toBeUndefined()
    await vi.advanceTimersByTimeAsync(1)
    expect(result).toBe(false)
  })
  it('the safety timeout grows with the text and a slower rate (1 s per 8 chars / rate)', async () => {
    vi.useFakeTimers()
    const synth = { speaking: false, pending: false, cancel: vi.fn(), speak: vi.fn() }
    vi.stubGlobal('speechSynthesis', synth)
    vi.stubGlobal('SpeechSynthesisUtterance', FakeUtterance)
    let result: boolean | undefined
    void speak('x'.repeat(80), { rate: 0.5 }).then((r) => (result = r))
    await vi.advanceTimersByTimeAsync(19_999)
    expect(result).toBeUndefined()
    await vi.advanceTimersByTimeAsync(1)
    expect(result).toBe(false)
  })
  it('after cancelling a playing utterance waits 150 ms before speaking (spike)', async () => {
    vi.useFakeTimers()
    const spoken: FakeUtterance[] = []
    const synth = { speaking: true, pending: false, cancel: vi.fn(), speak: (u: FakeUtterance) => spoken.push(u) }
    vi.stubGlobal('speechSynthesis', synth)
    vi.stubGlobal('SpeechSynthesisUtterance', FakeUtterance)
    const p = speak('next', { rate: 1 })
    expect(synth.cancel).toHaveBeenCalledTimes(1)
    expect(spoken).toHaveLength(0)
    await vi.advanceTimersByTimeAsync(149)
    expect(spoken).toHaveLength(0)
    await vi.advanceTimersByTimeAsync(1)
    expect(spoken.map((u) => u.text)).toEqual(['next'])
    spoken[0].onend!()
    await expect(p).resolves.toBe(true)
  })
  it('speaking right after cancelSpeech also waits out the 150 ms', async () => {
    vi.useFakeTimers()
    const spoken: FakeUtterance[] = []
    const synth = { speaking: true, pending: false, cancel: vi.fn(() => (synth.speaking = false)), speak: (u: FakeUtterance) => spoken.push(u) }
    vi.stubGlobal('speechSynthesis', synth)
    vi.stubGlobal('SpeechSynthesisUtterance', FakeUtterance)
    cancelSpeech()
    await vi.advanceTimersByTimeAsync(50)
    void speak('again', { rate: 1 })
    expect(spoken).toHaveLength(0)
    await vi.advanceTimersByTimeAsync(100)
    expect(spoken.map((u) => u.text)).toEqual(['again'])
  })
  it('a newer phrase during the wait replaces the waiting one', async () => {
    vi.useFakeTimers()
    const spoken: FakeUtterance[] = []
    const synth = { speaking: true, pending: false, cancel: vi.fn(() => (synth.speaking = false)), speak: (u: FakeUtterance) => spoken.push(u) }
    vi.stubGlobal('speechSynthesis', synth)
    vi.stubGlobal('SpeechSynthesisUtterance', FakeUtterance)
    const first = speak('one', { rate: 1 })
    const second = speak('two', { rate: 1 })
    await expect(first).resolves.toBe(true)
    await vi.advanceTimersByTimeAsync(150)
    expect(spoken.map((u) => u.text)).toEqual(['two'])
    spoken[0].onend!()
    await expect(second).resolves.toBe(true)
  })
})

describe('currentVoices', () => {
  it('reads English voices synchronously and keeps the last non-empty list', () => {
    const synth = { getVoices: vi.fn(() => [US, v('Milena', 'ru-RU')]) }
    vi.stubGlobal('speechSynthesis', synth)
    expect(currentVoices()).toEqual([US])
    synth.getVoices.mockReturnValue([])
    expect(currentVoices()).toEqual([US])
  })
})

describe('pickableVoices', () => {
  it('drops novelty and eloquence voices but keeps the one already chosen', () => {
    const sam = v('Samantha', 'en-US', 'com.apple.voice.compact.en-US.Samantha')
    const zar = v('Zarvox', 'en-US', 'com.apple.speech.synthesis.voice.Zarvox')
    const eloq = v('Eddy', 'en-GB', 'com.apple.eloquence.en-GB.Eddy')
    expect(pickableVoices([sam, zar, eloq])).toEqual([sam])
    expect(pickableVoices([sam, zar, eloq], zar.voiceURI)).toEqual([sam, zar])
  })
  it('recognizes localized names and eloquence voices without an Apple voiceURI (desktop Safari/Chrome)', () => {
    const dan = v('Дэниэл', 'en-GB', 'Дэниэл')
    const odd = ['Бах', 'Виолончель', 'Воббл', 'Колокольчик', 'Прыг-скок', 'Триноид', 'Шутник', 'Eddy (английский (Великобритания))', 'Grandma (English (United States))']
      .map((n) => v(n, 'en-US', n))
    expect(pickableVoices([dan, ...odd])).toEqual([dan])
  })
})
