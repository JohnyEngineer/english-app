import { Fragment } from 'react'
import type { Phrase, Register, Word } from '../../content/schema'
import { AudioButton } from '../../ui/AudioButton'
import { Badge } from '../../ui/Badge'
import { ArrowIcon, CheckIcon } from '../../ui/icons'
import { SilentModeHint } from '../../ui/SilentModeHint'
import { useSpeaker } from '../exercises/exerciseHooks'
import { POS_LABEL, ruText, type Item } from './cardText'
import './cards.css'

const REGISTER_LABEL: Record<Register, string> = {
  informal: 'разговорное',
  neutral: 'нейтральное',
  formal: 'официальное',
}

const PHRASE_KIND_LABEL: Record<Phrase['kind'], string> = {
  collocation: 'сочетание',
  verbPreposition: 'глагол + предлог',
  adjPreposition: 'прил. + предлог',
  verbAdverb: 'глагол + наречие',
  formula: 'формула',
  pitfall: 'частая ошибка',
}

type HeadProps = {
  item: Item
  /** Только слово и озвучка (лицо карточки «узнавание»): без перевода и пометок. */
  compact?: boolean
  silentHint?: boolean
}

/** Слово, озвучка и пометки. */
export function WordHead({ item, compact, silentHint = true }: HeadProps) {
  const speak = useSpeaker()
  const isWord = 'pos' in item
  return (
    <div className="wd-head">
      <div className="wd-line">
        <h2 className="wd-word en" lang="en">{item.en}</h2>
        <AudioButton label={`Послушать ${item.en}`} onPlay={() => speak(item.en)} />
      </div>
      {isWord && (
        <div className="wd-meta">
          <span className="wd-ipa en">{item.ipa}</span>
          {!compact && (
            <>
              <span className="muted">{POS_LABEL[item.pos]}</span>
              <Badge tone="level">{item.level}</Badge>
              <Badge>{REGISTER_LABEL[item.register]}</Badge>
              {item.variant === 'UK' && <Badge>британское</Badge>}
            </>
          )}
        </div>
      )}
      {!isWord && !compact && (
        <div className="wd-meta">
          <Badge tone="level">{item.level}</Badge>
          <Badge>{PHRASE_KIND_LABEL[item.kind]}</Badge>
        </div>
      )}
      {/* под пометками, чтобы не разрывать слово и транскрипцию */}
      {silentHint && <SilentModeHint />}
    </div>
  )
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="wd-sec">
      <h3 className="wd-sec-h">{title}</h3>
      {children}
    </section>
  )
}

function Example({ en, ru }: { en: string; ru: string }) {
  return (
    <p className="wd-ex">
      <span className="en" lang="en">{en}</span>
      <span className="wd-ex-ru">{ru}</span>
    </p>
  )
}

function Translation({ word }: { word: Word }) {
  const withSense = word.ru.some((r) => r.sense)
  if (!withSense) return <p className="wd-tr">{ruText(word)}</p>
  return (
    <ul className="wd-tr-list">
      {word.ru.map((r) => (
        <li key={r.tr} className="wd-tr">
          {r.tr}
          {r.sense && <span className="wd-sense"> ({r.sense})</span>}
        </li>
      ))}
    </ul>
  )
}

/** Всё о слове или фразе: перевод, сочетания, примеры, семья, формы, частая ошибка. */
export function WordDetails({ item, silentHint }: { item: Item; silentHint?: boolean }) {
  if (!('pos' in item)) {
    return (
      <article className="wd">
        <WordHead item={item} silentHint={silentHint} />
        <p className="wd-tr">{item.ru}</p>
        <Section title="Пример">
          <Example {...item.example} />
        </Section>
        {item.wrong && (
          <Section title="Частая ошибка">
            <p className="wd-pitfall">
              <s className="en" lang="en">{item.wrong}</s>
              <span className="wd-pitfall-ok">
                <CheckIcon size={16} />
                <span className="en" lang="en">{item.en}</span>
              </span>
            </p>
          </Section>
        )}
      </article>
    )
  }
  const chain = [{ en: item.en, pos: item.pos }, ...item.family]
  return (
    <article className="wd">
      <WordHead item={item} silentHint={silentHint} />
      <Translation word={item} />
      {item.collocations.length > 0 && (
        <Section title="Частые сочетания">
          <ul className="wd-coll">
            {item.collocations.map((c) => (
              <li key={c} className="en" lang="en">{c}</li>
            ))}
          </ul>
        </Section>
      )}
      <Section title="Примеры">
        {item.examples.map((e) => (
          <Example key={e.en} {...e} />
        ))}
      </Section>
      {item.family.length > 0 && (
        <Section title="Семья слова">
          <div className="wd-family">
            {chain.map((f, i) => (
              <Fragment key={f.en}>
                {i > 0 && <ArrowIcon size={16} className="wd-arrow" />}
                <div>
                  <span className="en" lang="en">{f.en}</span>
                  <span className="caption">{POS_LABEL[f.pos]}</span>
                </div>
              </Fragment>
            ))}
          </div>
        </Section>
      )}
      {item.forms.length > 0 && (
        <p className="wd-forms caption">
          Формы: <span className="en" lang="en">{item.forms.join(', ')}</span>
        </p>
      )}
      {item.pitfall && (
        <Section title="Частая ошибка">
          <p className="wd-pitfall">{item.pitfall}</p>
        </Section>
      )}
    </article>
  )
}
