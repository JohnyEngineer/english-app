import { useRef, useState, type FormEvent } from 'react'
import { checkAnswer } from '../../check/checkAnswer'
import { db } from '../../db/db'
import { isAsrSupported } from '../../speech/asr'
import { applyQuickSort } from '../../srs/cards'
import { Button } from '../../ui/Button'
import { ProgressBar } from '../../ui/ProgressBar'
import { ResultPanel } from '../../ui/ResultPanel'
import { checkVerdict, type Verdict } from '../exercises/verdict'
import { SpeechAnswer } from '../exercises/types/SpeechAnswer'
import { TextAnswer } from '../exercises/types/TextAnswer'
import '../exercises/exercises.css'
import { itemTypeOf, ruText, type Item } from './cardText'
import { useAnswer } from './useAnswer'
import './cards.css'

type Props = {
  items: Item[]
  /** После последнего слова. Оценки к этому моменту уже записаны. */
  onDone: () => void
}

/** Быстрая сортировка: русское слово → английское текстом или голосом; каждый ответ сразу пишется в карточки. */
export function QuickSort({ items, onDone }: Props) {
  const [index, setIndex] = useState(0)
  if (items.length === 0) return <p>Нет слов для сортировки.</p>
  const next = () => (index + 1 >= items.length ? onDone() : setIndex(index + 1))
  return (
    <div className="rc">
      <p className="caption">{`Слово ${index + 1} из ${items.length}`}</p>
      <ProgressBar value={index} max={items.length} label="Прогресс сортировки" />
      <QuickItem key={items[index].id} item={items[index]} onNext={next} />
    </div>
  )
}

function QuickItem({ item, onNext }: { item: Item; onNext: () => void }) {
  const [mode, setMode] = useState<'type' | 'voice'>('type')
  const [typed, setTyped] = useState('')
  const [saveFailed, setSaveFailed] = useState(false)
  const [last, setLast] = useState<{ correct: boolean; elapsedMs: number }>()

  // «Дальше» ждёт запись, чтобы следующее слово не обогнало её
  const saving = useRef<Promise<void>>(Promise.resolve())
  const save = (r: { correct: boolean; elapsedMs: number }) => {
    setSaveFailed(false)
    saving.current = applyQuickSort(db, item, itemTypeOf(item), r, new Date()).catch(() => setSaveFailed(true))
    return saving.current
  }
  const proceed = async () => {
    await saving.current
    onNext()
  }
  const { verdict, api } = useAnswer((v, elapsedMs) => {
    const r = { correct: v.outcome === 'correct', elapsedMs }
    setLast(r)
    void save(r)
  })

  const accepted = [item.en]
  const check = (e: FormEvent) => {
    e.preventDefault()
    if (verdict || typed.trim() === '') return
    api.submit(checkVerdict(checkAnswer(typed, accepted, { spelling: true }), typed))
  }
  const dontKnow = () => {
    const v: Verdict = { outcome: 'wrong', answer: '', correct: item.en, noOverride: true }
    api.submit(v)
  }

  return (
    <>
      <div className="rc-front">
        <p className="ex-prompt">Напиши или скажи по-английски.</p>
        <p className="ex-ru" lang="ru">{ruText(item)}</p>
        {mode === 'voice' ? (
          <SpeechAnswer accepted={accepted} api={api} />
        ) : (
          <form className="ex-body" onSubmit={check}>
            <TextAnswer value={typed} onChange={setTyped} locked={api.locked} autoFocus />
            {!verdict && (
              <Button type="submit" block disabled={typed.trim() === ''}>
                Проверить
              </Button>
            )}
          </form>
        )}
        {!verdict && (
          <>
            {mode === 'type' && isAsrSupported() && (
              <Button block variant="secondary" onClick={() => setMode('voice')}>
                Ответить голосом
              </Button>
            )}
            {mode === 'voice' && (
              <Button block variant="secondary" onClick={() => setMode('type')}>
                Ответить текстом
              </Button>
            )}
            <Button block variant="ghost" onClick={dontKnow}>
              Не знаю
            </Button>
          </>
        )}
        {verdict?.mine && <div className="ex-mine">{verdict.mine}</div>}
      </div>
      {verdict && (
        <div className="rc-dock">
          <ResultPanel outcome={verdict.outcome} note={verdict.note} correct={verdict.outcome === 'correct' ? undefined : (verdict.correct ?? item.en)}>
            {saveFailed && last ? (
              <>
                <p role="alert" className="ex-error">
                  Не удалось сохранить ответ — нажми «Повторить» или продолжи без сохранения.
                </p>
                <Button block autoFocus onClick={() => void save(last)}>
                  Повторить
                </Button>
                <Button block variant="secondary" onClick={onNext}>
                  Дальше без сохранения
                </Button>
              </>
            ) : (
              <Button block autoFocus onClick={() => void proceed()}>
                Дальше
              </Button>
            )}
          </ResultPanel>
        </div>
      )}
    </>
  )
}
