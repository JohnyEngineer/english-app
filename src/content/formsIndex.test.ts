import { describe, expect, it } from 'vitest'
import { buildFormsIndex, tokenize, unknownRatio } from './formsIndex'
import type { ReadingText, Word } from './schema'

function word(id: string, en: string, level: Word['level'], forms: string[] = []): Word {
  return {
    id, en, pos: 'noun', ipa: '', ru: [{ tr: 'x' }], collocations: [],
    examples: [{ en: 'x', ru: 'x' }], family: [], forms, register: 'neutral',
    level, topics: [], status: 'reviewed',
  }
}

function text(sentences: string[], level: ReadingText['level'], allowList: string[] = []): ReadingText {
  return {
    id: 't', title: 't', level, topics: [], genre: 'story',
    sentences: sentences.map((en) => ({ en, para: 0 })),
    glossary: [], allowList,
    analysis: { expressions: [], grammar: [] } as unknown as ReadingText['analysis'],
    questions: [], retell: { keywords: [], model: '' }, status: 'reviewed',
  }
}

describe('tokenize', () => {
  it('lowercases, keeps inner apostrophes, normalizes ’', () => {
    expect(tokenize("I’m tired, aren't you?")).toEqual(["i'm", 'tired', "aren't", 'you'])
  })
})

describe('buildFormsIndex', () => {
  it('maps en and forms to the word id', () => {
    const idx = buildFormsIndex([word('w-go', 'go', 'A1', ['goes', 'went', 'going'])])
    expect(idx.get('go')).toBe('w-go')
    expect(idx.get('went')).toBe('w-go')
    expect(idx.get('gone')).toBeUndefined()
  })
})

describe('unknownRatio', () => {
  const base = 'a b c d e f g h i j k l m n o p q r s'.split(' ')
  const words = [...base.map((w) => word(`w-${w}`, w, 'A1')), word('w-ephemeral', 'ephemeral', 'C1')]

  it('counts one C1 token among 20 in a B1 text', () => {
    const t = text([`${base.join(' ')} ephemeral`], 'B1')
    const r = unknownRatio(t, words)
    expect(r.ratio).toBeCloseTo(0.05)
    expect(r.unknown).toEqual(['ephemeral'])
  })

  it('ignores allowList names and numbers', () => {
    const t = text([`${base.join(' ')} Zorro 2024`], 'B1', ['Zorro'])
    expect(unknownRatio(t, words)).toEqual({ ratio: 0, unknown: [] })
  })

  it('accepts the word at the text level', () => {
    const t = text([`${base.join(' ')} ephemeral`], 'C1')
    expect(unknownRatio(t, words).ratio).toBe(0)
  })
})
