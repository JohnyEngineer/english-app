import { useEffect, useMemo, useState } from 'react'
import { loadAllPhrases } from '../../content/loader'
import type { Phrase } from '../../content/schema'
import { Button } from '../../ui/Button'
import { addLabel, useAddCard } from '../reading/useAddCard'

const norm = (s: string) => s.toLowerCase().replace(/[’‘ʼ]/g, "'").replace(/\s+/g, ' ').trim()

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
  const byEn = useMemo(() => new Map(all.map((p) => [norm(p.en), p])), [all])
  return (
    <ul className="sp-phrases">
      {phrases.map((text) => {
        const phrase = byEn.get(norm(text))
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
