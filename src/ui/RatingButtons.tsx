import type { Rating } from '../srs/scheduler'

export const RATING_LABEL: Record<Rating, string> = { 1: 'Снова', 2: 'Трудно', 3: 'Хорошо', 4: 'Легко' }

type Props = {
  onRate: (rating: Rating) => void
  /** Через сколько вернётся карточка при каждой оценке: «10 мин», «2 дня». */
  hints?: Partial<Record<Rating, string>>
  disabled?: boolean
}

/** Четыре кнопки оценки карточки. Нейтральные; цветом выделена только «Снова». */
export function RatingButtons({ onRate, hints, disabled }: Props) {
  return (
    <div className="rates" role="group" aria-label="Насколько легко вспомнилось">
      {([1, 2, 3, 4] as const).map((r) => (
        <button
          key={r}
          type="button"
          className={r === 1 ? 'rate rate-again' : 'rate'}
          disabled={disabled}
          onClick={() => onRate(r)}
        >
          <span>{RATING_LABEL[r]}</span>
          {hints?.[r] && (
            <>
              <span className="vh">, через </span>
              <small className="rate-hint">{hints[r]}</small>
            </>
          )}
        </button>
      ))}
    </div>
  )
}
