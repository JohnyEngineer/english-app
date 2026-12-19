import { useState } from 'react'
import { checkAnswer, type CheckOutcome } from '../../../check/checkAnswer'
import { AsrError, isAsrSupported, recognizeOnce } from '../../../speech/asr'
import { checkSpoken } from '../../../speech/checkSpoken'
import { Button } from '../../../ui/Button'
import { useExerciseSettings } from '../exerciseHooks'
import type { FrameApi } from '../ExerciseFrame'
import { checkVerdict, MineDiff, type Verdict } from '../verdict'
import { TextAnswer } from './TextAnswer'

type Mode = 'asr' | 'type' | 'self'

const RATINGS: { label: string; outcome: CheckOutcome }[] = [
  { label: 'Сказал так же', outcome: 'correct' },
  { label: 'Почти', outcome: 'almost' },
  { label: 'Не смог', outcome: 'wrong' },
]

type Props = { accepted: string[]; api: FrameApi }

/**
 * Ответ голосом для speakPhrase и shadow: распознавание (если включено и поддерживается),
 * при ошибке — повтор, ввод текстом или самооценка; самооценка доступна и после распознавания.
 */
export function SpeechAnswer({ accepted, api }: Props) {
  const settings = useExerciseSettings()
  const [mode, setMode] = useState<Mode>()
  const [phase, setPhase] = useState<'idle' | 'listening'>('idle')
  const [error, setError] = useState<string>()
  const [typed, setTyped] = useState('')
  const [revealed, setRevealed] = useState(false)
  const [rated, setRated] = useState(false)

  if (!settings) return null
  const current: Mode = mode ?? (settings.asrMode === 'auto' && isAsrSupported() ? 'asr' : 'self')

  const listen = async () => {
    setError(undefined)
    setPhase('listening')
    try {
      const alternatives = await recognizeOnce({ maxAlternatives: 3 })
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
            {r.outcome !== 'correct' && <MineDiff result={r} />}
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
      setError((e instanceof AsrError ? e : new AsrError('other')).userMessage)
    } finally {
      setPhase('idle')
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
        <TextAnswer value={typed} onChange={setTyped} locked={api.locked} />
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
          <Button block onClick={() => setRevealed(true)}>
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
          <Button block disabled={phase === 'listening'} onClick={() => void listen()}>
            {phase === 'listening' ? 'Слушаю…' : error ? 'Попробовать ещё раз' : 'Говорить'}
          </Button>
          {error && (
            <Button block variant="secondary" onClick={() => setMode('type')}>
              Напечатать вместо этого
            </Button>
          )}
        </>
      )}
      <Button
        block
        variant="ghost"
        onClick={() => {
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
