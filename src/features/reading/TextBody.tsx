import { Fragment } from 'react'
import type { ReadingText } from '../../content/schema'
import { splitSentence } from './lookup'

export type Tap = { sentence: number; word: number }

type Props = {
  sentences: ReadingText['sentences']
  /** Подсвеченное предложение (звучит сейчас или выбрано). */
  current: number
  tapped: Tap | null
  onTap: (t: Tap, surface: string) => void
}

/** Текст по абзацам: каждое слово — кнопка; у реплик диалога подписан говорящий. */
export function TextBody({ sentences, current, tapped, onTap }: Props) {
  const paras: number[] = []
  for (const s of sentences) if (!paras.includes(s.para)) paras.push(s.para)
  return (
    <div className="reading-text" lang="en">
      {paras.map((para) => (
        <p key={para}>
          {sentences.map((s, si) => {
            if (s.para !== para) return null
            const speaker = s.speaker && s.speaker !== sentences[si - 1]?.speaker ? s.speaker : null
            let wi = -1
            return (
              <Fragment key={si}>
                {speaker && <strong className="rd-speaker">{speaker}: </strong>}
                <span className={si === current ? 'rd-now' : undefined}>
                  {splitSentence(s.en).map((part, pi) => {
                    if (!part.word) return part.text
                    wi++
                    const idx = wi
                    const on = tapped?.sentence === si && tapped.word === idx
                    return (
                      <button
                        key={pi}
                        type="button"
                        className={on ? 'rd-word rd-word-on' : 'rd-word'}
                        onClick={() => onTap({ sentence: si, word: idx }, part.text)}
                      >
                        {part.text}
                      </button>
                    )
                  })}
                </span>{' '}
              </Fragment>
            )
          })}
        </p>
      ))}
    </div>
  )
}
