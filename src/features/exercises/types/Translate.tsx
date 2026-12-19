import { useState } from 'react'
import { checkAnswer } from '../../../check/checkAnswer'
import type { Exercise } from '../../../content/schema'
import { ExerciseFrame, type FrameShared } from '../ExerciseFrame'
import { checkVerdict } from '../verdict'
import { TextAnswer } from './TextAnswer'

type Props = FrameShared & { exercise: Extract<Exercise, { type: 'translate' }> }

export function Translate({ exercise, ...shared }: Props) {
  const [text, setText] = useState('')
  return (
    <ExerciseFrame
      exercise={exercise}
      {...shared}
      allowOverride
      canCheck={text.trim() !== ''}
      check={() => checkVerdict(checkAnswer(text, exercise.accepted), text)}
    >
      {({ locked }) => (
        <>
          <p className="ex-ru" lang="ru">{exercise.ru}</p>
          <TextAnswer value={text} onChange={setText} locked={locked} />
        </>
      )}
    </ExerciseFrame>
  )
}
