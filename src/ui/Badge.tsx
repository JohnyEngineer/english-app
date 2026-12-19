import type { ReactNode } from 'react'

export type BadgeTone = 'new' | 'learning' | 'weak' | 'done' | 'level' | 'neutral'

/** Подписи по умолчанию для статусов материала. */
export const BADGE_TEXT: Record<'new' | 'learning' | 'weak' | 'done', string> = {
  new: 'Новое',
  learning: 'Изучается',
  weak: 'Слабо',
  done: 'Пройдено',
}

type Props = { tone?: BadgeTone; children?: ReactNode }

/** Короткая пометка: статус (new/learning/weak/done), уровень (`level`: «B1») или признак (`neutral`). */
export function Badge({ tone = 'neutral', children }: Props) {
  const text = children ?? (tone in BADGE_TEXT ? BADGE_TEXT[tone as keyof typeof BADGE_TEXT] : null)
  return <span className={`badge badge-${tone}`}>{text}</span>
}
