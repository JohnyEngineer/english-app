import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useProfile } from '../../profile'
import { db } from '../../db/db'
import type { Block } from '../../session/buildDailySession'
import {
  advance,
  completeSession,
  getOrCreateSession,
  type DailySession,
  type SessionPosition,
} from '../../session/sessionStore'
import { markUnitItemsDone } from '../../session/unitItems'
import { ReadingView } from '../reading/ReadingView'
import { SessionFourThreeTwo, SessionRetell } from '../speaking/SessionSpeaking'
import { ButtonLink } from '../../ui/Button'
import { StepsProgress } from '../../ui/StepsProgress'
import { TopBar } from '../../ui/TopBar'
import { blockSeconds, blockSteps } from './blockInfo'
import { ExerciseBlock } from './ExerciseBlock'
import { NewBlock } from './NewBlock'
import { ReviewBlock } from './ReviewBlock'
import { SessionFinish } from './SessionFinish'
import '../cards/cards.css'
import './session.css'

/**
 * Занятие на сегодня (маршрут `/session`): блоки плана по порядку. Позиция сохраняется после каждого
 * шага, поэтому после закрытия приложения занятие продолжается с того же места; последний блок
 * завершает занятие (`completeSession`).
 */
export function SessionRunner() {
  const navigate = useNavigate()
  const { reload } = useProfile()
  const [session, setSession] = useState<DailySession>()
  const [error, setError] = useState<unknown>()
  const current = useRef<DailySession>(undefined)
  // записи идут строго по очереди: поздний шаг не перезапишется ранним
  const saving = useRef<Promise<unknown>>(Promise.resolve())

  useEffect(() => {
    let alive = true
    getOrCreateSession(db, new Date()).then(
      (s) => {
        if (!alive) return
        current.current = s
        setSession(s)
      },
      (e: unknown) => alive && setError(e),
    )
    return () => {
      alive = false
    }
  }, [])

  const queue = useCallback(<T,>(fn: () => Promise<T>): Promise<T> => {
    const p = saving.current.then(fn)
    saving.current = p.catch(() => {})
    return p
  }, [])

  const apply = useCallback((s: DailySession) => {
    current.current = s
    setSession(s)
  }, [])

  /** Переход из блока `block`: вызов от уже покинутого блока игнорируется. */
  const step = useCallback(
    (block: number, next: number | 'done') => {
      const s = current.current
      if (!s || s.done || s.position.block !== block) return
      const b = s.blocks[block]
      if (next === 'done' && b.kind === 'new' && b.unitId) {
        // шаги юнита в «Темах»; сбой записи не мешает занятию (новое возьмётся из следующего юнита и так)
        const unitId = b.unitId
        void queue(() => markUnitItemsDone(db, unitId, new Date())).catch(() => {})
      }
      if (next !== 'done' || block + 1 < s.blocks.length) {
        const position: SessionPosition = next === 'done' ? { block: block + 1, item: 0 } : { block, item: next }
        apply({ ...s, position })
        // сбой записи не останавливает занятие: в худшем случае после перезапуска шаг повторится
        void queue(() => advance(db, s.date, position)).catch(() => {})
        return
      }
      const finished: DailySession = { ...s, done: true, position: { block: s.blocks.length, item: 0 } }
      current.current = finished
      queue(() => completeSession(db, s.date)).then(
        () => {
          setSession(finished)
          // updateLevels мог сменить уровни: главная и следующее занятие должны видеть новый профиль.
          // Занятие уже сохранено, поэтому сбой перечитывания не прячет экран итога (профиль обновится при запуске).
          void reload().catch(() => {})
        },
        (e: unknown) => setError(e),
      )
    },
    [apply, queue, reload],
  )

  const exit = () => {
    // позиция уже записана или запишется до перехода: главная покажет «Продолжить» с верного места
    void saving.current.then(() => navigate('/'))
  }

  if (error) throw error
  if (!session) return <p role="status">Загрузка…</p>
  if (session.done) return <SessionFinish date={session.date} />
  if (session.blocks.length === 0) {
    return (
      <section className="ss-finish">
        <h1>Сегодня заданий нет</h1>
        <p>Для твоего уровня пока не хватает материала. Загляни в разделы «Слова» и «Грамматика».</p>
        <ButtonLink to="/" block>
          На главную
        </ButtonLink>
      </section>
    )
  }

  const { block, item } = session.position
  const b = session.blocks[block]
  return (
    <div className="ss">
      <TopBar
        onClose={exit}
        closeLabel="Прервать занятие"
        title={
          <StepsProgress
            label="Занятие"
            steps={session.blocks.map(blockSeconds)}
            current={block}
            fraction={item / Math.max(1, blockSteps(b))}
          />
        }
      />
      <BlockView key={block} index={block} block={b} item={item} session={session} step={step} />
    </div>
  )
}

type BlockViewProps = {
  index: number
  block: Block
  item: number
  session: DailySession
  step: (block: number, next: number | 'done') => void
}

function BlockView({ index, block: b, item, session, step }: BlockViewProps) {
  // переход стабилен для блока: эффекты блоков («шагов не осталось — дальше») не срабатывают повторно
  const go = useCallback((n: number | 'done') => step(index, n), [step, index])
  const done = useCallback(() => step(index, 'done'), [step, index])

  switch (b.kind) {
    case 'review':
      return <ReviewBlock cardIds={b.cardIds} item={item} onStep={go} />
    case 'new':
      return <NewBlock items={b.items} item={item} onStep={go} />
    case 'grammar':
      return (
        <ExerciseBlock
          ids={b.exerciseIds}
          mistakeIds={b.mistakeIds}
          exercises={session.exercises}
          caption={(n, total) => `Грамматика, задание ${n} из ${total}`}
          item={item}
          onStep={go}
        />
      )
    case 'input':
      return <ReadingView textId={b.textId} mode={b.mode} onDone={done} />
    case 'fluency':
      if (b.activity === 'speakPhrases') {
        return (
          <ExerciseBlock
            ids={b.refIds}
            exercises={session.exercises}
            caption={(n, total) => `Фразы вслух на скорость, ${n} из ${total}`}
            timed
            item={item}
            onStep={go}
          />
        )
      }
      return b.activity === 'retell' ? (
        <SessionRetell textId={b.refIds[0]} onDone={done} />
      ) : (
        <SessionFourThreeTwo unitId={b.refIds[0]} onDone={done} />
      )
  }
}
