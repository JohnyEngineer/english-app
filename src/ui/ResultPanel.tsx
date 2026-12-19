import type { ReactNode } from 'react'
import type { CheckOutcome } from '../check/checkAnswer'
import { AlmostIcon, CheckIcon, CrossIcon } from './icons'

/** Слова состояний ответа — цвет никогда не бывает единственным признаком. */
export const OUTCOME_TEXT: Record<CheckOutcome, string> = {
  correct: 'Верно',
  typo: 'Верно, но с опечаткой',
  almost: 'Почти',
  wrong: 'Неверно',
}

const ICONS = { correct: CheckIcon, typo: CheckIcon, almost: AlmostIcon, wrong: CrossIcon } as const

type Props = {
  outcome: CheckOutcome
  /** Что именно не так, например «Пропущен артикль «a»». */
  note?: ReactNode
  /** Правильный ответ (английский; набирается антиквой). */
  correct?: ReactNode
  /** Кнопки под результатом: «Дальше», «Мой ответ тоже верный» и т. п. */
  children?: ReactNode
}

/** Панель результата проверки ответа: значок + слово состояния, пояснение, правильный ответ, действия. */
export function ResultPanel({ outcome, note, correct, children }: Props) {
  const Icon = ICONS[outcome]
  return (
    <section className="result" data-outcome={outcome} role="status">
      <p className="result-head">
        <span className="state-icon">
          <Icon size={16} />
        </span>
        <span className="result-word">{OUTCOME_TEXT[outcome]}</span>
      </p>
      {note && <p className="result-note">{note}</p>}
      {correct && (
        <div className="result-answer">
          <span className="result-answer-cap">Правильный ответ</span>
          <span className="en" lang="en">
            {correct}
          </span>
        </div>
      )}
      {children && <div className="result-actions">{children}</div>}
    </section>
  )
}
