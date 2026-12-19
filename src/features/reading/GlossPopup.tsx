import { useState } from 'react'
import type { Phrase, Word } from '../../content/schema'
import { Badge } from '../../ui/Badge'
import { Button } from '../../ui/Button'
import { Card } from '../../ui/Card'
import { Sheet } from '../../ui/Sheet'
import { POS_LABEL, ruText } from '../cards/cardText'
import { WordDetails, WordHead } from '../cards/WordDetails'
import type { Gloss } from './lookup'
import { addLabel, type AddState } from './useAddCard'

type Props = {
  /** Слово, на которое нажали (как в тексте); `null` — панель закрыта. */
  surface: string | null
  gloss: Gloss | null
  /** Предложение с этим словом. */
  sentence?: { en: string; ru?: string }
  addState?: AddState
  onAdd: (item: Word | Phrase) => void
  onClose: () => void
}

/** Панель слова из текста: перевод, форма, сочетания, «В карточки» и «Подробнее». */
export function GlossPopup({ surface, gloss, sentence, addState, onAdd, onClose }: Props) {
  return (
    <Sheet open={surface !== null} onClose={onClose} label={`Слово ${surface ?? ''}`}>
      {surface !== null && (
        <GlossBody key={surface} surface={surface} gloss={gloss} sentence={sentence} addState={addState} onAdd={onAdd} />
      )}
    </Sheet>
  )
}

function GlossBody({ surface, gloss, sentence, addState, onAdd }: Omit<Props, 'onClose' | 'surface'> & { surface: string }) {
  const [more, setMore] = useState(false)
  if (!gloss) {
    return (
      <div className="gloss">
        <h2 className="en" lang="en">{surface}</h2>
        <p className="muted">Нет в словаре</p>
        <Context sentence={sentence} />
      </div>
    )
  }
  const { item } = gloss
  const isWord = 'pos' in item
  return (
    <div className="gloss">
      {more ? (
        <WordDetails item={item} silentHint={false} />
      ) : (
        <>
          <WordHead item={item} compact silentHint={false} />
          {isWord ? (
            <>
              <p className="gloss-tr">{ruText(item)}</p>
              <p className="caption muted">
                {POS_LABEL[item.pos]} <Badge tone="level">{item.level}</Badge>
              </p>
              {item.forms.length > 0 && (
                <p className="caption muted">
                  Формы: <span className="en" lang="en">{item.forms.join(', ')}</span>
                </p>
              )}
            </>
          ) : (
            <p className="gloss-tr">{item.ru}</p>
          )}
          <Context sentence={sentence} />
          {isWord && item.collocations.length > 0 && (
            <ul className="gloss-coll">
              {item.collocations.map((c) => (
                <li key={c} className="en" lang="en">{c}</li>
              ))}
            </ul>
          )}
        </>
      )}
      <div className="gloss-actions">
        <Button block disabled={addState === 'adding' || addState === 'added'} onClick={() => onAdd(item)}>
          {addLabel(addState)}
        </Button>
        {!more && (
          <Button block variant="secondary" onClick={() => setMore(true)}>
            Подробнее
          </Button>
        )}
      </div>
      {addState === 'failed' && (
        <p role="alert" className="ex-error">
          Не удалось добавить в карточки — попробуй ещё раз.
        </p>
      )}
    </div>
  )
}

function Context({ sentence }: { sentence?: { en: string; ru?: string } }) {
  if (!sentence) return null
  return (
    <Card tone="sunken" className="gloss-ctx">
      <span className="en" lang="en">{sentence.en}</span>
      {sentence.ru && <span className="muted">{sentence.ru}</span>}
    </Card>
  )
}
