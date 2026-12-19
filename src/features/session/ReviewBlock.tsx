import { useEffect, useState } from 'react'
import { loadAllPhrases, loadAllWords } from '../../content/loader'
import { db, type CardRow } from '../../db/db'
import type { Item } from '../cards/cardText'
import { ReviewCard } from '../cards/ReviewCard'
import type { StepProps } from './stepProps'

type Entry = { card: CardRow; item: Item }

/**
 * Повторение карточек блока. Пропускаются карточки, которых нет, приостановленные (в том числе
 * после «Знаю отлично» до перерыва в занятии), уже не просроченные (повторены через «Повторить»
 * после того, как план занятия был составлен) и карточки элемента, отмеченного «Знаю отлично» сейчас.
 * Пропущенные остаются в списке как `null`, чтобы сохранённая позиция указывала на ту же карточку.
 */
export function ReviewBlock({ cardIds, item, onStep }: StepProps & { cardIds: string[] }) {
  const [entries, setEntries] = useState<(Entry | null)[]>()
  const [known, setKnown] = useState<Set<string>>(new Set())
  const [error, setError] = useState<unknown>()

  useEffect(() => {
    let alive = true
    void (async () => {
      const [rows, words, phrases] = await Promise.all([db.cards.bulkGet(cardIds), loadAllWords(), loadAllPhrases()])
      const byId = new Map<string, Item>([...words, ...phrases].map((i) => [i.id, i]))
      const now = Date.now()
      const list = rows.map((card) => {
        const it = card && !card.suspended && card.due <= now ? byId.get(card.itemId) : undefined
        return card && it ? { card, item: it } : null
      })
      if (alive) setEntries(list)
    })().catch((e: unknown) => {
      if (alive) setError(e)
    })
    return () => {
      alive = false
    }
  }, [cardIds])

  const nextFrom = (from: number, skip: Set<string>) => {
    let n = from
    while (entries && n < entries.length && (!entries[n] || skip.has(entries[n]!.card.itemId))) n++
    return n
  }
  const current = entries ? nextFrom(item, known) : item
  const finished = entries !== undefined && current >= entries.length

  useEffect(() => {
    if (finished) onStep('done')
  }, [finished, onStep])

  if (error) throw error
  if (!entries || finished) return <p role="status">Загрузка…</p>
  const entry = entries[current]!

  const finish = (wasKnown: boolean) => {
    const skip = new Set(known)
    if (wasKnown) skip.add(entry.card.itemId)
    setKnown(skip)
    const n = nextFrom(current + 1, skip)
    onStep(n >= entries.length ? 'done' : n)
  }

  return (
    <>
      <p className="caption muted">{`Повторение, карточка ${current + 1} из ${entries.length}`}</p>
      <ReviewCard card={entry.card} item={entry.item} onDone={(_, info) => finish(info?.known === true)} />
    </>
  )
}
