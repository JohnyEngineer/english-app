import { useEffect } from 'react'
import type { Exercise } from '../../content/schema'
import { db } from '../../db/db'
import { dayKey } from '../../db/dayKey'
import { recordMistakeSuccess } from '../../practice/mistakes'
import { ExerciseView, type ExerciseDoneResult } from '../exercises/ExerciseView'
import type { StepProps } from './stepProps'

type Props = StepProps & {
  ids: string[]
  /** `mistakeIds[i]` — ошибка, которую переспрашивает `ids[i]` (блок грамматики). */
  mistakeIds?: string[]
  exercises: Exercise[]
  /** Подпись шага: «Грамматика, задание 1 из 6». */
  caption: (n: number, total: number) => string
  timed?: boolean
}

const isCorrect = (o: ExerciseDoneResult['outcome']) => o === 'correct' || o === 'typo' || o === 'override'

/** Упражнения блока по одному. Упражнение, которого нет в плане, пропускается. */
export function ExerciseBlock({ ids, mistakeIds = [], exercises, caption, timed, item, onStep }: Props) {
  const byId = new Map(exercises.map((e) => [e.id, e]))
  const nextFrom = (from: number) => {
    let n = from
    while (n < ids.length && !byId.has(ids[n])) n++
    return n
  }
  const current = nextFrom(item)
  const finished = current >= ids.length

  useEffect(() => {
    if (finished) onStep('done')
  }, [finished, onStep])

  if (finished) return null
  const exercise = byId.get(ids[current])!

  const done = async (r: ExerciseDoneResult) => {
    // applyExerciseResult засчитывает только само упражнение; заменитель засчитывается и ошибке, которую он переспрашивает
    if (current < mistakeIds.length && isCorrect(r.outcome)) {
      await recordMistakeSuccess(db, mistakeIds[current], dayKey(new Date())).catch(() => {})
    }
    const n = nextFrom(current + 1)
    onStep(n >= ids.length ? 'done' : n)
  }

  return (
    <>
      <p className="caption muted">{caption(current + 1, ids.length)}</p>
      <ExerciseView exercise={exercise} timed={timed} onDone={(r) => void done(r)} />
    </>
  )
}
