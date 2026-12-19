import { buildFormsIndex, tokenize } from '../../content/formsIndex'
import type { Phrase, ReadingText, Word } from '../../content/schema'

export type Gloss = { kind: 'word'; item: Word } | { kind: 'phrase'; item: Phrase }

/** Делит предложение на слова (нечётные части) и разделители (чётные); слова совпадают с `tokenize`. */
const SPLIT_RE = /([\p{L}\p{N}]+(?:['’‘ʼ][\p{L}\p{N}]+)*)/u

export function splitSentence(en: string): { text: string; word: boolean }[] {
  return en
    .split(SPLIT_RE)
    .map((text, i) => ({ text, word: i % 2 === 1 }))
    .filter((p) => p.text !== '')
}

export type Lexicon = {
  words: Map<string, Word>
  phrases: Map<string, Phrase>
  forms: Map<string, string>
}

export function buildLexicon(words: Word[], phrases: Phrase[]): Lexicon {
  return {
    words: new Map(words.map((w) => [w.id, w])),
    phrases: new Map(phrases.map((p) => [p.id, p])),
    forms: buildFormsIndex(words),
  }
}

/**
 * Что значит слово под номером `tokenIndex` в предложении: сначала `glossary` текста
 * (самая длинная фраза, покрывающая слово), затем формы слов; иначе `null`.
 */
export function lookupGloss(text: ReadingText, sentence: number, tokenIndex: number, lex: Lexicon): Gloss | null {
  const tokens = tokenize(text.sentences[sentence].en)
  let best: { len: number; gloss: Gloss } | undefined
  for (const g of text.glossary) {
    const gt = tokenize(g.surface)
    if (gt.length === 0 || (best && gt.length <= best.len)) continue
    const gloss = resolve(g, lex)
    if (!gloss) continue
    for (let start = Math.max(0, tokenIndex - gt.length + 1); start <= tokenIndex; start++) {
      if (gt.every((t, k) => tokens[start + k] === t)) {
        best = { len: gt.length, gloss }
        break
      }
    }
  }
  if (best) return best.gloss
  const id = lex.forms.get(tokens[tokenIndex])
  const word = id ? lex.words.get(id) : undefined
  return word ? { kind: 'word', item: word } : null
}

function resolve(g: ReadingText['glossary'][number], lex: Lexicon): Gloss | null {
  const word = g.wordId ? lex.words.get(g.wordId) : undefined
  if (word) return { kind: 'word', item: word }
  const phrase = g.phraseId ? lex.phrases.get(g.phraseId) : undefined
  return phrase ? { kind: 'phrase', item: phrase } : null
}
