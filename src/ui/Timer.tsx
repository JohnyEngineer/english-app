import { useEffect, useRef, useState, type CSSProperties } from 'react'

type Props = {
  seconds: number
  /** Вызывается один раз, когда время вышло. Чтобы перезапустить таймер, смените `key`. */
  onEnd: () => void
}

/** Остаток для глаз: «3:56» от минуты и дольше, иначе просто секунды. */
function shown(left: number, total: number): string {
  if (total < 60) return String(left)
  return `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`
}

/** Остаток для диктора: «Осталось 3 мин 56 с» или «Осталось 5 с». */
function spoken(left: number, total: number): string {
  return total < 60 ? `Осталось ${left} с` : `Осталось ${Math.floor(left / 60)} мин ${left % 60} с`
}

/** Обратный отсчёт: убывающая полоска и остаток (секунды; от минуты — минуты:секунды). */
export function Timer({ seconds, onEnd }: Props) {
  const [left, setLeft] = useState(seconds)
  const onEndRef = useRef(onEnd)
  useEffect(() => {
    onEndRef.current = onEnd
  })

  useEffect(() => {
    let n = seconds
    setLeft(n)
    const tick = setInterval(() => {
      n -= 1
      setLeft(Math.max(0, n))
    }, 1000)
    const end = setTimeout(() => {
      clearInterval(tick)
      onEndRef.current()
    }, seconds * 1000)
    return () => {
      clearInterval(tick)
      clearTimeout(end)
    }
  }, [seconds])

  return (
    <div className="timer" role="timer" aria-label={spoken(left, seconds)}>
      <span className="timer-track" aria-hidden="true">
        <span className="timer-fill" style={{ '--timer-s': `${seconds}s` } as CSSProperties} />
      </span>
      <span className="timer-num" aria-hidden="true">
        {shown(left, seconds)}
      </span>
    </div>
  )
}
