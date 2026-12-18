export type CardKind = 'recognize' | 'recall' | 'speak' | 'collocation'

/**
 * Сериализованная карточка ts-fsrs (v6): все Date — миллисекунды epoch.
 * (В ts-fsrs 6 поля elapsed_days нет.)
 */
export type FsrsState = {
  due: number
  stability: number
  difficulty: number
  scheduled_days: number
  learning_steps: number
  reps: number
  lapses: number
  /** 0 New, 1 Learning, 2 Review, 3 Relearning */
  state: 0 | 1 | 2 | 3
  last_review?: number
}
