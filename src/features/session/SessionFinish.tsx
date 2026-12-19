import { useEffect, useState } from 'react'
import { db } from '../../db/db'
import { streak } from '../../practice/streak'
import { ButtonLink } from '../../ui/Button'
import { CheckIcon } from '../../ui/icons'
import { plural } from '../cards/cardText'

/** Экран после занятия: серия дней и путь на главную. */
export function SessionFinish({ date }: { date: string }) {
  const [days, setDays] = useState<number>()

  useEffect(() => {
    let alive = true
    void db.days.toArray().then((rows) => {
      if (alive) setDays(streak(rows.filter((r) => r.sessionDone).map((r) => r.date), date))
    })
    return () => {
      alive = false
    }
  }, [date])

  return (
    <section className="ss-finish">
      <span className="ss-finish-mark" aria-hidden="true">
        <CheckIcon size={28} />
      </span>
      <h1>Занятие готово</h1>
      {days !== undefined && days > 0 && (
        <p>{`${days} ${plural(days, 'день', 'дня', 'дней')} подряд. Следующее занятие — завтра.`}</p>
      )}
      <ButtonLink to="/" block>
        На главную
      </ButtonLink>
    </section>
  )
}
