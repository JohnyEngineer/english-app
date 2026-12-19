import type { Exercise } from '../../../content/schema'
import { AudioButton } from '../../../ui/AudioButton'
import { SilentModeHint } from '../../../ui/SilentModeHint'
import { useSpeaker } from '../exerciseHooks'
import { ExerciseFrame, type FrameShared } from '../ExerciseFrame'
import { SpeechAnswer } from './SpeechAnswer'

type Props = FrameShared & { exercise: Extract<Exercise, { type: 'shadow' }> }

export function Shadow({ exercise, ...shared }: Props) {
  const say = useSpeaker()
  return (
    <ExerciseFrame exercise={exercise} {...shared} allowOverride>
      {(api) => (
        <>
          <p className="ex-en en" lang="en">{exercise.en}</p>
          <div className="ex-audio">
            <AudioButton onPlay={() => say(exercise.en)} />
            <SilentModeHint />
          </div>
          <SpeechAnswer accepted={exercise.accepted} api={api} />
        </>
      )}
    </ExerciseFrame>
  )
}
