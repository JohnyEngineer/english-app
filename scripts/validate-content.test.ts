import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { validateContent } from './validate-content'

const dirs: string[] = []
afterEach(() => {
  while (dirs.length) rmSync(dirs.pop()!, { recursive: true, force: true })
})

function write(root: string, rel: string, data: unknown) {
  mkdirSync(dirname(join(root, rel)), { recursive: true })
  writeFileSync(join(root, rel), JSON.stringify(data))
}

const word = (id: string, en: string, level = 'A1') => ({
  id, en, pos: 'noun', ipa: '', ru: [{ tr: 'x' }], collocations: [],
  examples: [{ en: 'x', ru: 'x' }], family: [], forms: [], register: 'neutral',
  level, topics: [], status: 'reviewed',
})
const phrase = { id: 'p1', en: 'a b', ru: 'x', kind: 'formula', example: { en: 'x', ru: 'x' }, level: 'A1', topics: [], status: 'reviewed' }
const ex = (o: object) => ({ id: 'e1', level: 'A1', skill: 'grammar', ruleKey: 'r', prompt: 'p', status: 'reviewed', ...o })

interface Opts {
  sentences?: string[]
  wordIds?: string[]
  exercises?: unknown[]
  extraTextFile?: boolean
}

/** Корректная фикстура: тема, 3 слова, фраза, грамматика, текст, юнит. */
function fixture(o: Opts = {}): string {
  const root = mkdtempSync(join(tmpdir(), 'content-'))
  dirs.push(root)
  write(root, 'index.json', {
    version: 1,
    topics: [{ id: 'daily', titleRu: 'Быт', group: 'daily', minLevel: 'A1', goals: ['speak'] }],
    grammar: [{ id: 'g1', title: 'G', level: 'A1', order: 1 }],
    texts: [{ id: 't1', title: 'T', level: 'A1', topics: ['daily'], genre: 'story' }],
    units: [{ id: 'daily-A1', topicId: 'daily', level: 'A1' }],
  })
  write(root, 'words/A1.json', ['i', 'am', 'happy'].map((w) => word(`w-${w}`, w)))
  write(root, 'phrases/A1.json', [phrase])
  write(root, 'grammar/g1.json', {
    id: 'g1', title: 'G', level: 'A1', order: 1, explanation: 'e', examples: [], pitfalls: [],
    related: [], russianSpeakerPitfall: false, status: 'reviewed',
    exercises: o.exercises ?? [ex({ type: 'gapFill', sentence: 'I ___ happy', accepted: ['am'] })],
  })
  write(root, 'texts/t1.json', {
    id: 't1', title: 'T', level: 'A1', topics: ['daily'], genre: 'story',
    sentences: (o.sentences ?? ['I am happy']).map((en) => ({ en, para: 0 })),
    glossary: [{ surface: 'happy', wordId: 'w-happy' }], allowList: [],
    analysis: {
      expressions: Array.from({ length: 5 }, () => ({ en: 'a', ru: 'б', note: 'n' })),
      grammar: [{ topicId: 'g1', explanation: 'e', examples: [] }],
    },
    questions: [], retell: { keywords: [], model: 'm' }, status: 'reviewed',
  })
  write(root, 'units/daily-A1.json', {
    id: 'daily-A1', topicId: 'daily', level: 'A1',
    wordIds: o.wordIds ?? ['w-i'], phraseIds: ['p1'], conversationPhraseIds: ['p1'], textIds: ['t1'],
    writing: [], speaking: { phrases: [], fourThreeTwo: { question: 'q', model: 'm', usefulPhrases: [] } },
    discussion: [], status: 'reviewed',
  })
  if (o.extraTextFile) write(root, 'texts/orphan.json', { id: 'orphan' })
  return root
}

describe('validateContent', () => {
  it('accepts a correct fixture', () => {
    const r = validateContent(fixture())
    expect(r.errors).toEqual([])
    expect(r.warnings).toEqual([])
  })

  it('reports a broken reference with the offending id', () => {
    const r = validateContent(fixture({ wordIds: ['nope'] }))
    expect(r.errors.some((e) => e.includes('nope'))).toBe(true)
  })

  it('errors when 10% of text tokens are unknown', () => {
    const r = validateContent(fixture({ sentences: ['i am happy i am happy i am happy i zzz'] }))
    expect(r.errors.some((e) => e.includes('texts/t1.json') && e.includes('zzz'))).toBe(true)
  })

  it('warns (no error) between 2% and 5% unknown', () => {
    const s = `${Array(32).fill('i am happy').join(' ')} zzz` // 97 tokens, 1 unknown ≈ 1.03%
    const mid = `${Array(10).fill('i am happy').join(' ')} zzz` // 31 tokens, 1 unknown ≈ 3.2%
    expect(validateContent(fixture({ sentences: [s] })).warnings).toEqual([])
    const r = validateContent(fixture({ sentences: [mid] }))
    expect(r.errors).toEqual([])
    expect(r.warnings).toHaveLength(1)
  })

  it('flags files missing from index.json', () => {
    const r = validateContent(fixture({ extraTextFile: true }))
    expect(r.errors.some((e) => e.includes('orphan'))).toBe(true)
  })

  it('flags schema violations with the file path', () => {
    const root = fixture()
    write(root, 'words/A2.json', [{ id: 'bad' }])
    expect(validateContent(root).errors.some((e) => e.startsWith('words/A2.json'))).toBe(true)
  })

  it.each([
    ['gapFill without ___', [ex({ type: 'gapFill', sentence: 'no gap', accepted: ['a'] })]],
    ['gapFill hint repeated in sentence', [ex({ type: 'gapFill', sentence: 'I ___ there. (go)', accepted: ['went'], hint: 'go' })]],
    ['choice answerIndex out of range', [ex({ type: 'choice', question: 'q', options: ['a', 'b'], answerIndex: 2 })]],
    ['paragraphOrder not a permutation', [ex({ type: 'paragraphOrder', sentences: ['a', 'b', 'c'], correctOrder: [0, 1, 1] })]],
    ['findError token out of range', [ex({ type: 'findError', sentence: 'He go home', errorTokenIndex: 3, accepted: ['goes'] })]],
  ])('exercise check: %s', (_name, exercises) => {
    const r = validateContent(fixture({ exercises }))
    expect(r.errors.some((e) => e.includes('grammar/g1.json') && e.includes('e1'))).toBe(true)
  })

  it('accepts valid paragraphOrder and findError', () => {
    const r = validateContent(fixture({
      exercises: [
        ex({ id: 'e1', type: 'paragraphOrder', sentences: ['a', 'b', 'c'], correctOrder: [2, 0, 1] }),
        ex({ id: 'e2', type: 'findError', sentence: 'He go home', errorTokenIndex: 1, accepted: ['goes'] }),
      ],
    }))
    expect(r.errors).toEqual([])
  })

  it('rejects duplicate exercise ids', () => {
    const e = ex({ type: 'gapFill', sentence: 'I ___', accepted: ['am'] })
    expect(validateContent(fixture({ exercises: [e, e] })).errors.some((m) => m.includes('e1'))).toBe(true)
  })

  it('missing directory → warning only; empty directory → one clear error', () => {
    const missing = join(tmpdir(), 'content-does-not-exist-xyz')
    expect(validateContent(missing)).toEqual({ errors: [], warnings: [expect.stringContaining(missing)] })
    const empty = mkdtempSync(join(tmpdir(), 'content-'))
    dirs.push(empty)
    const r = validateContent(empty)
    expect(r.errors).toEqual(['index.json: файл не найден'])
  })
})
