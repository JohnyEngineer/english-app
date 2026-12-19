import { useEffect, useMemo, useRef, useState } from 'react'
import { loadAllPhrases, loadAllWords, loadIndex, loadText } from '../../content/loader'
import type { Exercise, ReadingText } from '../../content/schema'
import { db } from '../../db/db'
import { Badge } from '../../ui/Badge'
import { Button } from '../../ui/Button'
import { IconButton } from '../../ui/IconButton'
import { PauseIcon, PlayIcon } from '../../ui/icons'
import { SegmentedControl } from '../../ui/SegmentedControl'
import { SilentModeHint } from '../../ui/SilentModeHint'
import { ExerciseView } from '../exercises/ExerciseView'
import { Retell as SpokenRetell } from '../speaking/Retell'
import { Analysis } from './Analysis'
import { GlossPopup } from './GlossPopup'
import { buildLexicon, lookupGloss, type Lexicon } from './lookup'
import { TextBody, type Tap } from './TextBody'
import { useScrollTop } from '../../ui/useScrollTop'
import { useAddCard } from './useAddCard'
import { usePlayback, type Rate } from './usePlayback'
import './reading.css'

type Stage = 'listen' | 'text' | 'analysis' | 'questions' | 'retell'

type Props = { textId: string; mode: 'read' | 'listen'; onDone: () => void }

type Loaded = { text: ReadingText; lex: Lexicon; grammarTitles: Map<string, string> }

const RATES = [
  { value: 0.75, label: '0.75×' },
  { value: 1, label: '1×' },
  { value: 1.25, label: '1.25×' },
] as const

/**
 * Текст целиком: чтение со словарём по нажатию и озвучкой по предложениям, затем разбор, вопросы
 * и пересказ. В режиме `listen` текст скрыт, пока не отвечены вопросы. В конце пишет прогресс
 * `text:<id>` и вызывает `onDone`.
 */
export function ReadingView({ textId, mode, onDone }: Props) {
  const [data, setData] = useState<Loaded>()
  const [error, setError] = useState<unknown>()

  useEffect(() => {
    let alive = true
    void (async () => {
      const text = await loadText(textId)
      // словарь и названия тем — необязательны: без них текст всё равно читается
      const [words, phrases, index] = await Promise.all([
        loadAllWords().catch(() => []),
        loadAllPhrases().catch(() => []),
        loadIndex().catch(() => undefined),
      ])
      if (alive) {
        setData({
          text,
          lex: buildLexicon(words, phrases),
          grammarTitles: new Map(index?.grammar.map((g) => [g.id, g.title])),
        })
      }
    })().catch((e: unknown) => {
      if (alive) setError(e)
    })
    return () => {
      alive = false
    }
  }, [textId])

  if (error) throw error
  if (!data) return <p role="status">Загрузка…</p>
  return <Reader key={textId} {...data} mode={mode} onDone={onDone} />
}

function stagesFor(mode: 'read' | 'listen', text: ReadingText): Stage[] {
  const hasAnalysis = text.analysis.expressions.length > 0 || text.analysis.grammar.length > 0
  const hasQuestions = text.questions.length > 0
  const all: Stage[] = mode === 'listen' ? ['listen', 'questions', 'text', 'analysis', 'retell'] : ['text', 'analysis', 'questions', 'retell']
  return all.filter((s) => (s === 'analysis' ? hasAnalysis : s === 'questions' ? hasQuestions : true))
}

function Reader({ text, lex, grammarTitles, mode, onDone }: Loaded & Pick<Props, 'mode' | 'onDone'>) {
  const stages = useMemo(() => stagesFor(mode, text), [mode, text])
  const [stage, setStage] = useState(0)
  const name = stages[stage]
  useScrollTop(stage)
  const next = () => setStage((s) => Math.min(s + 1, stages.length - 1))
  const { states, add } = useAddCard()
  const [saveFailed, setSaveFailed] = useState(false)
  const finishing = useRef(false)

  const finish = async () => {
    if (finishing.current) return
    finishing.current = true
    setSaveFailed(false)
    try {
      await db.progress.put({ key: `text:${text.id}`, value: true, at: Date.now() })
    } catch {
      finishing.current = false
      setSaveFailed(true)
      return
    }
    onDone()
  }

  const heading = name === 'listen' ? 'Аудирование' : text.title
  return (
    <section className="rd">
      <header className="rd-head">
        <h1 className={name === 'listen' ? undefined : 'en'} lang={name === 'listen' ? undefined : 'en'}>{heading}</h1>
        {name !== 'listen' && <Badge tone="level">{text.level}</Badge>}
      </header>
      {(name === 'listen' || name === 'text') && (
        <TextStage text={text} lex={lex} hidden={name === 'listen'} states={states} add={add} onNext={next} hasQuestions={stages.includes('questions')} />
      )}
      {name === 'analysis' && (
        <>
          <Analysis text={text} phrases={lex.phrases} grammarTitles={grammarTitles} states={states} onAdd={(i) => void add(i)} />
          <Button block onClick={next}>Дальше</Button>
        </>
      )}
      {name === 'questions' && <Questions questions={text.questions} onDone={next} />}
      {name === 'retell' && <Retell text={text} mode={mode} onFinish={() => void finish()} />}
      {saveFailed && (
        <p role="alert" className="ex-error">
          Не удалось сохранить прогресс — попробуй ещё раз.
        </p>
      )}
    </section>
  )
}

