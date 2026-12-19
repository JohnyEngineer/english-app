import { useState } from 'react'
import type { Exercise } from '../../../content/schema'
import { AudioButton } from '../../../ui/AudioButton'
import { SilentModeHint } from '../../../ui/SilentModeHint'
import { useSpeaker } from '../exerciseHooks'
import { ExerciseFrame, type FrameShared } from '../ExerciseFrame'
import { OptionList } from './OptionList'

type Props = FrameShared & { exercise: Extract<Exercise, { type: 'minimalPair' }> }

export function MinimalPair({ exercise, ...shared }: Props) {
  const [sel, setSel] = useState<number | null>(null)
  const say = useSpeaker()
  const target = exercise.options[exercise.answerIndex]
  return (
    <ExerciseFrame
      exercise={exercise}
      {...shared}
      canCheck={sel !== null}
      check={() => ({
        outcome: sel === exercise.answerIndex ? 'correct' : 'wrong',
        answer: exercise.options[sel ?? 0],
        correct: target,
        noOverride: true,
      })}
    >
      {({ locked }) => (
        <>
          <div className="ex-audio">
            <AudioButton onPlay={() => say(target)} />
            <SilentModeHint />
          </div>
          <OptionList
            options={exercise.options}
            selected={sel}
            onSelect={setSel}
            locked={locked}
            answerIndex={exercise.answerIndex}
            label="Какое слово ты слышишь?"
          />
        </>
      )}
    </ExerciseFrame>
  )
}
