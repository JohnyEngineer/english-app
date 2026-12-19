import { Fragment, useState, type ReactNode } from 'react'
import { Button } from '../../ui/Button'
import { Mark } from '../../ui/DiffText'
import { CardPhrases } from './CardPhrases'
import { RecordStep, type Kept } from './RecordStep'
import { MyTake } from './Take'
import './speaking.css'

type Item = { q: string; model: string; highlights: string[] }
type Props = { items: Item[]; refId: string; onDone: () => void }

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** Образец ответа, в котором выделены полезные выражения (`highlights`). */
export function Highlighted({ text, highlights }: { text: string; highlights: string[] }): ReactNode {
  const list = highlights.filter(Boolean)
  if (!list.length) return text
  const re = new RegExp(`(${list.map(escape).sort((a, b) => b.length - a.length).join('|')})`, 'gi')
  return text.split(re).map((part, i) => (i % 2 === 1 ? <Mark key={i}>{part}</Mark> : <Fragment key={i}>{part}</Fragment>))
}

/** Вопросы для разговора: вопрос → запись → прослушивание → образец с выделенными выражениями → «В карточки». */
export function Discussion({ items, refId, onDone }: Props) {
  const [i, setI] = useState(0)
  const [result, setResult] = useState<{ take: Kept | null }>()
  const item = items[i]
  if (!item) return null
  const last = i + 1 === items.length
  const next = () => {
    if (last) return onDone()
    setResult(undefined)
    setI(i + 1)
  }
  return (
    <div className="sp">
      <p className="caption muted">Вопрос {i + 1} из {items.length}</p>
      <p className="en sp-q" lang="en">{item.q}</p>
      {!result ? (
        <>
          <p>Ответь вслух. Нажми «Начать запись» и говори.</p>
          <RecordStep key={i} kind="discussion" refId={`${refId}:${i + 1}`} onFinish={(take) => setResult({ take })} />
        </>
      ) : (
        <>
          <section className="sp-sec">
            <h2>Твой ответ</h2>
            <MyTake take={result.take} label="Твой ответ" />
          </section>
          <section className="sp-sec">
            <h2>Образец ответа</h2>
            <p className="en" lang="en"><Highlighted text={item.model} highlights={item.highlights} /></p>
          </section>
          {item.highlights.length > 0 && (
            <section className="sp-sec">
              <h2>Полезные выражения</h2>
              <CardPhrases phrases={item.highlights} />
            </section>
          )}
          <Button block onClick={next}>{last ? 'Готово' : 'Дальше'}</Button>
        </>
      )}
    </div>
  )
}
