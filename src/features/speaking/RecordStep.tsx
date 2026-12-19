import { useState } from 'react'
import { Button } from '../../ui/Button'
import { persistTake, useRecorder, type Take } from './useRecorder'

/** Запись и признак того, что она попала в базу. */
export type Kept = Take & { saved: boolean }
import type { RecordingRow } from '../../db/db'

type Props = {
  kind: RecordingRow['kind']
  refId: string
  /** Запись готова (или `null`, если решили продолжить без неё). */
  onFinish: (take: Kept | null) => void
}

/** Один заход «запиши ответ»: начать, остановить; при отказе микрофона можно продолжить без записи. */
export function RecordStep({ kind, refId, onFinish }: Props) {
  const rec = useRecorder()
  const [busy, setBusy] = useState(false)

  const stop = async () => {
    setBusy(true)
    const take = await rec.end()
    if (take) {
      onFinish({ ...take, saved: await persistTake(kind, refId, take) })
    } else {
      setBusy(false)
    }
  }

  return (
    <div className="sp-rec">
      {rec.recording && (
        <p className="sp-live" role="status">
          <span className="sp-dot" aria-hidden="true" />
          Идёт запись
        </p>
      )}
      {rec.error && (
        <>
          <p role="alert" className="ex-error">{rec.error}</p>
          <Button variant="secondary" block onClick={() => onFinish(null)}>Продолжить без записи</Button>
        </>
      )}
      {busy ? (
        <Button block disabled>Сохраняем запись…</Button>
      ) : rec.recording ? (
        <Button block onClick={() => void stop()}>Остановить запись</Button>
      ) : (
        <Button block variant={rec.error ? 'ghost' : 'primary'} onClick={() => void rec.begin()}>
          {rec.error ? 'Попробовать ещё раз' : 'Начать запись'}
        </Button>
      )}
    </div>
  )
}
