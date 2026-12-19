type Option<T> = { value: T; label: string }

type Props<T extends string | number> = {
  /** Имя группы для диктора, например «Скорость озвучки». */
  label: string
  options: readonly Option<T>[]
  value: T
  onChange: (value: T) => void
}

/** Выбор одного из 2–4 коротких вариантов (скорость, длительность занятия). */
export function SegmentedControl<T extends string | number>({ label, options, value, onChange }: Props<T>) {
  return (
    <div className="segmented" role="group" aria-label={label}>
      {options.map((o) => (
        <button key={String(o.value)} type="button" aria-pressed={o.value === value} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  )
}
