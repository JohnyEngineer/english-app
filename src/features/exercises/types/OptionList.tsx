import { CheckIcon, CrossIcon } from '../../../ui/icons'

type Props = {
  options: readonly string[]
  selected: number | null
  onSelect: (i: number) => void
  locked: boolean
  /** После проверки: индекс правильного варианта (отмечается значком). */
  answerIndex?: number
  label: string
  /** Английские варианты (антиква). */
  english?: boolean
}

/** Выбор одного из вариантов; после проверки правильный и ошибочный отмечены значком и цветом. */
export function OptionList({ options, selected, onSelect, locked, answerIndex, label, english = true }: Props) {
  return (
    <div className="ex-options" role="group" aria-label={label}>
      {options.map((o, i) => {
        // русский вариант («без артикля») — шрифтом интерфейса, а не антиквой
        const en = english && !/[а-яё]/i.test(o)
        const state =
          locked && answerIndex !== undefined ? (i === answerIndex ? 'right' : i === selected ? 'wrong' : undefined) : undefined
        return (
          <button
            key={i}
            type="button"
            className="ex-option"
            aria-pressed={selected === i}
            disabled={locked}
            data-state={state}
            onClick={() => onSelect(i)}
          >
            <span className={en ? 'en' : undefined} lang={en ? 'en' : undefined}>
              {o}
            </span>
            {state === 'right' && <CheckIcon size={18} />}
            {state === 'wrong' && <CrossIcon size={18} />}
          </button>
        )
      })}
    </div>
  )
}
