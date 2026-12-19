import { useCallback, useEffect, useRef, useState } from 'react'
import { SKILLS, type Level, type Skill } from '../../content/levels'
import { loadTestBank } from '../../content/loader'
import type { Exercise } from '../../content/schema'
import { db } from '../../db/db'
import { nextItem, recordAnswer, startPlacement, type PlacementRun } from '../../level/placement'
import { Button } from '../../ui/Button'
import { ProgressBar } from '../../ui/ProgressBar'
import { ExerciseView, type ExerciseDoneResult } from '../exercises/ExerciseView'
import { outcomeOf, type TestOutcome } from './testProfile'
import './onboarding.css'

export type TestMode = 'placement' | 'monthly'

type Props = {
  mode: TestMode
  /** Для контрольного теста: текущие уровни как стартовые. */
  start?: Record<Skill, Level>
  onFinish: (result: TestOutcome) => void
  /** Для тестов: детерминированный выбор задания. */
  rnd?: () => number
}

type Saved = { mode: TestMode; run: PlacementRun; pending?: { skill: Skill; itemId: string } }
type Current = { run: PlacementRun; skill: Skill; item: Exercise }

const KEY = 'test:inProgress'
const MAX_PER_SKILL: Record<TestMode, number> = { placement: 10, monthly: 6 }

const isCorrect = (o: ExerciseDoneResult['outcome']) => o === 'correct' || o === 'typo' || o === 'override'

/** Адаптивный тест уровня. Состояние лежит в kv `test:inProgress`: тест можно прервать и продолжить. */
export function TestRunner({ mode, start, onFinish, rnd }: Props) {
  const [phase, setPhase] = useState<'loading' | 'resume' | 'running' | 'done'>('loading')
  const [current, setCurrent] = useState<Current>()
  const [error, setError] = useState<unknown>()
  const bankRef = useRef<Exercise[]>([])
  const savedRef = useRef<Saved | undefined>(undefined)
  const finishRef = useRef(onFinish)
  finishRef.current = onFinish
  const rndRef = useRef(rnd)
  rndRef.current = rnd

  const fresh = useCallback(
    () => startPlacement({ start, maxPerSkill: MAX_PER_SKILL[mode] }),
    [start, mode],
  )

  /** Выбирает следующее задание и сохраняет прогресс; без заданий — завершает тест. */
  const advance = useCallback(
    async (run: PlacementRun, pending?: { skill: Skill; itemId: string }) => {
      const bank = bankRef.current
      const stored = pending && bank.find((e) => e.id === pending.itemId)
      const next = stored ? { skill: pending.skill, item: stored } : nextItem(run, bank, rndRef.current)
      try {
        if (next) {
          const saved: Saved = { mode, run, pending: { skill: next.skill, itemId: next.item.id } }
          await db.kv.put({ key: KEY, value: saved })
        } else {
          await db.kv.delete(KEY)
        }
      } catch {
        // прогресс не сохранился: тест всё равно можно пройти до конца
      }
      if (!next) {
        setPhase('done')
        finishRef.current(outcomeOf(run))
        return
      }
      setCurrent({ run, ...next })
      setPhase('running')
    },
    [mode],
  )

  useEffect(() => {
    let alive = true
    void (async () => {
      try {
        const [bank, row] = await Promise.all([loadTestBank(), db.kv.get(KEY)])
        if (!alive) return
        bankRef.current = bank
        const saved = row?.value as Saved | undefined
        if (saved && saved.mode === mode && saved.run.turn > 0) {
          savedRef.current = saved
          setPhase('resume')
          return
        }
        await advance(fresh())
      } catch (e: unknown) {
        if (alive) setError(e ?? new Error('test bank failed'))
      }
    })()
    return () => {
      alive = false
    }
    // загрузка один раз на экран
  }, [])

  // ContentError доходит до ErrorBoundary как есть: пользователь видит «Проверь интернет»
  if (error) throw error

  if (phase === 'loading' || phase === 'done') return <p role="status">{phase === 'done' ? 'Считаем результат…' : 'Загрузка…'}</p>

  if (phase === 'resume') {
    const saved = savedRef.current!
    return (
      <section className="ob-step">
        <h1>Тест уровня</h1>
        <p>Тест не закончен. Можно продолжить с того же места или начать заново.</p>
        <Button block onClick={() => void advance(saved.run, saved.pending)}>
          Продолжить тест
        </Button>
        <Button block variant="secondary" onClick={() => void advance(fresh())}>
          Начать заново
        </Button>
      </section>
    )
  }

  if (!current) return null
  const total = SKILLS.length * MAX_PER_SKILL[mode]
  return (
    <section className="ob-test">
      <ProgressBar value={Math.min(current.run.turn, total - 1)} max={total} label="Тест уровня" />
      <p className="caption ob-test-note">Отвечай, как получится. Подсказок нет, это нормально.</p>
      <ExerciseView
        exercise={current.item}
        persist={false}
        onDone={(r) =>
          void advance(recordAnswer(current.run, current.skill, current.item, isCorrect(r.outcome)))
        }
      />
    </section>
  )
}
