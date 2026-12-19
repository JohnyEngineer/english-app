import { useCallback, useEffect, useRef, useState } from 'react'
import { levelIndex } from '../../content/levels'
import { loadAllPhrases, loadAllWords } from '../../content/loader'
import type { Exercise, Phrase, TopicUnit } from '../../content/schema'
import { db } from '../../db/db'
import { levelFor } from '../../level/material'
import { useProfile } from '../../profile'
import type { Block } from '../../session/buildDailySession'
import { AudioButton } from '../../ui/AudioButton'
import { Button } from '../../ui/Button'
import { SilentModeHint } from '../../ui/SilentModeHint'
import { ExerciseView } from '../exercises/ExerciseView'
import { useSpeaker } from '../exercises/exerciseHooks'
import { NewBlock } from '../session/NewBlock'
import { ReadingView } from '../reading/ReadingView'
import { addLabel, useAddCard } from '../reading/useAddCard'
import { Discussion } from '../speaking/Discussion'
import { SessionFourThreeTwo, SessionRetell } from '../speaking/SessionSpeaking'

type StepProps = { unit: TopicUnit; onDone: () => void }
type NewItems = Extract<Block, { kind: 'new' }>['items']

/** Шаг без материала: сказать об этом и дать закончить, чтобы тема не застревала. */
function Empty({ onDone }: { onDone: () => void }) {
  return (
    <>
      <p className="muted">Для этого шага пока нет материала.</p>
      <Button block onClick={onDone}>Готово</Button>
    </>
  )
}

/** Слова и сочетания темы: до своего уровня — быстрая сортировка, выше — знакомство (как в занятии). */
export function WordsStep({ unit, onDone }: StepProps) {
  const { profile } = useProfile()
  const [items, setItems] = useState<NewItems>()
  const [item, setItem] = useState(0)
  const [error, setError] = useState<unknown>()
  // NewBlock вызывает onStep из эффекта: функция должна быть стабильной, иначе 'done' придёт повторно
  const doneRef = useRef(onDone)
  useEffect(() => {
    doneRef.current = onDone
  })
  const onStep = useCallback((n: number | 'done') => (n === 'done' ? doneRef.current() : setItem(n)), [])

  useEffect(() => {
    let alive = true
    void (async () => {
      const [words, phrases] = await Promise.all([loadAllWords(), loadAllPhrases()])
      const wordLimit = profile ? levelIndex(levelFor('newWords', profile)) : 0
      const phraseLimit = profile ? levelIndex(levelFor('phrases', profile)) : 0
      const levels = new Map<string, number>([...words, ...phrases].map((x) => [x.id, levelIndex(x.level)]))
      const out: NewItems = []
      const seen = new Set<string>()
      const add = async (itemId: string, itemType: 'word' | 'phrase') => {
        const level = levels.get(itemId)
        if (level === undefined || seen.has(itemId)) return
        seen.add(itemId)
        if ((await db.cards.where('itemId').equals(itemId).count()) > 0) return
        out.push({ itemId, itemType, mode: level <= (itemType === 'word' ? wordLimit : phraseLimit) ? 'quickSort' : 'introduce' })
      }
      for (const id of unit.wordIds) await add(id, 'word')
      for (const id of unit.phraseIds) await add(id, 'phrase')
      // знакомства идут первыми, как в занятии
      out.sort((a, b) => Number(b.mode === 'introduce') - Number(a.mode === 'introduce'))
      if (alive) setItems(out)
    })().catch((e: unknown) => {
      if (alive) setError(e)
    })
    return () => {
      alive = false
    }
  }, [unit, profile])

  if (error) throw error
  if (!items) return <p role="status">Загрузка…</p>
  if (items.length === 0) {
    return (
      <>
        <p className="muted">Все слова и сочетания этой темы уже в карточках.</p>
        <Button block onClick={onDone}>Готово</Button>
      </>
    )
  }
  return (
    <NewBlock items={items} item={item} onStep={onStep} />
  )
}

