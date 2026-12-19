import { useState } from 'react'
import type { Exercise } from '../../../content/schema'
import { CheckIcon, CrossIcon } from '../../../ui/icons'
import { ExerciseFrame, type FrameShared } from '../ExerciseFrame'

type Props = FrameShared & { exercise: Extract<Exercise, { type: 'findError' }> }

export function FindError({ exercise, ...shared }: Props) {
  const [sel, setSel] = useState<number | null>(null)
  // та же нарезка, что у проверки материала: по пробелам
  const tokens = exercise.sentence.split(/\s+/)
  const bad = tokens[exercise.errorTokenIndex]
  return (
    <ExerciseFrame
      exercise={exercise}
      {...shared}
      allowOverride
      canCheck={sel !== null}
      check={() => ({
        outcome: sel === exercise.errorTokenIndex ? 'correct' : 'wrong',
        answer: tokens[sel ?? 0],
        note: `Ошибка в слове «${bad}».`,
        correct: exercise.accepted[0],
      })}
    >
      {({ locked }) => (
        <div className="ex-tiles" role="group" aria-label="Слова предложения">
          {tokens.map((t, i) => {
            const state = locked ? (i === exercise.errorTokenIndex ? 'right' : i === sel ? 'wrong' : undefined) : undefined
            return (
              <button
                key={i}
                type="button"
                className="ex-tile en"
                lang="en"
                aria-pressed={sel === i}
                disabled={locked}
                data-state={state}
                onClick={() => setSel(i)}
              >
                {t}
                {state === 'right' && <CheckIcon size={16} />}
                {state === 'wrong' && <CrossIcon size={16} />}
              </button>
            )
          })}
        </div>
      )}
    </ExerciseFrame>
  )
}
