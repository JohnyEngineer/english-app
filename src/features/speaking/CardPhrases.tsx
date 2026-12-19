import { useEffect, useState } from 'react'
import { loadAllPhrases } from '../../content/loader'
import type { Phrase } from '../../content/schema'
import { Button } from '../../ui/Button'
import { addLabel, useAddCard } from '../reading/useAddCard'

/** Слова без регистра, знаков препинания, многоточий и хвостового «please». */
export function coreWords(s: string): string[] {
  const w = s
    .toLowerCase()
    .replace(/[’‘ʼ]/g, "'")
    .replace(/[^\p{L}\p{N}'\s]/gu, ' ')
    .split(/\s+/)
    .filter(Boolean)
  if (w.length > 1 && w[w.length - 1] === 'please') w.pop()
  return w
}

/** Фраза материала для выражения: совпадение слов целиком, либо фраза начинается с выражения (от двух слов). */
export function findPhrase(text: string, phrases: Phrase[]): Phrase | undefined {
  const core = coreWords(text)
  if (!core.length) return undefined
  const key = core.join(' ')
  const cored = phrases.map((p) => ({ p, w: coreWords(p.en) }))
  return (
    cored.find((c) => c.w.join(' ') === key)?.p ??
    (core.length >= 2 ? cored.find((c) => c.w.length > core.length && core.every((x, i) => c.w[i] === x))?.p : undefined)
  )
}

/**
 * Полезные фразы юнита. Кнопка «В карточки» есть у фраз, которые найдены в материале;
 * остальные показаны просто текстом.
 */
export function CardPhrases({ phrases }: { phrases: string[] }) {
  const [all, setAll] = useState<Phrase[]>([])
  const { states, add } = useAddCard()
  useEffect(() => {
    let alive = true
    loadAllPhrases().then(
      (p) => alive && setAll(p),
      () => {},
    )
    return () => {
      alive = false
    }
  }, [])
  return (
    <ul className="sp-phrases">
      {phrases.map((text) => {
        const phrase = findPhrase(text, all)
        return (
          <li key={text} className="sp-phrase">
            <span className="en" lang="en">{text}</span>
            {phrase && (
              <Button
                variant="secondary"
                disabled={states[phrase.id] === 'adding' || states[phrase.id] === 'added'}
                aria-label={`${addLabel(states[phrase.id])}: ${text}`}
                onClick={() => void add(phrase)}
              >
                {addLabel(states[phrase.id])}
              </Button>
            )}
          </li>
        )
      })}
    </ul>
  )
}
