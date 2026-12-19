import { useEffect, useState } from 'react'
import { SKILLS, levelIndex, type Level, type Skill } from '../../content/levels'
import { loadIndex } from '../../content/loader'
import { Badge } from '../../ui/Badge'
import { ArrowIcon } from '../../ui/icons'
import { LevelBars, SKILL_NAMES } from '../../ui/LevelBars'
import { ListGroup, ListRow } from '../../ui/List'
import './onboarding.css'

type Props = {
  result: { levels: Record<Skill, Level>; overall: Level; weakGrammar: string[] }
  /** Уровни до теста: показываются изменения. */
  previous?: Record<Skill, Level>
}

const MAX_WEAK = 5

/** Результат теста: уровни по навыкам, общий уровень, слабые темы грамматики, рост. */
export function TestResults({ result, previous }: Props) {
  const [titles, setTitles] = useState<{ id: string; title: string }[]>([])

  useEffect(() => {
    let alive = true
    loadIndex()
      .then((idx) => alive && setTitles(idx.grammar))
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [])

  const weak = result.weakGrammar
    .map((id) => titles.find((t) => t.id === id))
    .filter((t): t is { id: string; title: string } => t !== undefined)
    .slice(0, MAX_WEAK)

  const changes = previous
    ? SKILLS.filter((s) => previous[s] !== result.levels[s]).map((s) => ({
        skill: s,
        up: levelIndex(result.levels[s]) > levelIndex(previous[s]),
        text: `${SKILL_NAMES[s]}: ${previous[s]} → ${result.levels[s]}`,
      }))
    : []

  return (
    <section className="ob-results">
      <div className="ob-overall">
        <p className="caption muted">Общий уровень</p>
        <p className="ob-overall-level">{result.overall}</p>
      </div>
      <LevelBars levels={result.levels} />
      {previous && (
        <ul className="ob-changes" aria-label="Что изменилось">
          {changes.length === 0 && <li className="muted">Уровни остались прежними.</li>}
          {changes.map((c) => (
            <li key={c.skill}>
              <span className="ob-change-mark" data-up={c.up}>
                <ArrowIcon size={18} />
                <Badge tone={c.up ? 'done' : 'neutral'}>{c.up ? 'Вырос' : 'Снизился'}</Badge>
              </span>
              <span>{c.text}</span>
            </li>
          ))}
        </ul>
      )}
      {weak.length > 0 && (
        <ListGroup label="Что стоит подтянуть">
          {weak.map((t) => (
            <ListRow key={t.id} label={t.title} to={`/grammar/${t.id}`} />
          ))}
        </ListGroup>
      )}
    </section>
  )
}