type TextStageProps = {
  text: ReadingText
  lex: Lexicon
  hidden: boolean
  hasQuestions: boolean
  states: ReturnType<typeof useAddCard>['states']
  add: ReturnType<typeof useAddCard>['add']
  onNext: () => void
}

function TextStage({ text, lex, hidden, hasQuestions, states, add, onNext }: TextStageProps) {
  const pb = usePlayback(text.sentences)
  const [tapped, setTapped] = useState<(Tap & { surface: string }) | null>(null)
  const [translate, setTranslate] = useState(false)

  const gloss = tapped ? lookupGloss(text, tapped.sentence, tapped.word, lex) : null
  const sentence = tapped ? text.sentences[tapped.sentence] : undefined
  const shown = pb.current >= 0 ? text.sentences[pb.current] : undefined
  const n = text.sentences.length

  return (
    <>
      <div className="rd-tools">
        <div className="rd-player">
          <IconButton
            tone="solid"
            size="lg"
            label={pb.playing ? 'Пауза' : 'Слушать'}
            icon={pb.playing ? <PauseIcon /> : <PlayIcon />}
            onClick={pb.toggle}
          />
          <SegmentedControl<Rate> label="Скорость озвучки" options={RATES} value={pb.rate} onChange={pb.changeRate} />
          <span className="rd-count caption" role="img" aria-label={`Предложение ${Math.max(pb.current + 1, 0)} из ${n}`}>
            {Math.max(pb.current + 1, 0)} / {n}
          </span>
        </div>
        <SilentModeHint />
        {pb.failed && (
          <p role="alert" className="ex-error">
            Озвучка не сработала — текст можно читать и без неё.
          </p>
        )}
      </div>
      {hidden ? (
        <Button block onClick={onNext}>{hasQuestions ? 'К вопросам' : 'Показать текст'}</Button>
      ) : (
        <>
          <Button variant="secondary" aria-pressed={translate} onClick={() => setTranslate((t) => !t)}>
            {translate ? 'Скрыть перевод' : 'Показать перевод'}
          </Button>
          {translate && (
            <p className="rd-tr" aria-live="polite">
              {(tapped ? sentence : shown)?.ru ?? 'Выбери слово или включи озвучку: перевод появится здесь.'}
            </p>
          )}
          <TextBody
            sentences={text.sentences}
            current={tapped ? tapped.sentence : pb.current}
            tapped={tapped}
            onTap={(t, surface) => {
              setTapped({ ...t, surface })
              pb.setCurrent(t.sentence)
            }}
          />
          <GlossPopup
            surface={tapped?.surface ?? null}
            gloss={gloss}
            sentence={sentence}
            addState={gloss ? states[gloss.item.id] : undefined}
            onAdd={(i) => void add(i)}
            onClose={() => setTapped(null)}
          />
          <Button block onClick={onNext}>Дальше</Button>
        </>
      )}
    </>
  )
}

function Questions({ questions, onDone }: { questions: Exercise[]; onDone: () => void }) {
  const [i, setI] = useState(0)
  const q = questions[i]
  return (
    <div className="rd-q">
      <p className="caption muted">Вопрос {i + 1} из {questions.length}</p>
      <ExerciseView
        key={q.id}
        exercise={q}
        onDone={() => (i + 1 < questions.length ? setI(i + 1) : onDone())}
      />
    </div>
  )
}

function Retell({ text, mode, onFinish }: { text: ReadingText; mode: 'read' | 'listen'; onFinish: () => void }) {
  const [how, setHow] = useState<'spoken' | 'written'>('spoken')
  const exercise: Exercise = {
    id: `retell-${text.id}`,
    type: 'selfCheck',
    level: text.level,
    skill: mode === 'listen' ? 'listening' : 'reading',
    ruleKey: `retell-${text.id}`,
    prompt: '',
    status: 'reviewed',
    task: 'Перескажи текст своими словами по-английски.',
    model: text.retell.model,
    checklist: text.retell.keywords.map((k) => `В пересказе есть: ${k}`),
  }
  return (
    <div className="rd-retell">
      <h2>Пересказ</h2>
      <SegmentedControl
        label="Как пересказывать"
        options={[
          { value: 'spoken', label: 'Вслух' },
          { value: 'written', label: 'Письменно' },
        ]}
        value={how}
        onChange={setHow}
      />
      {how === 'spoken' ? <SpokenRetell keywords={text.retell.keywords} model={text.retell.model} refId={text.id} onDone={onFinish} /> : <ExerciseView exercise={exercise} persist={false} onDone={onFinish} />}
      <Button variant="ghost" block onClick={onFinish}>Пропустить пересказ</Button>
    </div>
  )
}
