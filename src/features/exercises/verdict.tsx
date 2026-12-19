import { Fragment, type ReactNode } from 'react'
import { type CheckResult, type CheckOutcome } from '../../check/checkAnswer'
import type { DiffToken } from '../../check/diff'
import { words } from '../../check/normalize'
import { DiffText, Mark } from '../../ui/DiffText'

/** Итог проверки одного ответа: всё, что нужно показать и вернуть в `onDone`. */
export type Verdict = {
  outcome: CheckOutcome
  /** Ответ ученика текстом (идёт в `ExerciseResult.answer`). */
  answer: string
  note?: string
  /** Правильный ответ для панели результата. */
  correct?: ReactNode
  /** Блок «твой ответ» над панелью (правки, распознанный текст). */
  mine?: ReactNode
  /** Кнопка «Мой ответ тоже верный» не нужна (самооценка, выбор из вариантов). */
  noOverride?: boolean
}

/** Правильный ответ как он написан в материале; пропущенные слова выделены цветом состояния. */
export function markedAnswer(matched: string, diff: readonly DiffToken[]): ReactNode {
  const missing = diff.filter((t) => t.kind === 'missing').map((t) => t.text)
  return matched.split(/\s+/).map((tok, i) => {
    const at = missing.indexOf(words(tok).join(' '))
    if (at >= 0) missing.splice(at, 1)
    return (
      <Fragment key={i}>
        {i > 0 && ' '}
        {at >= 0 ? <Mark>{tok}</Mark> : tok}
      </Fragment>
    )
  })
}

export function MineDiff({ result }: { result: CheckResult }) {
  return (
    <>
      <span className="caption">Твой ответ</span>
      <DiffText tokens={result.diff} outcome={result.outcome} />
    </>
  )
}

/** Verdict из результата `checkAnswer` / `checkSpoken`. */
export function checkVerdict(
  r: CheckResult,
  answer: string,
  opts: { correct?: (matched: string) => ReactNode; mine?: ReactNode } = {},
): Verdict {
  const v: Verdict = { outcome: r.outcome, answer }
  if (r.note) v.note = r.note
  if (r.outcome !== 'correct') {
    v.correct = opts.correct ? opts.correct(r.matched) : markedAnswer(r.matched, r.diff)
    v.mine = opts.mine ?? <MineDiff result={r} />
  }
  return v
}
