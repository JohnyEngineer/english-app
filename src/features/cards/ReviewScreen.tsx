import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { loadAllPhrases, loadAllWords } from '../../content/loader'
import { db, type CardRow } from '../../db/db'
import { dueCards } from '../../srs/cards'
import { ButtonLink } from '../../ui/Button'
import { TopBar } from '../../ui/TopBar'
import type { Item } from './cardText'
import { ReviewCard } from './ReviewCard'
import './cards.css'

/** Сколько карточек берётся в одно повторение. */
export const REVIEW_LIMIT = 30

type Entry = { card: CardRow; item: Item }

/** Повторение карточек, срок которых пришёл (маршрут `/review`). */
export function ReviewScreen() {
  const navigate = useNavigate()
  const [entries, setEntries] = useState<Entry[]>()
  const [index, setIndex] = useState(0)
  const [knownIds, setKnownIds] = useState<Set<string>>(new Set())
  const [error, setError] = useState<unknown>()

  useEffect(() => {
    let alive = true
    void (async () => {
      const [due, words, phrases] = await Promise.all([
        dueCards(db, new Date(), REVIEW_LIMIT),
        loadAllWords(),
        loadAllPhrases(),
      ])
      const byId = new Map<string, Item>([...words, ...phrases].map((i) => [i.id, i]))
      // карточка элемента, которого больше нет в материале, не показывается
      const list = due.flatMap((card) => {
        const item = byId.get(card.itemId)
        return item ? [{ card, item }] : []
      })
      if (alive) setEntries(list)
    })().catch((e: unknown) => {
      if (alive) setError(e)
    })
    return () => {
      alive = false
    }
  }, [])

  // ошибку подхватывает ErrorBoundary раздела
  if (error) throw error
  if (!entries) return <p role="status">Загрузка…</p>

  // после «Знаю отлично» остальные карточки этого элемента пропускаются, где бы они ни стояли в очереди
  const finishCard = (known: boolean) => {
    const skip = new Set(knownIds)
    if (known) skip.add(entries[index].card.itemId)
    setKnownIds(skip)
    let n = index + 1
    while (n < entries.length && (skip.has(entries[n].card.itemId) || entries[n].card.suspended)) n++
    setIndex(n)
  }
  const current = entries[index]
  return (
    <div className="rc">
      <TopBar
        onClose={() => navigate('/')}
        title={current ? `Повторение, ${index + 1} из ${entries.length}` : 'Повторение'}
      />
      {current ? (
        <ReviewCard card={current.card} item={current.item} onDone={(_, info) => finishCard(info?.known === true)} />
      ) : (
        <div className="rc-empty">
          {entries.length === 0 ? (
            <p>
              Карточки появятся здесь, когда придёт время их повторить. Добавь слова в разделе «Слова» или пройди
              занятие дня.
            </p>
          ) : (
            <p>Повторение закончено. Следующие карточки придут по расписанию.</p>
          )}
          <ButtonLink to={entries.length === 0 ? '/words' : '/'} block>
            {entries.length === 0 ? 'К словам' : 'На главную'}
          </ButtonLink>
        </div>
      )}
    </div>
  )
}
