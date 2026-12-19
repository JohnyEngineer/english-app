import { useState } from 'react'
import { SKILLS, lowerMedian, type Level, type Skill } from '../../content/levels'
import { db } from '../../db/db'
import { addTestResult, saveProfile } from '../../db/kv'
import { useProfile } from '../../profile'
import { Button, ButtonLink } from '../../ui/Button'
import { TopBar } from '../../ui/TopBar'
import { TestResults } from './TestResults'
import { TestRunner } from './TestRunner'
import { profileAfterMonthly, type TestOutcome } from './testProfile'
import './onboarding.css'

type Done = { weakGrammar: string[]; overall: Level; levels: Record<Skill, Level>; previous: Record<Skill, Level> }

/** Контрольный тест (раз в месяц): стартует с текущих уровней, итог обновляет профиль. */
export function LevelTest({ rnd }: { rnd?: () => number }) {
  const { profile, reload } = useProfile()
  const [done, setDone] = useState<Done>()
  const [failed, setFailed] = useState<TestOutcome>()
  // уровни до теста: после reload() профиль уже новый
  const [previous] = useState(() => profile?.levels)

  if (!profile || !previous) return null

  const save = async (outcome: TestOutcome) => {
    setFailed(undefined)
    try {
      const now = Date.now()
      const next = profileAfterMonthly(profile, outcome, now)
      await saveProfile(db, next)
      await addTestResult(db, { at: now, levels: next.levels })
      await reload()
      setDone({ weakGrammar: outcome.weakGrammar, overall: lowerMedian(SKILLS.map((s) => next.levels[s])), levels: next.levels, previous })
    } catch {
      setFailed(outcome)
    }
  }

  return (
    <>
      <TopBar title="Контрольный тест" backTo="/" />
      {done ? (
        <section className="ob-step">
          <TestResults result={done} previous={done.previous} />
          <ButtonLink block to="/">
            На главную
          </ButtonLink>
        </section>
      ) : failed ? (
        <div role="alert" className="ob-error">
          <p>Не удалось сохранить результат — нажми «Повторить».</p>
          <Button block onClick={() => void save(failed)}>
            Повторить
          </Button>
        </div>
      ) : (
        <TestRunner mode="monthly" start={previous} rnd={rnd} onFinish={(o) => void save(o)} />
      )}
    </>
  )
}
