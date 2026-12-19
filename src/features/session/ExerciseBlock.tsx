import { useEffect, useRef, useState } from 'react'
import type { Exercise } from '../../content/schema'
import { db } from '../../db/db'
import { dayKey } from '../../db/dayKey'
import { recordMistakeSuccess, resetMistake } from '../../practice/mistakes'
import { Button } from '../../ui/Button'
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
  // запись по ошибке, которая не удалась: «Повторить» или дальше без неё
  const [failed, setFailed] = useState<() => Promise<void>>()
  const [busy, setBusy] = useState(false)
  const saving = useRef(false)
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

  const goNext = () => {
    setFailed(undefined)
    const n = nextFrom(current + 1)
    onStep(n >= ids.length ? 'done' : n)
  }

  const saveThenNext = async (write: () => Promise<void>) => {
    // защёлка: повторный вызов, пока идёт запись, не пишет дважды и не переходит дважды
    if (saving.current) return
    saving.current = true
    setBusy(true)
    try {
      await write()
    } catch {
      saving.current = false
      setBusy(false)
      setFailed(() => write)
      return
    }
    saving.current = false
    setBusy(false)
    goNext()
  }

  const done = (r: ExerciseDoneResult) => {
    // applyExerciseResult засчитывает только само упражнение; заменитель отвечает и за ошибку, которую переспрашивает:
    // верно — зачёт дня, неверно — прогресс ошибки начинается заново (снимается после двух верных дней подряд)
    if (current >= mistakeIds.length) return goNext()
    const mistakeId = mistakeIds[current]
    const now = new Date()
    void saveThenNext(() =>
      isCorrect(r.outcome) ? recordMistakeSuccess(db, mistakeId, dayKey(now)) : resetMistake(db, mistakeId, now.getTime()),
    )
  }

  return (
    <>
      <p className="caption muted">{caption(current + 1, ids.length)}</p>
      <ExerciseView exercise={exercise} timed={timed} onDone={done} />
      {failed && (
        <div className="ss-save-failed">
          <p role="alert" className="ex-error">
            Не удалось сохранить ответ — нажми «Повторить» или продолжи без сохранения.
          </p>
          <Button block autoFocus disabled={busy} onClick={() => void saveThenNext(failed)}>
            Повторить
          </Button>
          <Button block variant="secondary" disabled={busy} onClick={goNext}>
            Дальше без сохранения
          </Button>
        </div>
      )}
    </>
  )
}
