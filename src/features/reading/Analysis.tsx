import type { Phrase, ReadingText, Word } from '../../content/schema'
import { Button, ButtonLink } from '../../ui/Button'
import { CheckIcon } from '../../ui/icons'
import { addLabel, type AddState } from './useAddCard'

type Props = {
  text: ReadingText
  phrases: Map<string, Phrase>
  /** Названия грамматических тем по id (если индекс загрузился). */
  grammarTitles: Map<string, string>
  states: Record<string, AddState>
  onAdd: (item: Word | Phrase) => void
}

/** Разбор текста: полезные выражения (с «В карточки») и грамматические конструкции со ссылкой на тему. */
export function Analysis({ text, phrases, grammarTitles, states, onAdd }: Props) {
  const { expressions, grammar } = text.analysis
  return (
    <div className="analysis">
      {expressions.length > 0 && (
        <section className="analysis-sec">
          <h2>Выражения из текста</h2>
          <ul className="analysis-list">
            {expressions.map((e) => {
              const phrase = e.phraseId ? phrases.get(e.phraseId) : undefined
              const state = phrase ? states[phrase.id] : undefined
              return (
                <li key={e.en} className="analysis-item">
                  <p className="en analysis-en" lang="en">{e.en}</p>
                  <p>{e.ru}</p>
                  <p className="caption muted">{e.note}</p>
                  {phrase && (
                    <Button
                      variant="secondary"
                      disabled={state === 'adding' || state === 'added'}
                      onClick={() => onAdd(phrase)}
                    >
                      {state === 'added' && <CheckIcon size={18} />}
                      {addLabel(state)}
                    </Button>
                  )}
                  {state === 'failed' && (
                    <p role="alert" className="ex-error">
                      Не удалось добавить в карточки — попробуй ещё раз.
                    </p>
                  )}
                </li>
              )
            })}
          </ul>
        </section>
      )}
      {grammar.length > 0 && (
        <section className="analysis-sec">
          <h2>Грамматика в тексте</h2>
          <ul className="analysis-list">
            {grammar.map((g) => (
              <li key={g.topicId} className="analysis-item">
                <p>{g.explanation}</p>
                {g.examples.map((x) => (
                  <p key={x} className="en" lang="en">{x}</p>
                ))}
                <ButtonLink to={`/grammar/${g.topicId}`} variant="secondary">
                  Тема: {grammarTitles.get(g.topicId) ?? g.topicId}
                </ButtonLink>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}
