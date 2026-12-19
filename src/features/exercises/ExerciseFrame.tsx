import { useId, useRef, useState, type FormEvent, type ReactNode } from 'react'
import type { Exercise } from '../../content/schema'
import { db } from '../../db/db'
import { applyExerciseResult, type ExerciseResult } from '../../practice/applyResult'
import { Badge } from '../../ui/Badge'
import { Button } from '../../ui/Button'
import { OUTCOME_TEXT, ResultPanel } from '../../ui/ResultPanel'
import { Timer } from '../../ui/Timer'
import { ReportSheet } from './ReportSheet'
import type { Verdict } from './verdict'
import './exercises.css'

/** Ответ дольше этого (мс) в режиме «на скорость» считается медленным. */
export const TIMED_MS = 3000

export type ExerciseDoneResult = ExerciseResult & {
  /** Только в режиме `timed`: ответ позже 3 с (в карточках даёт оценку 2). */
  slow?: boolean
}

/** Пропсы, общие для всех типов упражнений. */
export type FrameShared = {
  timed?: boolean
  /** Вызывается один раз, после записи результата (если `persist`). */
  onDone: (r: ExerciseDoneResult) => void
  /** Записать результат в базу (`applyExerciseResult`) перед `onDone`. Тест уровня передаёт false. По умолчанию true. */
  persist?: boolean
  /** Своё сохранение жалобы; по умолчанию — строка `contentError` в `reports`. */
  onReport?: (text: string) => void | Promise<void>
}

export type FrameApi = {
  /** Ответ уже проверен: поля ввода закрыты. */
  locked: boolean
  /** Показать результат (можно вызвать повторно, пока не нажато «Дальше»). */
  submit: (v: Verdict) => void
  /** Остановить отсчёт времени ответа (речь: ответ дан, когда ученик заговорил, а не когда оценил себя). */
  markAnswered: () => void
}

type Props = FrameShared & {
  exercise: Exercise
  /** Есть ли что проверять; пока нет — «Проверить» неактивна. */
  canCheck?: boolean
  /** Проверка по кнопке «Проверить». Без неё кнопки нет: тип сам вызывает `submit`. */
  check?: () => Verdict
  /** Предлагать «Мой ответ тоже верный» при неверном ответе (ввод текста и речи). */
  allowOverride?: boolean
  children: (api: FrameApi) => ReactNode
}

/** Общий каркас упражнения: задание, «Проверить», панель результата, «Дальше», жалоба. */
export function ExerciseFrame({
  exercise, timed, onDone, onReport, persist = true, canCheck = true, check, allowOverride, children,
}: Props) {
  const [verdict, setVerdict] = useState<Verdict>()
  const [reportOpen, setReportOpen] = useState(false)
  const [reported, setReported] = useState(false)
  const startedAt = useRef(Date.now())
  const elapsedMs = useRef<number | undefined>(undefined)

  const doneRef = useRef(false)
  const [finished, setFinished] = useState(false)
  const verdictId = useId()

  const markAnswered = () => {
    elapsedMs.current ??= Date.now() - startedAt.current
  }

  const submit = (v: Verdict) => {
    markAnswered()
    setVerdict(v)
  }

  // результат, который не удалось записать: можно повторить или продолжить без записи
  const [failed, setFailed] = useState<ExerciseResult['outcome']>()

  const finish = async (outcome: ExerciseResult['outcome'], save = persist) => {
    // защёлка: двойной тап или «Дальше» + «Мой ответ тоже верный» не дублируют запись
    if (!verdict || doneRef.current) return
    doneRef.current = true
    setFinished(true)
    setFailed(undefined)
    const elapsed = elapsedMs.current ?? 0
    const result: ExerciseResult = { exerciseId: exercise.id, outcome, elapsedMs: elapsed, answer: verdict.answer }
    if (save) {
      try {
        await applyExerciseResult(db, exercise, result, Date.now())
      } catch {
        doneRef.current = false
        setFinished(false)
        setFailed(outcome)
        return
      }
    }
    onDone({ ...result, ...(timed ? { slow: elapsed > TIMED_MS } : {}) })
  }

  const sendReport = async (text: string) => {
    if (onReport) await onReport(text)
    else await db.reports.add({ kind: 'contentError', itemId: exercise.id, text, at: Date.now() })
    setReported(true)
  }

  const onSubmit = (e: FormEvent) => {
    e.preventDefault()
    if (verdict || !check || !canCheck) return
    submit(check())
  }

  const slow = timed && verdict !== undefined && (elapsedMs.current ?? 0) > TIMED_MS
  const offerOverride =
    allowOverride && verdict && !verdict.noOverride && (verdict.outcome === 'wrong' || verdict.outcome === 'almost')

  const reportButton = (
    <Button block variant="ghost" onClick={() => setReportOpen(true)}>
      Сообщить об ошибке в задании
    </Button>
  )

  return (
    <div className="ex">
      <form className="ex-body" onSubmit={onSubmit}>
        {timed && !verdict && <Timer seconds={TIMED_MS / 1000} onEnd={noop} />}
        <p className="ex-prompt">{exercise.prompt}</p>
        {children({ locked: verdict !== undefined, submit, markAnswered })}
        {verdict?.mine && <div className="ex-mine">{verdict.mine}</div>}
        {check && !verdict && (
          <Button type="submit" block disabled={!canCheck}>
            Проверить
          </Button>
        )}
      </form>
      {reported && <p className="caption ex-thanks">Сообщение сохранено.</p>}
      {verdict ? (
        <div className="ex-result">
          <ResultPanel outcome={verdict.outcome} note={verdict.note} correct={verdict.correct}>
            {slow && (
              <p className="ex-slow">
                <Badge tone="neutral">Медленно</Badge>
              </p>
            )}
            <span id={verdictId} className="vh">
              {OUTCOME_TEXT[verdict.outcome]}. {verdict.note}
            </span>
            {failed ? (
              <>
                <p role="alert" className="ex-error">
                  Не удалось сохранить ответ — нажми «Повторить» или продолжи без сохранения.
                </p>
                <Button block autoFocus disabled={finished} onClick={() => void finish(failed)}>
                  Повторить
                </Button>
                <Button block variant="secondary" disabled={finished} onClick={() => void finish(failed, false)}>
                  Дальше без сохранения
                </Button>
              </>
            ) : (
              <>
                <Button block autoFocus disabled={finished} aria-describedby={verdictId} onClick={() => void finish(verdict.outcome)}>
                  Дальше
                </Button>
                {offerOverride && (
                  <Button block variant="secondary" disabled={finished} onClick={() => void finish('override')}>
                    Мой ответ тоже верный
                  </Button>
                )}
              </>
            )}
            {reportButton}
          </ResultPanel>
        </div>
      ) : (
        <div className="ex-foot">{reportButton}</div>
      )}
      <ReportSheet open={reportOpen} onClose={() => setReportOpen(false)} onSend={sendReport} />
    </div>
  )
}

// Таймер только показывает отсчёт; медленным ответ считается по затраченному времени
function noop() {}
