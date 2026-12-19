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

const take = (raw: readonly string[], at: number, text: string): string | undefined => {
  const r = raw[at]
  if (r === undefined) return undefined
  const w = words(r)
  return w.length === 1 && w[0] === text ? r : undefined
}

/**
 * Правки для показа: слова ученика — так, как он их написал (заглавные, знаки), пропущенные — как в эталоне.
 * `diff` сравнивает нормализованные слова; где сопоставить с исходным текстом нельзя (сокращения и т. п.),
 * дальше остаются нормализованные слова.
 */
export function displayDiff(diff: readonly DiffToken[], answer: string, matched: string): DiffToken[] {
  const a = answer.split(/\s+/).filter(Boolean)
  const e = matched.split(/\s+/).filter(Boolean)
  let i = 0
  let j = 0
  let okA = true
  let okE = true
  return diff.map((t) => {
    let shown = t.text
    // сторона эталона: same, missing и wrong (wrong стоит на месте слова эталона)
    if (t.kind !== 'extra') {
      if (t.kind === 'wrong') j++
      else {
        const r = okE ? take(e, j, t.text) : undefined
        if (r === undefined) okE = false
        else {
          j++
          if (t.kind === 'missing') shown = r.replace(/[.,!?;:…]+$/u, '')
        }
      }
    }
    // сторона ученика: same, extra, wrong
    if (t.kind !== 'missing') {
      const r = okA ? take(a, i, t.text) : undefined
      if (r === undefined) okA = false
      else {
        i++
        shown = r
      }
    }
    return shown === t.text ? t : { ...t, text: shown }
  })
}

export function MineDiff({ result, answer }: { result: CheckResult; answer: string }) {
  return (
    <>
      <span className="caption">Правка твоего ответа</span>
      <DiffText tokens={displayDiff(result.diff, answer, result.matched)} outcome={result.outcome} />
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
    v.mine = opts.mine ?? <MineDiff result={r} answer={answer} />
  }
  return v
}
