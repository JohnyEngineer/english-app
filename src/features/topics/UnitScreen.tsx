import { useCallback, useEffect, useRef, useState, type ComponentType } from 'react'
import { useParams } from 'react-router-dom'
import { loadIndex, loadUnit } from '../../content/loader'
import type { TopicUnit } from '../../content/schema'
import { UNIT_STEPS, unitStepKey, type UnitStep } from '../../session/context'
import { Badge } from '../../ui/Badge'
import { Card } from '../../ui/Card'
import { ErrorBoundary } from '../../ui/ErrorBoundary'
import { ListGroup, ListRow } from '../../ui/List'
import { ProgressBar } from '../../ui/ProgressBar'
import { TopBar } from '../../ui/TopBar'
import { DiscussionStep, PhrasesStep, SpeakingStep, TextsStep, WordsStep, WritingStep } from './UnitSteps'
import { markStep, readUnitKeys } from './unitProgress'
import './topics.css'

const STEP_TITLES: Record<UnitStep, string> = {
  words: 'Слова',
  phrases: 'Фразы',
  texts: 'Текст',
  speaking: 'Говорение',
  writing: 'Письмо',
  discussion: 'Обсуждение',
}

const STEPS: Record<UnitStep, ComponentType<{ unit: TopicUnit; onDone: () => void }>> = {
  words: WordsStep,
  phrases: PhrasesStep,
  texts: TextsStep,
  speaking: SpeakingStep,
  writing: WritingStep,
  discussion: DiscussionStep,
}

/** Экран темы на уровне: шесть шагов с отметками; каждый шаг открывает свою активность. */
export function UnitScreen() {
  const { unitId = '' } = useParams()
  const [unit, setUnit] = useState<TopicUnit>()
  const [title, setTitle] = useState<string>()
  const [keys, setKeys] = useState<Set<string>>()
  const [active, setActive] = useState<UnitStep | null>(null)
  const [saveFailed, setSaveFailed] = useState(false)
  const [error, setError] = useState<unknown>()
  const finishing = useRef(false)

  useEffect(() => {
    let alive = true
    setUnit(undefined)
    setActive(null)
    setError(undefined)
    Promise.all([loadUnit(unitId), readUnitKeys()]).then(
      ([u, k]) => {
        if (!alive) return
        setUnit(u)
        setKeys(k)
      },
      (e: unknown) => alive && setError(e),
    )
    // название темы нужно только для заголовка: без индекса экран работает
    loadIndex().then(
      (i) => alive && setTitle(i.topics.find((t) => t.id === i.units.find((u) => u.id === unitId)?.topicId)?.titleRu),
      () => {},
    )
    return () => {
      alive = false
    }
  }, [unitId])

  const finish = useCallback(
    async (step: UnitStep) => {
      if (finishing.current) return // двойное нажатие «Готово»
      finishing.current = true
      try {
        await markStep(unitId, step)
        setSaveFailed(false)
        setKeys(await readUnitKeys())
      } catch {
        setSaveFailed(true)
      }
      setActive(null)
      finishing.current = false
    },
    [unitId],
  )

  if (error) throw error
  if (!unit || !keys) return <p role="status">Загрузка…</p>

  if (active) {
    const Step = STEPS[active]
    return (
      <div className="unit">
        <TopBar title={STEP_TITLES[active]} onClose={() => setActive(null)} closeLabel="Закрыть шаг" />
        <ErrorBoundary onClose={() => setActive(null)} closeLabel="Закрыть шаг">
          <Step key={active} unit={unit} onDone={() => void finish(active)} />
        </ErrorBoundary>
      </div>
    )
  }

  const isDone = (s: UnitStep) => keys.has(unitStepKey(unit.id, s))
  const doneCount = UNIT_STEPS.filter(isDone).length
  return (
    <div className="unit">
      <TopBar backTo="/topics" backLabel="К темам" />
      <header className="unit-head">
        <h1>{title ?? 'Тема'}</h1>
        <Badge tone="level">{unit.level}</Badge>
        <ProgressBar value={doneCount} max={UNIT_STEPS.length} label="Пройдено шагов темы" />
        <p className="caption muted">{`Пройдено шагов: ${doneCount} из ${UNIT_STEPS.length}`}</p>
      </header>
      {saveFailed && (
        <p role="alert" className="ex-error">Не удалось сохранить прогресс — пройди шаг ещё раз.</p>
      )}
      {doneCount === UNIT_STEPS.length && (
        <Card className="unit-done">
          <h2>Тема пройдена</h2>
          <p>Все шаги позади. Любой из них можно повторить.</p>
        </Card>
      )}
      <ListGroup label="Шаги темы">
        {UNIT_STEPS.map((s) => (
          <ListRow
            key={s}
            label={STEP_TITLES[s]}
            value={isDone(s) ? <Badge tone="done" /> : undefined}
            onClick={() => setActive(s)}
          />
        ))}
      </ListGroup>
    </div>
  )
}
