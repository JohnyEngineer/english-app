import { useState } from 'react'
import type { Exercise } from '../../../content/schema'
import { ExerciseFrame, type FrameShared } from '../ExerciseFrame'
import { TileBuilder } from './TileBuilder'

type Props = FrameShared & { exercise: Extract<Exercise, { type: 'paragraphOrder' }> }

export function ParagraphOrder({ exercise, ...shared }: Props) {
  const [order, setOrder] = useState<number[]>([])
  return (
    <ExerciseFrame
      exercise={exercise}
      {...shared}
      canCheck={order.length === exercise.sentences.length}
      check={() => ({
        outcome: order.join() === exercise.correctOrder.join() ? 'correct' : 'wrong',
        answer: order.join(','),
        correct: exercise.correctOrder.map((i) => (
          <span key={i} className="ex-line-text">
            {exercise.sentences[i]}
          </span>
        )),
        noOverride: true,
      })}
    >
      {({ locked }) => (
        <TileBuilder items={exercise.sentences} order={order} onChange={setOrder} locked={locked} poolLabel="Предложения" block />
      )}
    </ExerciseFrame>
  )
}
