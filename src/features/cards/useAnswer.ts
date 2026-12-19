import { useCallback, useRef, useState } from 'react'
import type { FrameApi } from '../exercises/ExerciseFrame'
import type { Verdict } from '../exercises/verdict'

/**
 * Состояние ответа на карточку: вердикт и время ответа от показа карточки. `api` — тот же
 * интерфейс, что у ExerciseFrame, поэтому SpeechAnswer и TextAnswer работают без изменений.
 * `onVerdict` вызывается один раз, когда ответ получен (до перерисовки).
 */
export function useAnswer(onVerdict?: (v: Verdict, elapsedMs: number) => void) {
  const startedAt = useRef(Date.now())
  const elapsed = useRef<number | undefined>(undefined)
  const [verdict, setVerdict] = useState<Verdict>()
  const onVerdictRef = useRef(onVerdict)
  onVerdictRef.current = onVerdict

  const markAnswered = useCallback(() => {
    elapsed.current ??= Date.now() - startedAt.current
  }, [])
  const submit = useCallback(
    (v: Verdict) => {
      markAnswered()
      setVerdict(v)
      onVerdictRef.current?.(v, elapsed.current ?? 0)
    },
    [markAnswered],
  )
  const api: FrameApi = { locked: verdict !== undefined, submit, markAnswered }
  return { verdict, api, elapsedMs: () => elapsed.current ?? 0 }
}
