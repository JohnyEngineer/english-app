import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import type { Goal } from '../../content/schema'
import { db } from '../../db/db'
import { addTestResult, saveProfile, saveSettings, type Profile, type Settings } from '../../db/kv'
import { useProfile } from '../../profile'
import { isStandalone, requestPersistence } from '../../pwa/install'
import { Button } from '../../ui/Button'
import { SegmentedControl } from '../../ui/SegmentedControl'
import { TestResults } from './TestResults'
import { TestRunner } from './TestRunner'
import { profileFromPlacement, zeroProfile, type TestOutcome } from './testProfile'
import './onboarding.css'

type Step = 'loading' | 'welcome' | 'goal' | 'time' | 'knows' | 'test' | 'results' | 'install'
type Minutes = Settings['sessionMinutes']

const GOALS: { value: Goal; label: string; hint: string }[] = [
  { value: 'speak', label: 'Свободно говорить', hint: 'Разговор и понимание на слух.' },
  { value: 'travel', label: 'Путешествия', hint: 'Всё, что нужно в поездке.' },
  { value: 'work', label: 'Работа', hint: 'Письма, встречи, рабочие темы.' },
  { value: 'zero', label: 'С нуля', hint: 'Начнём с самых основ.' },
]

const MINUTES: { value: Minutes; label: string }[] = [
  { value: 10, label: '10 минут' },
  { value: 15, label: '15 минут' },
  { value: 25, label: '25 минут' },
]

const DRAFT = 'onboarding:draft'

/** Знакомство: цель, время в день, тест уровня (или «с нуля»), результат, подсказка про установку. */
export function Onboarding({ rnd }: { rnd?: () => number }) {
  const { reload } = useProfile()
  const navigate = useNavigate()
  const [step, setStep] = useState<Step>('loading')
  const [goal, setGoal] = useState<Goal>('speak')
  const [minutes, setMinutes] = useState<Minutes>(15)
  const [outcome, setOutcome] = useState<TestOutcome>()
  const [saveFailed, setSaveFailed] = useState(false)
  const retry = useRef<() => Promise<void>>(undefined)

  // прерванный тест: возвращаемся к нему с прежними целью и временем
  useEffect(() => {
    let alive = true
    void db.kv
      .get(DRAFT)
      .then((row) => {
        if (!alive) return
        const d = row?.value as { goal: Goal; minutes: Minutes } | undefined
        if (d) {
          setGoal(d.goal)
          setMinutes(d.minutes)
        }
        setStep(d ? 'test' : 'welcome')
      })
      .catch(() => alive && setStep('welcome'))
    return () => {
      alive = false
    }
  }, [])

  const toInstallOrHome = () => (isStandalone() ? navigate('/', { replace: true }) : setStep('install'))

  /** Сохраняет профиль и настройки, открывает приложение; при сбое — сообщение и «Повторить». */
  const finishWith = async (profile: Profile, tested?: TestOutcome) => {
    const run = async () => {
      setSaveFailed(false)
      try {
        await saveSettings(db, { sessionMinutes: minutes })
        await saveProfile(db, profile)
        if (tested) await addTestResult(db, { at: profile.lastTestAt, levels: tested.levels })
        await db.kv.delete(DRAFT)
        await reload()
        void requestPersistence()
        setStep(tested ? 'results' : 'install')
        if (!tested && isStandalone()) navigate('/', { replace: true })
      } catch {
        setSaveFailed(true)
      }
    }
    retry.current = run
    await run()
  }

  const startTest = async () => {
    try {
      await db.kv.put({ key: DRAFT, value: { goal, minutes } })
    } catch {
      // без черновика тест просто нельзя будет продолжить после перезапуска
    }
    setStep('test')
  }

  const chooseZero = () => void finishWith(zeroProfile(Date.now()))

  if (step === 'loading') return <p role="status">Загрузка…</p>

  const failure = saveFailed && (
    <div role="alert" className="ob-error">
      <p>Не удалось сохранить результат — нажми «Повторить».</p>
      <Button block onClick={() => void retry.current?.()}>
        Повторить
      </Button>
    </div>
  )

  if (step === 'welcome')
    return (
      <section className="ob-step">
        <h1>Привет!</h1>
        <p>Здесь ты будешь учить английский по чуть-чуть каждый день. Сначала три коротких вопроса, а если ты уже знаешь английский — тест уровня.</p>
        <Button block onClick={() => setStep('goal')}>
          Начать
        </Button>
      </section>
    )

  if (step === 'goal')
    return (
      <section className="ob-step">
        <h1>Зачем тебе английский?</h1>
        <div className="ob-goals" role="group" aria-label="Цель">
          {GOALS.map((g) => (
            <button
              key={g.value}
              type="button"
              className="ob-goal"
              aria-label={g.label}
              aria-describedby={`ob-goal-${g.value}`}
              onClick={() => {
                setGoal(g.value)
                setStep('time')
              }}
            >
              <span className="ob-goal-title">{g.label}</span>
              <span id={`ob-goal-${g.value}`} className="caption muted">{g.hint}</span>
            </button>
          ))}
        </div>
      </section>
    )

  if (step === 'time')
    return (
      <section className="ob-step">
        <h1>Сколько времени в день?</h1>
        <p className="muted">Занятие на каждый день уложится в это время. Потом можно изменить в настройках.</p>
        <SegmentedControl label="Время в день" options={MINUTES} value={minutes} onChange={setMinutes} />
        <Button block onClick={() => (goal === 'zero' ? chooseZero() : setStep('knows'))}>
          Дальше
        </Button>
        {failure}
      </section>
    )

  if (step === 'knows')
    return (
      <section className="ob-step">
        <h1>Ты уже знаешь английский?</h1>
        <p className="muted">Тест займёт около 10 минут и подберёт материал под твой уровень.</p>
        <Button block onClick={() => void startTest()}>
          Да, проверим уровень
        </Button>
        <Button
          block
          variant="secondary"
          onClick={() => {
            setGoal('zero')
            chooseZero()
          }}
        >
          Нет, совсем с нуля
        </Button>
        {failure}
      </section>
    )

  if (step === 'test')
    return (
      <>
        <TestRunner
          mode="placement"
          rnd={rnd}
          onFinish={(res) => {
            setOutcome(res)
            void finishWith(profileFromPlacement(goal, res, Date.now()), res)
          }}
        />
        {failure}
      </>
    )

  if (step === 'results' && outcome)
    return (
      <section className="ob-step">
        <h1>Твой уровень</h1>
        <TestResults result={outcome} />
        <Button block onClick={toInstallOrHome}>
          Дальше
        </Button>
      </section>
    )

  return (
    <section className="ob-step">
      <h1>Добавь на главный экран</h1>
      <p>Так приложение открывается как обычное и лучше хранит твой прогресс. В Safari нажми «Поделиться» и выбери «На экран „Домой“».</p>
      <Button block onClick={() => navigate('/', { replace: true })}>
        Готово
      </Button>
    </section>
  )
}
