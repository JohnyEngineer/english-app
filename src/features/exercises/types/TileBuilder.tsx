type Props = {
  items: readonly string[]
  /** Индексы `items` в порядке, который выбрал ученик. */
  order: number[]
  onChange: (order: number[]) => void
  locked: boolean
  /** Подпись группы невыбранных плиток: «Слова» / «Предложения». */
  poolLabel: string
  /** Плитки-предложения во всю ширину (абзац) или слова в строку. */
  block?: boolean
}

/** Сбор ответа нажатиями: плитка из набора уходит в строку ответа, нажатие по ней возвращает обратно. */
export function TileBuilder({ items, order, onChange, locked, poolLabel, block }: Props) {
  const placed = new Set(order)
  const cls = block ? 'ex-tiles ex-tiles-block' : 'ex-tiles'
  return (
    <>
      <div className={cls + ' ex-line'} role="group" aria-label="Твой ответ">
        {order.length === 0 && <span className="caption">Нажимай на плитки по порядку.</span>}
        {order.map((idx, pos) => (
          <button
            key={idx}
            type="button"
            className="ex-tile en"
            lang="en"
            disabled={locked}
            onClick={() => onChange(order.filter((i) => i !== idx))}
          >
            {block && <span className="ex-tile-n">{pos + 1}</span>}
            {items[idx]}
          </button>
        ))}
      </div>
      <div className={cls} role="group" aria-label={poolLabel}>
        {items.map((item, idx) =>
          placed.has(idx) ? null : (
            <button
              key={idx}
              type="button"
              className="ex-tile en"
              lang="en"
              disabled={locked}
              onClick={() => onChange([...order, idx])}
            >
              {item}
            </button>
          ),
        )}
      </div>
    </>
  )
}

function hash(s: string): number {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  return h >>> 0
}

/** Перемешивание, одинаковое при каждом показе задания; результат никогда не совпадает с исходным порядком. */
export function shuffled<T>(items: readonly T[], seed: string): T[] {
  let state = hash(seed) || 1
  const rand = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return state / 2 ** 32
  }
  const out = [...items]
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1))
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  if (out.length > 1 && out.every((x, i) => x === items[i])) out.push(out.shift() as T)
  return out
}
