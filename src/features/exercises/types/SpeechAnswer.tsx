import { useEffect, useRef, useState } from 'react'
import { checkAnswer, type CheckOutcome } from '../../../check/checkAnswer'
import { AsrError, isAsrActive, isAsrSupported, recognizeOnce } from '../../../speech/asr'
import { checkSpoken } from '../../../speech/checkSpoken'
import { Button } from '../../../ui/Button'
import { useExerciseSettings } from '../exerciseHooks'
import type { FrameApi } from '../ExerciseFrame'
import { checkVerdict, MineDiff, type Verdict } from '../verdict'
import { TextAnswer } from './TextAnswer'

type Mode = 'asr' | 'type' | 'self'

const RATINGS: { label: string; outcome: CheckOutcome }[] = [
  { label: 'Получилось так же', outcome: 'correct' },
  { label: 'Почти', outcome: 'almost' },
  { label: 'Не получилось', outcome: 'wrong' },
]

type Props = {
  accepted: string[]
  api: FrameApi
  /** У родителя своя кнопка «Ответить текстом» — при ошибке не дублируем её кнопкой «Напечатать вместо этого». */
  noTypeSwitch?: boolean
}

/**
 * Ответ голосом для speakPhrase и shadow: распознавание (если включено и поддерживается),
 * при ошибке — повтор, ввод текстом или самооценка; самооценка доступна и после распознавания.
 */
export function SpeechAnswer({ accepted, api, noTypeSwitch }: Props) {
  const settings = useExerciseSettings()
  const [mode, setMode] = useState<Mode>()
  const [phase, setPhase] = useState<'idle' | 'listening'>('idle')
  const [error, setError] = useState<string>()
  const [typed, setTyped] = useState('')
  const [revealed, setRevealed] = useState(false)
  const [rated, setRated] = useState(false)
  // поколение распознавания: результат устаревшего запуска (режим сменился, экран закрыт) игнорируется
  const gen = useRef(0)
  useEffect(() => {
    const g = gen
    return () => {
      g.current = -1
    }
  }, [])

  if (!settings) return null
  const current: Mode = mode ?? (settings.asrMode === 'auto' && isAsrSupported() ? 'asr' : 'self')

  const listen = async () => {
    if (isAsrActive()) return
    const mine = ++gen.current
    setError(undefined)
    setPhase('listening')
    api.markAnswered()
    try {
      const alternatives = await recognizeOnce({ maxAlternatives: 3 })
      if (gen.current !== mine) return
      // оценивается только первый вариант; остальные — для показа
      const r = checkSpoken(alternatives, accepted)
      const v = checkVerdict(r, r.recognized, {
        mine: (
          <>
            <p>
              Распознано: <span className="en" lang="en">{r.recognized}</span>
            </p>
            {r.others.length > 0 && (
              <p className="caption">
                Ещё варианты распознавания: <span className="en" lang="en">{r.others.join(' · ')}</span>
              </p>
            )}
            {r.outcome !== 'correct' && <MineDiff result={r} answer={r.recognized} />}
          </>
        ),
      })
      if (r.outcome === 'correct') {
        v.mine = (
          <p>
            Распознано: <span className="en" lang="en">{r.recognized}</span>
          </p>
        )
      }
      api.submit(v)
    } catch (e) {
      if (gen.current !== mine) return
      setError((e instanceof AsrError ? e : new AsrError('other')).userMessage)
    } finally {
      if (gen.current === mine) setPhase('idle')
    }
  }

  const rate = (outcome: CheckOutcome) => {
    const v: Verdict = { outcome, answer: '', correct: accepted[0], noOverride: true }
    api.submit(v)
    setRated(true)
  }

  const checkTyped = () => api.submit(checkVerdict(checkAnswer(typed, accepted), typed))

  if (current === 'type') {
    return (
      <>
        <TextAnswer value={typed} onChange={setTyped} locked={api.locked} autoFocus />
        {!api.locked && (
          <Button block disabled={typed.trim() === ''} onClick={checkTyped}>
            Проверить
          </Button>
        )}
      </>
    )
  }

  if (current === 'self') {
    return (
      <div className="ex-self">
        <p>Скажи вслух, потом сверься с ответом.</p>
        {!revealed && (
          <Button
            block
            onClick={() => {
              api.markAnswered()
              setRevealed(true)
            }}
          >
            Показать ответ
          </Button>
        )}
        {revealed && (
          <p className="ex-en en" lang="en">{accepted[0]}</p>
        )}
        {revealed && !rated && (
          <div className="ex-rate">
            {RATINGS.map((r) => (
              <Button key={r.label} variant="secondary" block onClick={() => rate(r.outcome)}>
                {r.label}
              </Button>
            ))}
          </div>
        )}
      </div>
    )
  }

  return (
    <div className="ex-self">
      {!api.locked && (
        <>
          {error && <p role="alert" className="ex-error">{error}</p>}
          <Button block disabled={phase === 'listening' || isAsrActive()} onClick={() => void listen()}>
            {phase === 'listening' ? 'Слушаю…' : error ? 'Попробовать ещё раз' : 'Говорить'}
          </Button>
          {error && !noTypeSwitch && (
            <Button block variant="secondary" disabled={phase === 'listening'} onClick={() => setMode('type')}>
              Напечатать вместо этого
            </Button>
          )}
        </>
      )}
      <Button
        block
        variant="ghost"
        disabled={phase === 'listening'}
        onClick={() => {
          gen.current++
          setRevealed(true)
          setRated(false)
          setMode('self')
        }}
      >
        Оценить самостоятельно
      </Button>
    </div>
  )
}
