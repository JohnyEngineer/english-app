import { useMemo, useState } from 'react'
import { checkAnswer } from '../../../check/checkAnswer'
import type { Exercise } from '../../../content/schema'
import { ExerciseFrame, type FrameShared } from '../ExerciseFrame'
import { checkVerdict } from '../verdict'
import { shuffled, TileBuilder } from './TileBuilder'

type Props = FrameShared & { exercise: Extract<Exercise, { type: 'reorder' }> }

export function Reorder({ exercise, ...shared }: Props) {
  const items = useMemo(() => shuffled(exercise.tokens, exercise.id), [exercise])
  const [order, setOrder] = useState<number[]>([])
  const built = order.map((i) => items[i]).join(' ')
  return (
    <ExerciseFrame
      exercise={exercise}
      {...shared}
      canCheck={order.length === items.length}
      check={() => checkVerdict(checkAnswer(built, exercise.accepted), built)}
    >
      {({ locked }) => <TileBuilder items={items} order={order} onChange={setOrder} locked={locked} poolLabel="Слова" />}
    </ExerciseFrame>
  )
}
