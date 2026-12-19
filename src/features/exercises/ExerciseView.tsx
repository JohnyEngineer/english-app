import type { Exercise } from '../../content/schema'
import { useScrollTop } from '../../ui/useScrollTop'
import type { FrameShared } from './ExerciseFrame'
import { Choice } from './types/Choice'
import { Dictation } from './types/Dictation'
import { FindError } from './types/FindError'
import { GapFill } from './types/GapFill'
import { MinimalPair } from './types/MinimalPair'
import { ParagraphOrder } from './types/ParagraphOrder'
import { Reorder } from './types/Reorder'
import { SelfCheck } from './types/SelfCheck'
import { Shadow } from './types/Shadow'
import { SpeakPhrase } from './types/SpeakPhrase'
import { Transform } from './types/Transform'
import { Translate } from './types/Translate'

export type { ExerciseDoneResult } from './ExerciseFrame'

type Props = FrameShared & { exercise: Exercise }

/**
 * Одно упражнение любого из 12 типов. Результат уходит в `onDone`; запись в базу —
 * `applyExerciseResult` перед `onDone` (`persist={false}` отключает, для теста уровня). `timed` — режим «на скорость»: таймер 3 с.
 */
export function ExerciseView({ exercise, ...shared }: Props) {
  // key: при смене задания состояние предыдущего не переносится
  const k = exercise.id
  useScrollTop(k)
  switch (exercise.type) {
    case 'gapFill': return <GapFill key={k} exercise={exercise} {...shared} />
    case 'choice': return <Choice key={k} exercise={exercise} {...shared} />
    case 'reorder': return <Reorder key={k} exercise={exercise} {...shared} />
    case 'findError': return <FindError key={k} exercise={exercise} {...shared} />
    case 'translate': return <Translate key={k} exercise={exercise} {...shared} />
    case 'transform': return <Transform key={k} exercise={exercise} {...shared} />
    case 'dictation': return <Dictation key={k} exercise={exercise} {...shared} />
    case 'minimalPair': return <MinimalPair key={k} exercise={exercise} {...shared} />
    case 'speakPhrase': return <SpeakPhrase key={k} exercise={exercise} {...shared} />
    case 'shadow': return <Shadow key={k} exercise={exercise} {...shared} />
    case 'paragraphOrder': return <ParagraphOrder key={k} exercise={exercise} {...shared} />
    case 'selfCheck': return <SelfCheck key={k} exercise={exercise} {...shared} />
  }
}
