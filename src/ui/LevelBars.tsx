import { LEVELS, SKILLS, levelIndex, type Level, type Skill } from '../content/levels'
import { ProgressBar } from './ProgressBar'

export const SKILL_NAMES: Record<Skill, string> = {
  grammar: 'Грамматика',
  vocabRecognition: 'Понимание слов',
  vocabProduction: 'Использование слов',
  collocations: 'Устойчивые сочетания',
  reading: 'Чтение',
  listening: 'Аудирование',
}

export function LevelBars({ levels }: { levels: Record<Skill, Level> }) {
  return (
    <ul className="level-bars">
      {SKILLS.map((skill) => (
        <li key={skill}>
          <span className="level-bars-name">{SKILL_NAMES[skill]}</span>
          <span className="level-bars-level">{levels[skill]}</span>
          <ProgressBar
            value={levelIndex(levels[skill]) + 1}
            max={LEVELS.length}
            label={`${SKILL_NAMES[skill]}, уровень ${levels[skill]}`}
          />
        </li>
      ))}
    </ul>
  )
}
