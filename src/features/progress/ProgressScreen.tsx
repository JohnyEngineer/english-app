import { useEffect, useState } from 'react'
import { SKILLS, lowerMedian, type Level } from '../../content/levels'
import { db } from '../../db/db'
import { dayKey } from '../../db/dayKey'
import { getTestHistory, type TestResult } from '../../db/kv'
import { streak } from '../../practice/streak'
import { useProfile } from '../../profile'
import { Badge } from '../../ui/Badge'
import { Card } from '../../ui/Card'
import { LevelBars } from '../../ui/LevelBars'
import { ListGroup, ListRow } from '../../ui/List'
import { plural } from '../cards/cardText'
import { statusOf } from '../words/WordsScreen'
import './progress.css'

const CALENDAR_DAYS = 30

type Data = { tests: TestResult[]; doneDays: string[]; learnedWords: number }

async function load(): Promise<Data> {
  const [tests, days, cards] = await Promise.all([getTestHistory(db), db.days.toArray(), db.cards.toArray()])
  const byItem = new Map<string, typeof cards>()
  for (const c of cards) if (c.itemType === 'word') byItem.set(c.itemId, [...(byItem.get(c.itemId) ?? []), c])
  let learnedWords = 0
  for (const rows of byItem.values()) if (statusOf(rows) === 'learned') learnedWords++
  return { tests, doneDays: days.filter((d) => d.sessionDone).map((d) => d.date), learnedWords }
}

const formatDate = (ms: number) =>
  new Date(ms).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' })

/** Календарь последних 30 дней: дни с законченным занятием закрашены, сегодня обведён. */
function Calendar({ now, done }: { now: Date; done: Set<string> }) {
  const today = dayKey(now)
  const days = Array.from({ length: CALENDAR_DAYS }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (CALENDAR_DAYS - 1 - i))
    return { key: dayKey(d), n: d.getDate() }
  })
  return (
    <ol className="progress-cal" aria-label="Последние 30 дней">
      {days.map(({ key, n }) => {
        const isDone = done.has(key)
        const cls = [isDone && 'is-done', key === today && 'is-today'].filter(Boolean).join(' ') || undefined
        return (
          <li key={key} className={cls} aria-current={key === today ? 'date' : undefined}>
            {n}
            {isDone && <span className="vh">, занятие пройдено</span>}
          </li>
        )
      })}
    </ol>
  )
}

/** Экран «Прогресс»: уровни, серия и календарь, выученные слова, история тестов. */
export function ProgressScreen() {
  const { profile } = useProfile()
  const [data, setData] = useState<Data>()
  const [error, setError] = useState<unknown>()
  const [now] = useState(() => new Date())

  useEffect(() => {
    let alive = true
    load().then(
      (d) => alive && setData(d),
      (e: unknown) => alive && setError(e),
    )
    return () => {
      alive = false
    }
  }, [])

  if (error) throw error
  if (!profile || !data) return <p role="status">Загрузка…</p>
  const overall = lowerMedian(SKILLS.map((s) => profile.levels[s]))
  const days = streak(data.doneDays, dayKey(now))

  return (
    <div className="progress-screen">
      <h1>Прогресс</h1>

      <Card as="section" className="progress-card" aria-labelledby="progress-levels">
        <div className="progress-overall" aria-label={`Общий уровень: ${overall}`}>
          <span id="progress-levels" className="caption">
            Общий уровень
          </span>
          <span className="progress-overall-val" aria-hidden="true">
            {overall}
          </span>
        </div>
        <LevelBars levels={profile.levels} />
      </Card>

      <ListGroup label="Слова">
        <ListRow
          label={<span aria-label={`Выученные слова: ${data.learnedWords}`}>Выученные слова</span>}
          value={data.learnedWords}
        />
      </ListGroup>

      <Card as="section" className="progress-card" aria-labelledby="progress-streak">
        <h2 id="progress-streak">
          {days > 0 ? `${days} ${plural(days, 'день', 'дня', 'дней')} подряд` : 'Серия начнётся с первого занятия'}
        </h2>
        <Calendar now={now} done={new Set(data.doneDays)} />
      </Card>

      <section aria-labelledby="progress-tests" className="progress-tests">
        <h2 id="progress-tests">Тесты</h2>
        {data.tests.length === 0 ? (
          <p className="muted">Здесь появятся результаты тестов. Контрольный тест предложим раз в месяц.</p>
        ) : (
          <ListGroup label="История тестов">
            {[...data.tests].reverse().map((t) => (
              <ListRow
                key={t.at}
                label={formatDate(t.at)}
                value={<Badge tone="level">{lowerMedian(SKILLS.map((s) => t.levels[s] as Level))}</Badge>}
              />
            ))}
          </ListGroup>
        )}
      </section>
    </div>
  )
}
