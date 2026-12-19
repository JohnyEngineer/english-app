import { useState } from 'react'
import type { Exercise } from '../../../content/schema'
import { ExerciseFrame, type FrameShared } from '../ExerciseFrame'
import { OptionList } from './OptionList'

type Props = FrameShared & { exercise: Extract<Exercise, { type: 'choice' }> }

export function Choice({ exercise, ...shared }: Props) {
  const [sel, setSel] = useState<number | null>(null)
  return (
    <ExerciseFrame
      exercise={exercise}
      {...shared}
      canCheck={sel !== null}
      check={() => {
        const right = sel === exercise.answerIndex
        // при верном ответе выбранный вариант уже отмечен галочкой — эталон не повторяем
        return {
          outcome: right ? 'correct' : 'wrong',
          answer: exercise.options[sel ?? 0],
          ...(right ? {} : { correct: exercise.options[exercise.answerIndex] }),
          noOverride: true,
        }
      }}
    >
      {({ locked }) => (
        <>
          <p className="ex-en en" lang="en">{exercise.question}</p>
          <OptionList
            options={exercise.options}
            selected={sel}
            onSelect={setSel}
            locked={locked}
            answerIndex={exercise.answerIndex}
            label="Варианты"
          />
        </>
      )}
    </ExerciseFrame>
  )
}