/** Разговорные фразы с озвучкой и «В карточки». */
export function PhrasesStep({ unit, onDone }: StepProps) {
  const speak = useSpeaker()
  const { states, add } = useAddCard()
  const [phrases, setPhrases] = useState<Phrase[]>()
  const [error, setError] = useState<unknown>()
  useEffect(() => {
    let alive = true
    loadAllPhrases().then(
      (all) => {
        const byId = new Map(all.map((p) => [p.id, p]))
        if (alive) setPhrases(unit.conversationPhraseIds.map((id) => byId.get(id)).filter((p): p is Phrase => !!p))
      },
      (e: unknown) => alive && setError(e),
    )
    return () => {
      alive = false
    }
  }, [unit])
  if (error) throw error
  if (!phrases) return <p role="status">Загрузка…</p>
  if (phrases.length === 0) return <Empty onDone={onDone} />
  return (
    <>
      <ul className="unit-phrases">
        {phrases.map((p) => (
          <li key={p.id} className="unit-phrase">
            <div className="unit-phrase-text">
              <span className="en" lang="en">{p.en}</span>
              <span className="caption muted">{p.ru}</span>
            </div>
            <div className="unit-phrase-actions">
              <AudioButton label={`Послушать ${p.en}`} onPlay={() => speak(p.en)} />
              <Button
                variant="secondary"
                disabled={states[p.id] === 'adding' || states[p.id] === 'added'}
                aria-label={`${addLabel(states[p.id])}: ${p.en}`}
                onClick={() => void add(p)}
              >
                {addLabel(states[p.id])}
              </Button>
            </div>
          </li>
        ))}
      </ul>
      <SilentModeHint />
      <Button block onClick={onDone}>Готово</Button>
    </>
  )
}

/** Упражнения одно за другим; после последнего — `onDone`. */
function ExerciseRun({ exercises, onDone }: { exercises: Exercise[]; onDone: () => void }) {
  const [i, setI] = useState(0)
  return (
    <>
      <p className="caption muted">{`Задание ${i + 1} из ${exercises.length}`}</p>
      <ExerciseView exercise={exercises[i]} onDone={() => (i + 1 >= exercises.length ? onDone() : setI(i + 1))} />
    </>
  )
}

/** Тексты юнита по одному: чтение, вопросы и пересказ внутри `ReadingView`. */
export function TextsStep({ unit, onDone }: StepProps) {
  const [i, setI] = useState(0)
  if (unit.textIds.length === 0) return <Empty onDone={onDone} />
  return (
    <>
      <p className="caption muted">{`Текст ${i + 1} из ${unit.textIds.length}`}</p>
      <ReadingView
        key={unit.textIds[i]}
        textId={unit.textIds[i]}
        mode="read"
        onDone={() => (i + 1 >= unit.textIds.length ? onDone() : setI(i + 1))}
      />
    </>
  )
}

/** Говорение: фразы вслух → пересказ первого текста → 4/3/2. */
export function SpeakingStep({ unit, onDone }: StepProps) {
  const phrases = unit.speaking.phrases
  const stages = [
    ...(phrases.length ? (['phrases'] as const) : []),
    ...(unit.textIds.length ? (['retell'] as const) : []),
    'fourThreeTwo' as const,
  ]
  const [n, setN] = useState(0)
  const next = () => (n + 1 >= stages.length ? onDone() : setN(n + 1))
  switch (stages[n]) {
    case 'phrases':
      return (
        <section className="unit-step">
          <h1>Фразы вслух</h1>
          <ExerciseRun exercises={phrases} onDone={next} />
        </section>
      )
    case 'retell':
      return <SessionRetell key="retell" textId={unit.textIds[0]} onDone={next} />
    default:
      return <SessionFourThreeTwo key="432" unitId={unit.id} onDone={next} />
  }
}

export function WritingStep({ unit, onDone }: StepProps) {
  if (unit.writing.length === 0) return <Empty onDone={onDone} />
  return <ExerciseRun exercises={unit.writing} onDone={onDone} />
}

export function DiscussionStep({ unit, onDone }: StepProps) {
  if (unit.discussion.length === 0) return <Empty onDone={onDone} />
  return (
    <section className="unit-step">
      <h1>Вопросы для обсуждения</h1>
      <Discussion items={unit.discussion} refId={unit.id} onDone={onDone} />
    </section>
  )
}
