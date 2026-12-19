import { Fragment, type ReactNode } from 'react'
import type { DiffToken } from '../check/diff'
import type { CheckOutcome } from '../check/checkAnswer'

type Props = { tokens: readonly DiffToken[]; outcome: CheckOutcome }

/**
 * Ответ ученика с корректорскими знаками: пропущенное слово — «галочка» под строкой
 * и слово над ней, лишнее — зачёркнуто, неверное — подчёркнуто волной.
 * Цвет знаков — цвет состояния ответа; для диктора каждый знак назван словами.
 */
export function DiffText({ tokens, outcome }: Props) {
  return (
    <span className="diff en" lang="en" data-outcome={outcome}>
      {tokens.map((t, i) => (
        <Fragment key={i}>
          {i > 0 && ' '}
          {renderToken(t)}
        </Fragment>
      ))}
    </span>
  )
}

function renderToken(t: DiffToken): ReactNode {
  switch (t.kind) {
    case 'same':
      return t.text
    case 'missing':
      return (
        <span className="diff-ins">
          <span className="diff-ins-word" aria-hidden="true">
            {t.text}
          </span>
          <svg className="diff-caret" width="14" height="9" viewBox="0 0 14 9" aria-hidden="true" focusable="false">
            <path
              d="M1.5 8 7 1.5 12.5 8"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          <span className="vh">пропущено: {t.text}</span>
        </span>
      )
    case 'extra':
      return (
        <del className="diff-extra">
          <span className="vh">лишнее: </span>
          {t.text}
        </del>
      )
    case 'wrong':
      return (
        <span className="diff-wrong">
          <span className="vh">ошибка: </span>
          {t.text}
        </span>
      )
  }
}

/** Выделение слова в правильном ответе цветом текущего состояния (внутри ResultPanel). */
export function Mark({ children }: { children: ReactNode }) {
  return <mark className="mark">{children}</mark>
}
