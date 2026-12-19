import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../../db/db'
import { saveSettings } from '../../db/kv'
import { useSpeaker } from './exerciseHooks'

const GB = { name: 'Daniel', lang: 'en-GB', voiceURI: 'gb-daniel', localService: true, default: false } as SpeechSynthesisVoice
const US = { name: 'Samantha', lang: 'en-US', voiceURI: 'us-samantha', localService: true, default: false } as SpeechSynthesisVoice

class FakeUtterance {
  voice: SpeechSynthesisVoice | null = null
  rate = 1
  lang = ''
  onend: (() => void) | null = null
  onerror: ((e: { error: string }) => void) | null = null
  text: string
  constructor(text: string) {
    this.text = text
  }
}

beforeEach(async () => {
  await db.kv.clear()
})
afterEach(() => {
  vi.unstubAllGlobals()
})

describe('useSpeaker', () => {
  it('calls speechSynthesis.speak synchronously in the tap, with the saved voice and rate', async () => {
    const spoken: FakeUtterance[] = []
    vi.stubGlobal('speechSynthesis', {
      speaking: false, pending: false, cancel: vi.fn(),
      getVoices: () => [US, GB],
      speak: (u: FakeUtterance) => spoken.push(u),
    })
    vi.stubGlobal('SpeechSynthesisUtterance', FakeUtterance)
    await saveSettings(db, { voiceURI: 'gb-daniel', ttsRate: 0.75 })
    const { result } = renderHook(() => useSpeaker())
    act(() => {
      void result.current('Hello')
      // без единого await: на iPhone озвучка разрешена только синхронно в обработчике нажатия
      expect(spoken.map((u) => u.text)).toEqual(['Hello'])
    })
    expect(spoken[0].voice).toBe(GB)
    expect(spoken[0].rate).toBe(0.75)
  })
})
