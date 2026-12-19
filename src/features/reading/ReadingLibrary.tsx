import { useEffect, useMemo, useState } from 'react'
import { LEVELS } from '../../content/levels'
import { loadIndex, loadMinimalPairs } from '../../content/loader'
import type { ContentIndex, Exercise } from '../../content/schema'
import { db } from '../../db/db'
import { Badge } from '../../ui/Badge'
import { Button } from '../../ui/Button'
import { ListGroup, ListRow } from '../../ui/List'
import { SegmentedControl } from '../../ui/SegmentedControl'
import { ExerciseView } from '../exercises/ExerciseView'
import './reading.css'

type Tab = 'read' | 'listen' | 'pairs'

/** Раздел «Чтение»: тексты для чтения и аудирования с фильтрами и «Похожие звуки». */
export function ReadingLibrary() {
  const [tab, setTab] = useState<Tab>('read')
  const [index, setIndex] = useState<ContentIndex>()
  const [readAt, setReadAt] = useState<Set<string>>(new Set())
  const [error, setError] = useState<unknown>()
  const [level, setLevel] = useState('')
  const [topic, setTopic] = useState('')

  useEffect(() => {
    let alive = true
    void (async () => {
      const [idx, rows] = await Promise.all([loadIndex(), db.progress.toArray()])
      if (!alive) return
      setReadAt(new Set(rows.filter((r) => r.key.startsWith('text:')).map((r) => r.key.slice(5))))
      setIndex(idx)
    })().catch((e: unknown) => {
      if (alive) setError(e)
    })
    return () => {
      alive = false
    }
  }, [])

  const topics = useMemo(() => {
    const used = new Set(index?.texts.flatMap((t) => t.topics))
    return (index?.topics ?? []).filter((t) => used.has(t.id))
  }, [index])

  if (error) throw error
  if (!index) return <p role="status">Загрузка…</p>

  const shown = index.texts.filter((t) => (!level || t.level === level) && (!topic || t.topics.includes(topic)))
  const suffix = tab === 'listen' ? '?mode=listen' : ''
  return (
    <div className="rl">
      <h1>Чтение</h1>
      <SegmentedControl<Tab>
        label="Раздел"
        options={[
          { value: 'read', label: 'Читать' },
          { value: 'listen', label: 'Слушать' },
          { value: 'pairs', label: 'Похожие звуки' },
        ]}
        value={tab}
        onChange={setTab}
      />
      {tab === 'pairs' ? (
        <MinimalPairs />
      ) : (
        <>
          <div className="rl-filters">
            <label className="rl-filter caption">
              Уровень
              <select value={level} onChange={(e) => setLevel(e.target.value)}>
                <option value="">Все</option>
                {LEVELS.map((l) => (
                  <option key={l} value={l}>{l}</option>
                ))}
              </select>
            </label>
            {topics.length > 0 && (
              <label className="rl-filter caption">
                Тема
                <select value={topic} onChange={(e) => setTopic(e.target.value)}>
                  <option value="">Все</option>
                  {topics.map((t) => (
                    <option key={t.id} value={t.id}>{t.titleRu}</option>
                  ))}
                </select>
              </label>
            )}
          </div>
          {shown.length === 0 ? (
            <p className="muted">Текстов с такими фильтрами нет.</p>
          ) : (
            <ListGroup label="Тексты">
              {shown.map((t) => (
                <ListRow
                  key={t.id}
                  to={`/reading/${t.id}${suffix}`}
                  label={<span className="en" lang="en">{t.title}</span>}
                  value={
                    <span className="rl-badges">
                      {readAt.has(t.id) && <Badge tone="done">Прочитано</Badge>}
                      <Badge tone="level">{t.level}</Badge>
                    </span>
                  }
                />
              ))}
            </ListGroup>
          )}
        </>
      )}
    </div>
  )
}

/** «Похожие звуки»: минимальные пары по очереди (тип упражнения minimalPair). */
function MinimalPairs() {
  const [pairs, setPairs] = useState<Exercise[]>()
  const [error, setError] = useState<unknown>()
  const [i, setI] = useState(0)

  useEffect(() => {
    let alive = true
    loadMinimalPairs().then(
      (p) => alive && setPairs(p),
      (e: unknown) => alive && setError(e),
    )
    return () => {
      alive = false
    }
  }, [])

  if (error) throw error
  if (!pairs) return <p role="status">Загрузка…</p>
  if (pairs.length === 0) return <p className="muted">Заданий на похожие звуки пока нет.</p>
  if (i >= pairs.length) {
    return (
      <div className="rd-q">
        <p>Все пары пройдены.</p>
        <Button block onClick={() => setI(0)}>Ещё раз</Button>
      </div>
    )
  }
  return (
    <div className="rd-q">
      <p className="caption muted">Пара {i + 1} из {pairs.length}</p>
      <ExerciseView key={pairs[i].id} exercise={pairs[i]} onDone={() => setI(i + 1)} />
    </div>
  )
}
