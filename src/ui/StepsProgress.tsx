type Props = {
  label: string
  /** Вес каждого шага (например, минуты блока занятия); ширина сегмента пропорциональна весу. */
  steps: readonly number[]
  /** Индекс текущего шага; шаги до него — пройдены. */
  current: number
  /** Доля пройденного внутри текущего шага, 0…1. */
  fraction: number
}

/** Прогресс занятия по блокам: сегменты с зазорами, общий процент — для диктора. */
export function StepsProgress({ label, steps, current, fraction }: Props) {
  const total = steps.reduce((a, b) => a + b, 0) || 1
  const f = Math.min(1, Math.max(0, fraction))
  const done = steps.slice(0, current).reduce((a, b) => a + b, 0) + (steps[current] ?? 0) * f
  const percent = Math.round((done / total) * 100)
  return (
    <div
      className="steps-progress"
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percent}
      style={{ gridTemplateColumns: steps.map((w) => `${w}fr`).join(' ') }}
    >
      {steps.map((_, i) => {
        const fill = i < current ? 1 : i === current ? f : 0
        return (
          <span key={i} className="steps-progress-seg">
            <span style={{ width: `${fill * 100}%` }} />
          </span>
        )
      })}
    </div>
  )
}
