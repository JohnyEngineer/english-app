import { useState } from 'react'
import { checkAnswer } from '../../../check/checkAnswer'
import type { Exercise } from '../../../content/schema'
import { Mark } from '../../../ui/DiffText'
import { ExerciseFrame, type FrameShared } from '../ExerciseFrame'
import { checkVerdict } from '../verdict'

type Props = FrameShared & { exercise: Extract<Exercise, { type: 'gapFill' }> }

const GAP = '___'

export function GapFill({ exercise, ...shared }: Props) {
  const [text, setText] = useState('')
  const at = exercise.sentence.indexOf(GAP)
  const before = at >= 0 ? exercise.sentence.slice(0, at) : exercise.sentence + ' '
  const after = at >= 0 ? exercise.sentence.slice(at + GAP.length) : ''
  return (
    <ExerciseFrame
      exercise={exercise}
      {...shared}
      allowOverride
      canCheck={text.trim() !== ''}
      check={() =>
        checkVerdict(checkAnswer(text, exercise.accepted), text, {
          correct: (matched) => (
            <>
              {before}
              <Mark>{matched}</Mark>
              {after}
            </>
          ),
        })
      }
    >
      {({ locked }) => (
        <p className="ex-en en" lang="en">
          {before}
          <input
            className="ex-gap en"
            aria-label="Пропуск"
            value={text}
            readOnly={locked}
            size={Math.max(6, exercise.accepted[0].length + 2)}
            onChange={(e) => setText(e.target.value)}
            autoCapitalize="off"
            autoCorrect="off"
            autoComplete="off"
            spellCheck={false}
            enterKeyHint="done"
          />
          {after}
          {exercise.hint && <span className="caption ex-hint"> ({exercise.hint})</span>}
        </p>
      )}
    </ExerciseFrame>
  )
}
