import { useCallback, useEffect, useRef, useState } from 'react'
import { useParams } from 'react-router-dom'
import { loadGrammar, loadIndex } from '../../content/loader'
import type { ContentIndex, GrammarTopic } from '../../content/schema'
import { grammarStatus } from '../../level/grammarStatus'
import { useProfile } from '../../profile'
import { AudioButton } from '../../ui/AudioButton'
import { Badge } from '../../ui/Badge'
import { Button } from '../../ui/Button'
import { Card } from '../../ui/Card'
import { ListGroup, ListRow } from '../../ui/List'
import { SilentModeHint } from '../../ui/SilentModeHint'
import { TopBar } from '../../ui/TopBar'
import { ExerciseView, type ExerciseDoneResult } from '../exercises/ExerciseView'
import { useSpeaker } from '../exercises/exerciseHooks'
import { readGrammarProgress, type GrammarProgress } from './readProgress'
import './grammar.css'

const isRu = (s: string) => /[А-Яа-яЁё]/.test(s)
const isCorrect = (o: ExerciseDoneResult['outcome']) => o === 'correct' || o === 'typo' || o === 'override'

/** Экран темы: объяснение, таблица, примеры с озвучкой, частые ошибки, связанные темы, упражнения подряд. */
export function GrammarTopicScreen() {
  const { id = '' } = useParams()
  const { profile } = useProfile()
  const speak = useSpeaker()
  const [topic, setTopic] = useState<GrammarTopic>()
  const [index, setIndex] = useState<ContentIndex>()
  const [progress, setProgress] = useState<GrammarProgress>({ answers: [], mistakes: [] })
  const [error, setError] = useState<unknown>()
  // null — тема; число — номер текущего задания; 'summary' — итоги
  const [drill, setDrill] = useState<number | 'summary' | null>(null)
  const [right, setRight] = useState(0)

  const alive = useRef(true)
  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
    }
  }, [])
  const refresh = useCallback(async () => {
    const p = await readGrammarProgress()
    if (alive.current) setProgress(p)
  }, [])

  useEffect(() => {
    let alive = true
    setTopic(undefined)
    setError(undefined)
    setDrill(null)
    void Promise.all([loadGrammar(id), loadIndex(), readGrammarProgress()])
      .then(([t, i, p]) => {
        if (!alive) return
        setTopic(t)
        setIndex(i)
        setProgress(p)
      })
      .catch((e: unknown) => {
        if (alive) setError(e)
      })
    return () => {
      alive = false
    }
  }, [id])

  if (error) throw error
  if (!topic || !index) return <p role="status">Загрузка…</p>

  const status = grammarStatus(topic.id, progress.answers, progress.mistakes, profile?.weakGrammar ?? [], profile?.lastTestAt ?? 0)
  const total = topic.exercises.length

  if (drill !== null) {
    const closeDrill = () => {
      setDrill(null)
      void refresh()
    }
    if (drill === 'summary') {
      return (
        <div className="grammar">
          <TopBar title={topic.title} />
          <Card>
            <h2>Упражнения пройдены</h2>
            <p>{`Верно: ${right} из ${total}`}</p>
          </Card>
          <Button block onClick={() => { setRight(0); setDrill(0) }}>Ещё раз</Button>
          <Button block variant="secondary" onClick={closeDrill}>К теме</Button>
        </div>
      )
    }
    const exercise = topic.exercises[drill]
    const done = (r: ExerciseDoneResult) => {
      if (isCorrect(r.outcome)) setRight((n) => n + 1)
      if (drill + 1 >= total) {
        void refresh()
        setDrill('summary')
      } else setDrill(drill + 1)
    }
    return (
      <div className="grammar">
        <TopBar title={topic.title} onClose={closeDrill} closeLabel="Закрыть упражнения" />
        <p className="caption muted">{`Задание ${drill + 1} из ${total}`}</p>
        <ExerciseView exercise={exercise} onDone={done} />
      </div>
    )
  }

  const paragraphs = topic.explanation.split('\n').filter((p) => p.trim() !== '')
  const related = topic.related
    .map((rid) => index.grammar.find((g) => g.id === rid))
    .filter((g): g is NonNullable<typeof g> => g !== undefined)

  return (
    <div className="grammar">
      <TopBar backTo="/grammar" backLabel="К списку тем" />
      <header className="grammar-head">
        <h1>{topic.title}</h1>
        <div className="grammar-badges">
          <Badge tone="level">{topic.level}</Badge>
          <Badge tone={status} />
        </div>
      </header>

      <section aria-labelledby="g-expl" className="grammar-section">
        <h2 id="g-expl">Объяснение</h2>
        {paragraphs.map((p, i) => (
          <p key={i}>{p}</p>
        ))}
      </section>

      {topic.table && (
        <div className="grammar-table-wrap">
          <table className="grammar-table">
            <thead>
              <tr>
                {topic.table.head.map((h, i) => (
                  <th key={i} scope="col" className={isRu(h) ? undefined : 'en'} lang={isRu(h) ? undefined : 'en'}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {topic.table.rows.map((row, r) => (
                <tr key={r}>
                  {row.map((cell, c) =>
                    isRu(cell) ? (
                      <td key={c}><span>{cell}</span></td>
                    ) : (
                      <td key={c}><span className="en" lang="en">{cell}</span></td>
                    ),
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {topic.examples.length > 0 && (
        <section aria-labelledby="g-ex" className="grammar-section">
          <h2 id="g-ex">Примеры</h2>
          <ul className="grammar-examples">
            {topic.examples.map((ex, i) => (
              <li key={i} className="grammar-example">
                <div>
                  <span className="en grammar-en" lang="en">{ex.en}</span>
                  <span className="caption muted grammar-ru">{ex.ru}</span>
                </div>
                <AudioButton label={`Послушать ${ex.en}`} onPlay={() => speak(ex.en)} />
              </li>
            ))}
          </ul>
          <SilentModeHint />
        </section>
      )}

      {topic.pitfalls.length > 0 && (
        <section aria-labelledby="g-pit" className="grammar-section">
          <h2 id="g-pit">Частые ошибки</h2>
          <ul className="grammar-pitfalls">
            {topic.pitfalls.map((p, i) => (
              <li key={i}>{p}</li>
            ))}
          </ul>
        </section>
      )}

      {related.length > 0 && (
        <section className="grammar-section">
          <h2>Связанные темы</h2>
          <ListGroup label="Связанные темы">
            {related.map((g) => (
              <ListRow key={g.id} to={`/grammar/${g.id}`} label={g.title} value={<Badge tone="level">{g.level}</Badge>} />
            ))}
          </ListGroup>
        </section>
      )}

      {total > 0 && (
        <Button
          block
          onClick={() => {
            setRight(0)
            setDrill(0)
          }}
        >
          {`Упражнения (${total})`}
        </Button>
      )}
    </div>
  )
}
