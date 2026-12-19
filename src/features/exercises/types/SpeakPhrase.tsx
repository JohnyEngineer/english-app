import type { Exercise } from '../../../content/schema'
import { ExerciseFrame, type FrameShared } from '../ExerciseFrame'
import { SpeechAnswer } from './SpeechAnswer'

type Props = FrameShared & { exercise: Extract<Exercise, { type: 'speakPhrase' }> }

export function SpeakPhrase({ exercise, ...shared }: Props) {
  return (
    <ExerciseFrame exercise={exercise} {...shared} allowOverride>
      {(api) => (
        <>
          <p className="ex-ru" lang="ru">{exercise.ru}</p>
          <SpeechAnswer accepted={exercise.accepted} api={api} />
        </>
      )}
    </ExerciseFrame>
  )
}
