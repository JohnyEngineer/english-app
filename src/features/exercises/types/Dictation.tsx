import { useState } from 'react'
import { checkAnswer } from '../../../check/checkAnswer'
import type { Exercise } from '../../../content/schema'
import { AudioButton } from '../../../ui/AudioButton'
import { SilentModeHint } from '../../../ui/SilentModeHint'
import { useSpeaker } from '../exerciseHooks'
import { ExerciseFrame, type FrameShared } from '../ExerciseFrame'
import { checkVerdict } from '../verdict'
import { TextAnswer } from './TextAnswer'

type Props = FrameShared & { exercise: Extract<Exercise, { type: 'dictation' }> }

export function Dictation({ exercise, ...shared }: Props) {
  const [text, setText] = useState('')
  const say = useSpeaker()
  return (
    <ExerciseFrame
      exercise={exercise}
      {...shared}
      allowOverride
      canCheck={text.trim() !== ''}
      // spelling: в диктанте опечатка — это ошибка, «Верно, но с опечаткой» не бывает
      check={() => checkVerdict(checkAnswer(text, exercise.accepted, { spelling: true }), text)}
    >
      {({ locked }) => (
        <>
          <div className="ex-audio">
            <AudioButton onPlay={() => say(exercise.en)} />
            <SilentModeHint />
          </div>
          <TextAnswer value={text} onChange={setText} locked={locked} />
        </>
      )}
    </ExerciseFrame>
  )
}
