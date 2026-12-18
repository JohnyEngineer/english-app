import { levelIndex } from './levels'
import type { ReadingText, Word } from './schema'

const TOKEN_RE = /[\p{L}\p{N}]+(?:'[\p{L}\p{N}]+)*/gu

/** Слова в нижнем регистре; апострофы внутри слова сохраняются, ’ → '. */
export function tokenize(text: string): string[] {
  return (text.toLowerCase().replace(/[’‘ʼ]/g, "'").match(TOKEN_RE) ?? [])
}

/** Форма слова (`en` и `forms`, нижний регистр) → id слова. Первое слово выигрывает при совпадении. */
export function buildFormsIndex(words: Word[]): Map<string, string> {
  const index = new Map<string, string>()
  for (const w of words) {
    for (const form of [w.en, ...w.forms]) {
      const key = form.toLowerCase().replace(/[’‘ʼ]/g, "'").trim()
      if (key && !index.has(key)) index.set(key, w.id)
    }
  }
  return index
}

/**
 * Доля токенов текста, которых нет среди слов уровня ≤ уровня текста.
 * Не считаются: числа и токены из `allowList`. Составные `en`/`forms`
 * («ice cream») покрывают каждое своё слово.
 */
export function unknownRatio(text: ReadingText, words: Word[]): { ratio: number; unknown: string[] } {
  const maxLevel = levelIndex(text.level)
  const known = new Set<string>()
  for (const w of words) {
    if (levelIndex(w.level) > maxLevel) continue
    for (const form of [w.en, ...w.forms]) {
      for (const t of tokenize(form)) known.add(t)
    }
  }
  const allowed = new Set(text.allowList.flatMap(tokenize))

  let counted = 0
  let unknownCount = 0
  const unknown = new Set<string>()
  for (const sentence of text.sentences) {
    for (const t of tokenize(sentence.en)) {
      if (/\d/.test(t) || allowed.has(t)) continue
      counted++
      if (!known.has(t)) {
        unknownCount++
        unknown.add(t)
      }
    }
  }
  return { ratio: counted === 0 ? 0 : unknownCount / counted, unknown: [...unknown] }
}
