import type { CardRow } from '../db/db'

/** Выученным считается элемент, у которого стабильность карточки не меньше 21 дня или он отмечен как известный. */
export const LEARNED_STABILITY_DAYS = 21

export type ItemStatus = 'new' | 'learning' | 'learned'

/** Статус слова или фразы по её карточкам (раздел «Слова», «Прогресс»). */
export function statusOf(cards: CardRow[] | undefined): ItemStatus {
  if (!cards || cards.length === 0) return 'new'
  const learned = cards.some((c) => c.known || c.fsrs.stability >= LEARNED_STABILITY_DAYS)
  return learned ? 'learned' : 'learning'
}
