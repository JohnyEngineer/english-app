import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { backupReminderDue } from '../../backup/backup'
import { SKILLS, lowerMedian } from '../../content/levels'
import { loadIndex } from '../../content/loader'
import { db } from '../../db/db'
import { dayKey } from '../../db/dayKey'
import type { Profile } from '../../db/kv'
import { streak } from '../../practice/streak'
import { useProfile } from '../../profile'
import { isStandalone } from '../../pwa/install'
import { getOrCreateSession, isStarted, type DailySession } from '../../session/sessionStore'
import { Badge } from '../../ui/Badge'
import { ButtonLink } from '../../ui/Button'
import { Card } from '../../ui/Card'
import { CheckIcon, PlayIcon } from '../../ui/icons'
import { ListGroup, ListRow } from '../../ui/List'
import { Tile } from '../../ui/Tile'
import { plural } from '../cards/cardText'
import { blockMinutes, blockTitle } from '../session/blockInfo'
import './home.css'

/** Контрольный тест предлагается через столько дней после прошлого. */
export const MONTHLY_TEST_DAYS = 30
const DAY_MS = 86_400_000
const WEEKDAYS = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс']

type HomeData = {
  /** null — план собрать не удалось (например, материал не загрузился); экран занятия покажет причину. */
  session: DailySession | null
  textTitles: Map<string, string>
  due: number
  mistakes: number
  cardItems: number
  doneDays: string[]
}

async function loadHome(now: Date): Promise<HomeData> {
  const [session, textTitles, due, mistakes, cards, days] = await Promise.all([
    getOrCreateSession(db, now).catch(() => null),
    loadIndex().then(
      (i) => new Map(i.texts.map((t) => [t.id, t.title])),
      () => new Map<string, string>(),
    ),
    db.cards.where('due').belowOrEqual(now.getTime()).filter((c) => !c.suspended).count(),
    db.mistakes.count(),
    db.cards.toArray(),
    db.days.toArray(),
  ])
  return {
    session,
    textTitles,
    due,
    mistakes,
    cardItems: new Set(cards.map((c) => c.itemId)).size,
    doneDays: days.filter((d) => d.sessionDone).map((d) => d.date),
  }
}

/** Главная: серия, уровень, занятие на сегодня, счётчики, разделы и напоминания. */
export function HomeScreen() {
  const { profile } = useProfile()
  const [data, setData] = useState<HomeData>()
  const [now] = useState(() => new Date())

  useEffect(() => {
    let alive = true
    void loadHome(now).then((d) => alive && setData(d))
    return () => {
      alive = false
    }
  }, [now])

  if (!profile || !data) return <p role="status">Загрузка…</p>
  const today = dayKey(now)
  const days = streak(data.doneDays, today)

  return (
    <div className="home">
      <h1 className="vh">Главная</h1>
      <div className="home-head">
        <div>
          <p className="home-streak">
            {days > 0 ? (
              <>
                <span aria-hidden="true">🔥 </span>
                {`${days} ${plural(days, 'день', 'дня', 'дней')} подряд`}
              </>
            ) : (
              'Начни серию сегодня'
            )}
          </p>
          <Week now={now} done={new Set(data.doneDays)} />
        </div>
        <div className="home-level">
          <span className="caption">Общий уровень</span>
          <span className="home-level-val">{lowerMedian(SKILLS.map((s) => profile.levels[s]))}</span>
        </div>
      </div>

      <Today session={data.session} titles={data.textTitles} />

      <ListGroup label="На повторение">
        <ListRow
          label="Повторить"
          value={`${data.due} ${plural(data.due, 'карточка', 'карточки', 'карточек')}`}
          to={data.due > 0 ? '/review' : undefined}
        />
        <ListRow label="Ошибки на отработку" value={data.mistakes} />
      </ListGroup>

      <Banners profile={profile} now={now.getTime()} />

      <div className="home-tiles">
        <Tile to="/topics" title="Темы">
          Слова, текст и разговор
        </Tile>
        <Tile to="/grammar" title="Грамматика">
          {profile.weakGrammar.length > 0 ? (
            <Badge tone="weak">{`Слабо: ${profile.weakGrammar.length} ${plural(profile.weakGrammar.length, 'тема', 'темы', 'тем')}`}</Badge>
          ) : (
            'Правила и упражнения'
          )}
        </Tile>
        <Tile to="/words" title="Слова">
          {data.cardItems > 0 ? `${data.cardItems} в карточках` : 'Твои карточки'}
        </Tile>
        <Tile to="/reading" title="Чтение">
          Тексты с переводом слов
        </Tile>
        <Tile to="/progress" title="Прогресс" wide>
          Уровни по навыкам
        </Tile>
      </div>
    </div>
  )
}

