import { useRef, useState } from 'react'
import { Button } from '../../ui/Button'
import { Timer } from '../../ui/Timer'
import { CardPhrases } from './CardPhrases'
import type { Kept } from './RecordStep'
import { MyTake } from './Take'
import { persistTake, useRecorder } from './useRecorder'
import './speaking.css'

/** Длительность раундов, секунд: 4, 3 и 2 минуты. */
export const ROUNDS = [240, 180, 120] as const

type Props = {
  task: { question: string; model: string; usefulPhrases: string[] }
  refId: string
  onDone: () => void
}

type Phase = 'ready' | 'running' | 'between' | 'summary'

/**
 * Рассказ «4/3/2»: одна и та же тема три раза подряд, каждый раз короче. Каждый раунд пишется отдельно.
 * Если микрофон недоступен, раунды идут без записи: говори вслух и проверяй себя по образцу.
 */
export function FourThreeTwo({ task, refId, onDone }: Props) {
  const rec = useRecorder()
  const [round, setRound] = useState(0)
  const [phase, setPhase] = useState<Phase>('ready')
  const [takes, setTakes] = useState<(Kept | null)[]>([])
  const [skipRecording, setSkipRecording] = useState(false)
  const ending = useRef(false)

  const run = () => {
    ending.current = false
    setPhase('running')
  }

  const start = async () => {
    if (skipRecording || (await rec.begin())) run()
  }

  const finishRound = async () => {
    if (ending.current) return
    ending.current = true
    let kept: Kept | null = null
    if (rec.recording) {
      const take = await rec.end()
      if (take) kept = { ...take, saved: await persistTake('fourThreeTwo', `${refId}:${round + 1}`, take) }
    }
    setTakes((t) => [...t, kept])
    if (round + 1 < ROUNDS.length) {
      setRound(round + 1)
      setPhase('between')
    } else {
      setPhase('summary')
    }
  }

  const noRecording = () => {
    setSkipRecording(true)
    rec.clearError()
    run()
  }

  if (phase === 'summary') {
    return (
      <div className="sp">
        <section className="sp-sec">
          <h2>Твои записи</h2>
          {takes.every((t) => !t) && <MyTake take={null} label="" />}
          {takes.map((t, i) =>
            t ? (
              <div key={i} className="sp-round">
                <p className="caption muted">Раунд {i + 1}, {ROUNDS[i] / 60} мин</p>
                <MyTake take={t} label={`Раунд ${i + 1}, ${ROUNDS[i] / 60} мин`} />
              </div>
            ) : null,
          )}
        </section>
        <section className="sp-sec">
          <h2>Образец ответа</h2>
          <p className="en" lang="en">{task.model}</p>
        </section>
        {task.usefulPhrases.length > 0 && (
          <section className="sp-sec">
            <h2>Полезные фразы</h2>
            <CardPhrases phrases={task.usefulPhrases} />
          </section>
        )}
        <Button block onClick={onDone}>Готово</Button>
      </div>
    )
  }

  return (
    <div className="sp">
      <section className="sp-sec">
        <h2>Тема</h2>
        <p className="en sp-q" lang="en">{task.question}</p>
      </section>
      {phase === 'ready' && (
        <>
          <p>Расскажи на эту тему три раза подряд: 4, 3 и 2 минуты. С каждым разом укладывайся в меньшее время.</p>
          {rec.error && !skipRecording ? (
            <>
              <p role="alert" className="ex-error">{rec.error}</p>
              <Button variant="secondary" block onClick={noRecording}>Продолжить без записи</Button>
              <Button variant="ghost" block onClick={() => void start()}>Попробовать ещё раз</Button>
            </>
          ) : (
            <Button block onClick={() => void start()}>Начать раунд 1</Button>
          )}
        </>
      )}
      {phase === 'running' && (
        <>
          <p className="sp-round-title">Раунд {round + 1} из {ROUNDS.length}</p>
          <Timer key={round} seconds={ROUNDS[round]} onEnd={() => void finishRound()} />
          {rec.recording ? (
            <p className="sp-live" role="status">
              <span className="sp-dot" aria-hidden="true" />
              Идёт запись
            </p>
          ) : (
            <p className="muted">Без записи: говори вслух.</p>
          )}
          <Button variant="secondary" block onClick={() => void finishRound()}>Закончить раунд</Button>
        </>
      )}
      {phase === 'between' && (
        <>
          <p>Раунд {round} готов. Следующий короче: {ROUNDS[round] / 60} мин.</p>
          {rec.error && !skipRecording && <p role="alert" className="ex-error">{rec.error}</p>}
          <Button block onClick={() => void start()}>Следующий раунд</Button>
          {rec.error && !skipRecording && (
            <Button variant="secondary" block onClick={noRecording}>Продолжить без записи</Button>
          )}
        </>
      )}
    </div>
  )
}
