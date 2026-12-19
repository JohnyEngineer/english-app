import { useState } from 'react'
import { Button } from '../../ui/Button'
import { RecordStep, type Kept } from './RecordStep'
import { MyTake } from './Take'
import './speaking.css'

type Props = { keywords: string[]; model: string; refId: string; onDone: () => void }

/** Устный пересказ: ключевые слова → запись → прослушивание → образец. */
export function Retell({ keywords, model, refId, onDone }: Props) {
  const [result, setResult] = useState<{ take: Kept | null }>()
  return (
    <div className="sp">
      {keywords.length > 0 && (
        <section className="sp-sec">
          <h2>Ключевые слова</h2>
          <p className="en" lang="en">{keywords.join(' · ')}</p>
        </section>
      )}
      {!result ? (
        <>
          <p>Перескажи вслух своими словами. Нажми «Начать запись» и говори.</p>
          <RecordStep kind="retell" refId={refId} onFinish={(take) => setResult({ take })} />
        </>
      ) : (
        <>
          <section className="sp-sec">
            <h2>Твой пересказ</h2>
            <MyTake take={result.take} label="Твой пересказ" />
          </section>
          <section className="sp-sec">
            <h2>Образец пересказа</h2>
            <p className="en" lang="en">{model}</p>
          </section>
          <Button block onClick={onDone}>Готово</Button>
        </>
      )}
    </div>
  )
}