/** Полоска текущей недели (пн–вс): дни с занятием закрашены, сегодня обведён. */
function Week({ now, done }: { now: Date; done: Set<string> }) {
  const monday = now.getDate() - ((now.getDay() + 6) % 7)
  const today = dayKey(now)
  return (
    <ol className="home-week" aria-label="Эта неделя">
      {WEEKDAYS.map((name, i) => {
        const key = dayKey(new Date(now.getFullYear(), now.getMonth(), monday + i))
        const isDone = done.has(key)
        const cls = [isDone && 'is-done', key === today && 'is-today'].filter(Boolean).join(' ') || undefined
        return (
          <li key={key} className={cls} aria-current={key === today ? 'date' : undefined}>
            <i aria-hidden="true" />
            {name}
            {isDone && <span className="vh">, занятие пройдено</span>}
          </li>
        )
      })}
    </ol>
  )
}

function Today({ session, titles }: { session: DailySession | null; titles: Map<string, string> }) {
  if (session?.done) {
    return (
      <div className="home-today">
        <span className="home-today-top">
          <span className="home-today-title">Занятие на сегодня</span>
          <span className="home-today-go">
            Готово
            <span className="home-today-ico" aria-hidden="true">
              <CheckIcon size={22} />
            </span>
          </span>
        </span>
        <span className="home-today-meta">Следующее занятие — завтра.</span>
      </div>
    )
  }
  const minutes = session ? blockMinutes(session.blocks, session.minutes) : []
  return (
    <Link to="/session" className="home-today">
      <span className="home-today-top">
        <span className="home-today-title">Занятие на сегодня</span>
        <span className="home-today-go">
          {session && isStarted(session) ? 'Продолжить' : 'Начать'}
          <span className="home-today-ico" aria-hidden="true">
            <PlayIcon size={20} />
          </span>
        </span>
      </span>
      {session && session.blocks.length > 0 && (
        <>
          <span className="home-today-meta">
            {`~${session.minutes} мин · ${session.blocks.length} ${plural(session.blocks.length, 'блок', 'блока', 'блоков')}`}
          </span>
          <ol className="home-today-steps">
            {session.blocks.map((b, i) => {
              const text = b.kind === 'input' ? titles.get(b.textId) : undefined
              return (
                <li key={i}>
                  <b>
                    {blockTitle(b)}
                    {text && (
                      <>
                        {': '}
                        <span className="en" lang="en">{text}</span>
                      </>
                    )}
                  </b>
                  <em>{`${minutes[i]} мин`}</em>
                </li>
              )
            })}
          </ol>
        </>
      )}
    </Link>
  )
}

function Banners({ profile, now }: { profile: Profile; now: number }) {
  const testDue = now - profile.lastTestAt >= MONTHLY_TEST_DAYS * DAY_MS
  const backupDue = backupReminderDue(profile, now)
  const install = !isStandalone()
  if (!testDue && !backupDue && !install) return null
  return (
    <div className="home-banners">
      {testDue && (
        <Card className="home-banner">
          <p>Месяц с последнего теста уровня. Пройди контрольный тест — уровни обновятся.</p>
          <ButtonLink to="/test" variant="secondary" block>
            Пройти тест
          </ButtonLink>
        </Card>
      )}
      {backupDue && (
        <Card className="home-banner">
          <p>Копия данных давно не сохранялась — сохрани её в настройках, чтобы не потерять прогресс.</p>
          <ButtonLink to="/settings" variant="secondary" block>
            Сохранить копию
          </ButtonLink>
        </Card>
      )}
      {install && (
        <Card className="home-banner">
          <p>Добавь приложение на главный экран: в Safari нажми «Поделиться» и выбери «На экран „Домой“». Так данные не сотрутся.</p>
        </Card>
      )}
    </div>
  )
}
