import { useEffect, useRef, useState, type CSSProperties } from 'react'

type Props = {
  seconds: number
  /** Вызывается один раз, когда время вышло. Чтобы перезапустить таймер, смените `key`. */
  onEnd: () => void
}

/** Обратный отсчёт для заданий «на скорость»: убывающая полоска и число секунд. */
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
    <div className="timer" role="timer" aria-label={`Осталось ${left} с`}>
      <span className="timer-track" aria-hidden="true">
        <span className="timer-fill" style={{ '--timer-s': `${seconds}s` } as CSSProperties} />
      </span>
      <span className="timer-num" aria-hidden="true">
        {left}
      </span>
    </div>
  )
}
