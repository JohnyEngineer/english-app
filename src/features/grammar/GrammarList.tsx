import { useEffect, useMemo, useState } from 'react'
import { LEVELS } from '../../content/levels'
import { loadGrammar, loadIndex } from '../../content/loader'
import { grammarStatus } from '../../level/grammarStatus'
import { useProfile } from '../../profile'
import { Badge } from '../../ui/Badge'
import { ListGroup, ListRow } from '../../ui/List'
import { SegmentedControl } from '../../ui/SegmentedControl'
import { readGrammarProgress, type GrammarProgress } from './readProgress'
import './grammar.css'

type Entry = { id: string; title: string; level: (typeof LEVELS)[number]; order: number }
type Data = { entries: Entry[]; pitfallIds: Set<string>; progress: GrammarProgress }

/** Раздел «Грамматика»: темы по уровням со статусами, фильтр «Слабые», модуль ошибок русскоговорящих. */
export function GrammarList() {
  const { profile } = useProfile()
  const [data, setData] = useState<Data>()
  const [error, setError] = useState<unknown>()
  const [filter, setFilter] = useState<'all' | 'weak'>('all')

  useEffect(() => {
    let alive = true
    void (async () => {
      const [index, progress] = await Promise.all([loadIndex(), readGrammarProgress()])
      if (!alive) return
      setData({ entries: index.grammar, pitfallIds: new Set(), progress })
      // файлы тем — только для модуля «Типичные ошибки»; сбой одной темы список не ломает
      const loaded = await Promise.allSettled(index.grammar.map((g) => loadGrammar(g.id)))
      if (!alive) return
      const pitfallIds = new Set<string>()
      for (const r of loaded) if (r.status === 'fulfilled' && r.value.russianSpeakerPitfall) pitfallIds.add(r.value.id)
      setData((d) => d && { ...d, pitfallIds })
    })().catch((e: unknown) => {
      if (alive) setError(e)
    })
    return () => {
      alive = false
    }
  }, [])

  const weakGrammar = profile?.weakGrammar ?? []
  const lastTestAt = profile?.lastTestAt ?? 0
  const statusOf = useMemo(
    () => (id: string) =>
      grammarStatus(id, data?.progress.answers ?? [], data?.progress.mistakes ?? [], weakGrammar, lastTestAt),
    [data, weakGrammar, lastTestAt],
  )

  if (error) throw error
  if (!data) return <p role="status">Загрузка…</p>

  const sorted = [...data.entries].sort((a, b) => a.order - b.order)
  const shown = sorted.filter((e) => filter === 'all' || statusOf(e.id) === 'weak')
  const pitfalls = sorted.filter((e) => data.pitfallIds.has(e.id))

  return (
    <div className="grammar">
      <h1>Грамматика</h1>
      {profile && (
        <p className="grammar-level muted">
          Твой уровень грамматики: <Badge tone="level">{profile.levels.grammar}</Badge>
        </p>
      )}
      <SegmentedControl
        label="Какие темы показывать"
        options={[
          { value: 'all', label: 'Все' },
          { value: 'weak', label: 'Слабые' },
        ]}
        value={filter}
        onChange={setFilter}
      />
      {shown.length === 0 && (
        <p className="muted">
          {filter === 'weak'
            ? 'Слабых тем нет. Тема станет слабой, если в ней будут ошибки.'
            : 'Темы появятся здесь, когда материал будет готов.'}
        </p>
      )}
      {LEVELS.map((level) => {
        const rows = shown.filter((e) => e.level === level)
        if (rows.length === 0) return null
        return (
          <section key={level} className="grammar-level-block">
            <h2>{level}</h2>
            <ListGroup label={level}>
              {rows.map((e) => (
                <ListRow key={e.id} to={`/grammar/${e.id}`} label={e.title} value={<Badge tone={statusOf(e.id)} />} />
              ))}
            </ListGroup>
          </section>
        )
      })}
      {filter === 'all' && pitfalls.length > 0 && (
        <section className="grammar-level-block">
          <h2>Типичные ошибки русскоговорящих</h2>
          <p className="muted">Эти темы чаще всего вызывают ошибки у тех, кто говорит по-русски.</p>
          <ListGroup label="Типичные ошибки русскоговорящих">
            {pitfalls.map((e) => (
              <ListRow key={e.id} to={`/grammar/${e.id}`} label={e.title} value={<Badge tone="level">{e.level}</Badge>} />
            ))}
          </ListGroup>
        </section>
      )}
    </div>
  )
}
