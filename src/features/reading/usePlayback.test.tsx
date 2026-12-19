import { act, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { usePlayback } from './usePlayback'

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

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('usePlayback', () => {
  it('the play tap reaches speechSynthesis.speak synchronously', () => {
    const spoken: FakeUtterance[] = []
    vi.stubGlobal('speechSynthesis', {
      speaking: false, pending: false, cancel: vi.fn(), getVoices: () => [],
      speak: (u: FakeUtterance) => spoken.push(u),
    })
    vi.stubGlobal('SpeechSynthesisUtterance', FakeUtterance)
    const { result } = renderHook(() => usePlayback([{ en: 'First sentence.', para: 0 }, { en: 'Second.', para: 0 }]))
    act(() => {
      result.current.toggle()
      expect(spoken.map((u) => u.text)).toEqual(['First sentence.'])
    })
    expect(result.current.playing).toBe(true)
  })
})
