import { beforeEach, describe, expect, it, vi } from 'vitest'

const spoken = vi.hoisted(() => ({ calls: [] as { text: string; voice?: unknown; rate: number }[] }))
vi.mock('../../speech/tts', () => ({
  speak: async (text: string, o: { voice?: unknown; rate: number }) => {
    spoken.calls.push({ text, voice: o.voice, rate: o.rate })
  },
}))

import { createPlayer } from './player'

const voice = (name: string) => ({ name }) as unknown as SpeechSynthesisVoice
const sentences = [
  { en: 'Hello, Tom.', speaker: 'Anna', para: 0 },
  { en: 'Hi, Anna.', speaker: 'Tom', para: 0 },
  { en: 'They talked.', para: 1 },
]

describe('createPlayer', () => {
  beforeEach(() => {
    spoken.calls = []
  })

  it('reports sentences 0, 1, 2 and speaks each with the voice of its speaker', async () => {
    const voices = new Map([['Anna', voice('A')], ['Tom', voice('T')], ['', voice('D')]])
    const p = createPlayer(sentences, voices, 0.75)
    const seen: number[] = []
    p.onSentence((i) => seen.push(i))
    await p.play()
    expect(seen).toEqual([0, 1, 2])
    expect(spoken.calls.map((c) => c.text)).toEqual(['Hello, Tom.', 'Hi, Anna.', 'They talked.'])
    expect(spoken.calls.map((c) => (c.voice as { name: string }).name)).toEqual(['A', 'T', 'D'])
    expect(spoken.calls.every((c) => c.rate === 0.75)).toBe(true)
  })

  it('starts from the given sentence', async () => {
    const p = createPlayer(sentences, new Map(), 1)
    const seen: number[] = []
    p.onSentence((i) => seen.push(i))
    await p.play(1)
    expect(seen).toEqual([1, 2])
  })

  it('stop() ends playback before the next sentence', async () => {
    const p = createPlayer(sentences, new Map(), 1)
    const seen: number[] = []
    p.onSentence((i) => {
      seen.push(i)
      if (i === 1) p.stop()
    })
    await p.play()
    expect(seen).toEqual([0, 1])
    expect(spoken.calls).toHaveLength(1) // sentence 1 was reported but never spoken
  })
})
