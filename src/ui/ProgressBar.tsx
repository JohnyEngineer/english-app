type Props = { value: number; max: number; label: string }

export function ProgressBar({ value, max, label }: Props) {
  const safeMax = max > 0 ? max : 1
  const clamped = Math.min(safeMax, Math.max(0, value))
  return (
    <div
      className="progress"
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={safeMax}
      aria-valuenow={clamped}
    >
      <div className="progress-fill" style={{ width: `${(clamped / safeMax) * 100}%` }} />
    </div>
  )
}
