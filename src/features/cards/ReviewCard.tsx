import { useMemo, useRef, useState, type FormEvent } from 'react'
import { checkAnswer } from '../../check/checkAnswer'
import type { CardRow } from '../../db/db'
import { db } from '../../db/db'
import { applyCardReview, setKnown } from '../../srs/cards'
import { gradeFromCheck } from '../../srs/grade'
import type { Rating } from '../../srs/scheduler'
import { Button } from '../../ui/Button'
import { RatingButtons } from '../../ui/RatingButtons'
import { ResultPanel } from '../../ui/ResultPanel'
import { useScrollTop } from '../../ui/useScrollTop'
import { checkVerdict, type Verdict } from '../exercises/verdict'
import { SpeechAnswer } from '../exercises/types/SpeechAnswer'
import { TextAnswer } from '../exercises/types/TextAnswer'
import '../exercises/exercises.css'
import { collocationGap, ratingHints, ruText, type Item } from './cardText'
import { useAnswer } from './useAnswer'
import { WordDetails, WordHead } from './WordDetails'
import './cards.css'

type Props = {
  card: CardRow
  item: Item
  /**
   * Вызывается один раз, после записи оценки в базу. «Знаю отлично» отдаёт 4 и `{ known: true }`:
   * карточки элемента приостановлены, оценка не записывается.
   */
  onDone: (rating: Rating, info?: { known?: true }) => void
}

type Opts = { save?: boolean; candidate?: string }
type Pending = { rating: Rating; known: boolean; opts?: Opts }

/** Одна карточка повторения: узнавание, вспоминание, речь или сочетание. */
export function ReviewCard(props: Props) {
  // key: при смене карточки состояние предыдущей не переносится
  return <CardBody key={props.card.id} {...props} />
}

/** Запись оценки (или «знаю отлично») перед onDone; при сбое — повтор или переход без записи. */
function useFinish({ card, item, onDone }: Props) {
  const done = useRef(false)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState<Pending>()

  const finish = async (p: Pending, opts: Opts = p.opts ?? {}) => {
    // защёлка: двойной тап не записывает оценку дважды
    if (done.current) return
    done.current = true
    setBusy(true)
    setFailed(undefined)
    if (opts.save !== false) {
      try {
        if (p.known) await setKnown(db, card.itemId, true)
        else await applyCardReview(db, card.id, p.rating, new Date(), item)
      } catch {
        done.current = false
        setBusy(false)
        setFailed({ ...p, opts })
        return
      }
      if (opts.candidate !== undefined) {
        // ответ, который ученик считает верным, — на проверку материала; сбой тут не критичен
        await db.reports
          .add({ kind: 'acceptedCandidate', itemId: item.id, text: opts.candidate, at: Date.now() })
          .catch(() => {})
      }
    }
    if (p.known) onDone(p.rating, { known: true })
    else onDone(p.rating)
  }
  return { finish, busy, failed }
}

type Finish = ReturnType<typeof useFinish>

function SaveFailed({ fin }: { fin: Finish }) {
  if (!fin.failed) return null
  const p = fin.failed
  return (
    <>
      <p role="alert" className="ex-error">
        Не удалось сохранить оценку — нажми «Повторить» или продолжи без сохранения.
      </p>
      <Button block autoFocus disabled={fin.busy} onClick={() => void fin.finish(p)}>
        Повторить
      </Button>
      <Button block variant="secondary" disabled={fin.busy} onClick={() => void fin.finish(p, { save: false })}>
        Дальше без сохранения
      </Button>
    </>
  )
}

function CardBody(props: Props) {
  useScrollTop(props.card.id)
  return props.card.kind === 'recognize' ? <Recognize {...props} /> : <Production {...props} />
}

function Recognize(props: Props) {
  const { card, item } = props
  const fin = useFinish(props)
  const [shown, setShown] = useState(false)
  const hints = useMemo(() => ratingHints(card.fsrs, new Date()), [card.fsrs])

  if (!shown) {
    return (
      <div className="rc">
        <WordHead item={item} compact />
        <Button block onClick={() => setShown(true)}>
          Показать
        </Button>
      </div>
    )
  }
  return (
    <div className="rc">
      <WordDetails item={item} silentHint={false} />
      <div className="rc-dock">
        <div className="rc-rate">
          {fin.failed ? (
            <SaveFailed fin={fin} />
          ) : (
            <>
              <Button variant="ghost" block disabled={fin.busy} onClick={() => void fin.finish({ rating: 4, known: true })}>
                Знаю отлично
              </Button>
              <RatingButtons
                hints={hints}
                disabled={fin.busy}
                onRate={(rating) => void fin.finish({ rating, known: false })}
              />
            </>
          )}
        </div>
      </div>
    </div>
  )
}

function Production(props: Props) {
  const { card, item } = props
  const fin = useFinish(props)
  const speak = card.kind === 'speak'
  // сочетание без подходящего слова в материале показывается как обычное вспоминание
  const gap = card.kind === 'collocation' ? collocationGap(item, card.fsrs.reps) : undefined
  const accepted = [gap ? gap.answer : item.en]
  const [typed, setTyped] = useState('')
  const { verdict, api, elapsedMs } = useAnswer()

  const check = (e: FormEvent) => {
    e.preventDefault()
    if (verdict || typed.trim() === '') return
    const r = checkAnswer(typed, accepted, { spelling: true })
    api.submit(
      checkVerdict(r, typed, gap ? { correct: () => <>{gap.text.replace('___', gap.answer)}</> } : {}),
    )
  }

  // речь: опечатка допустима; письмо: орфография считается ошибкой
  const rating = (v: Verdict): Rating => gradeFromCheck(v.outcome, elapsedMs(), { spelling: !speak })
  const offerOverride =
    verdict && !verdict.noOverride && (verdict.outcome === 'wrong' || verdict.outcome === 'almost')

  return (
    <div className="rc">
      <div className="rc-front">
        <p className="ex-prompt">
          {gap ? 'Вставь пропущенное слово.' : speak ? 'Скажи по-английски.' : 'Напиши по-английски.'}
        </p>
        {gap && <p className="rc-gap en" lang="en">{gap.text}</p>}
        <p className={gap ? 'caption' : 'ex-ru'} lang="ru">{ruText(item)}</p>
        {speak ? (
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
        {verdict?.mine && <div className="ex-mine">{verdict.mine}</div>}
      </div>
      {verdict && (
        <>
          <WordDetails item={item} />
          <div className="rc-dock">
            <ResultPanel outcome={verdict.outcome} note={verdict.note} correct={verdict.correct}>
              {fin.failed ? (
                <SaveFailed fin={fin} />
              ) : (
                <div className="rc-actions">
                  <Button
                    block
                    autoFocus
                    disabled={fin.busy}
                    onClick={() => void fin.finish({ rating: rating(verdict), known: false })}
                  >
                    Дальше
                  </Button>
                  {offerOverride && (
                    <Button
                      block
                      variant="secondary"
                      disabled={fin.busy}
                      onClick={() => void fin.finish({ rating: 3, known: false }, { candidate: verdict.answer })}
                    >
                      Мой ответ тоже верный
                    </Button>
                  )}
                  <Button
                    block
                    variant="ghost"
                    disabled={fin.busy}
                    onClick={() => void fin.finish({ rating: 4, known: true })}
                  >
                    Знаю отлично
                  </Button>
                </div>
              )}
            </ResultPanel>
          </div>
        </>
      )}
    </div>
  )
}
