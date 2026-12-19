import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { levelIndex, type Level } from '../../content/levels'
import { loadIndex } from '../../content/loader'
import type { ContentIndex, TopicMeta } from '../../content/schema'
import { levelFor } from '../../level/material'
import { UNIT_STEPS } from '../../session/context'
import { useProfile } from '../../profile'
import { Badge } from '../../ui/Badge'
import { Card } from '../../ui/Card'
import { readUnitKeys, stepsDone } from './unitProgress'
import './topics.css'

const GROUPS: { id: TopicMeta['group']; title: string }[] = [
  { id: 'daily', title: 'Бытовое' },
  { id: 'personal', title: 'Личное' },
  { id: 'wide', title: 'Широкие темы' },
]

type Unit = ContentIndex['units'][number]

/** Раздел «Темы»: группы тем, у каждой — доступные уровни с долей пройденных шагов. Файлы юнитов не читаются. */
export function TopicsScreen() {
  const { profile } = useProfile()
  const [data, setData] = useState<{ index: ContentIndex; keys: Set<string> }>()
  const [error, setError] = useState<unknown>()

  useEffect(() => {
    let alive = true
    Promise.all([loadIndex(), readUnitKeys()]).then(
      ([index, keys]) => alive && setData({ index, keys }),
      (e: unknown) => alive && setError(e),
    )
    return () => {
      alive = false
    }
  }, [])

  if (error) throw error
  if (!data) return <p role="status">Загрузка…</p>
  const { index, keys } = data
  const cap = profile ? levelIndex(levelFor('speaking', profile)) : 0

  const unitsOf = (t: TopicMeta): Unit[] =>
    index.units
      .filter((u) => u.topicId === t.id && levelIndex(u.level) >= levelIndex(t.minLevel))
      .sort((a, b) => levelIndex(a.level) - levelIndex(b.level))
  // Рекомендуем самый высокий уровень не выше своего; если все выше, то самый низкий.
  const recommended = (units: Unit[]): string | undefined =>
    [...units].reverse().find((u) => levelIndex(u.level) <= cap)?.id ?? units[0]?.id

  return (
    <div className="topics">
      <h1>Темы</h1>
      {GROUPS.map((g) => {
        const all = index.topics.filter((t) => t.group === g.id)
        const mine = (t: TopicMeta) => (profile && t.goals.includes(profile.goal) ? 0 : 1)
        const topics = [...all].sort((a, b) => mine(a) - mine(b)) // сортировка устойчивая: порядок индекса сохраняется
        if (topics.length === 0) return null
        return (
          <section key={g.id} className="topics-group">
            <h2>{g.title}</h2>
            <ul className="topics-list" aria-label={g.title}>
              {topics.map((t) => {
                const units = unitsOf(t)
                const rec = recommended(units)
                return (
                  <li key={t.id}>
                    <Card className="topic">
                      <div className="topic-head">
                        <h3>{t.titleRu}</h3>
                        {mine(t) === 0 && <Badge tone="neutral">Под твою цель</Badge>}
                      </div>
                      {units.length === 0 ? (
                        <p className="caption muted">Скоро появится.</p>
                      ) : (
                        <div className="topic-levels">
                          {units.map((u) => {
                            const pct = Math.round((stepsDone(u.id, keys) / UNIT_STEPS.length) * 100)
                            return (
                              <Link
                                key={u.id}
                                to={`/topics/${u.id}`}
                                className={u.id === rec ? 'topic-level topic-level-rec' : 'topic-level'}
                                aria-label={`${t.titleRu}, уровень ${u.level}, пройдено ${pct}%${u.id === rec ? ', рекомендуем' : ''}`}
                              >
                                <Badge tone="level">{u.level as Level}</Badge>
                                <span className="topic-pct">{pct}%</span>
                                {u.id === rec && <span className="caption">Рекомендуем</span>}
                              </Link>
                            )
                          })}
                        </div>
                      )}
                    </Card>
                  </li>
                )
              })}
            </ul>
          </section>
        )
      })}
    </div>
  )
}
