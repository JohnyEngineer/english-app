import { describe, expect, it } from 'vitest'
import { levelAt, levelIndex, lowerMedian } from './levels'
import {
  AUTO_CHECKED_TYPES, EXERCISE_TYPES, ExerciseSchema, WordSchema, isAutoChecked, type Exercise,
} from './schema'

const word = {
  id: 'w-decide', en: 'decide', pos: 'verb', ipa: '/dɪˈsaɪd/',
  ru: [{ tr: 'решать' }], collocations: ['decide to go'],
  examples: [{ en: 'I decided to stay.', ru: 'Я решил остаться.' }],
  family: [{ en: 'decision', pos: 'noun' }], forms: ['decides', 'decided', 'deciding'],
  register: 'neutral', level: 'A2', topics: ['daily'], status: 'reviewed',
}

describe('levels', () => {
  it('lowerMedian', () => {
    expect(lowerMedian(['A2', 'B1', 'B1', 'B2', 'B2', 'C1'])).toBe('B1')
    expect(lowerMedian(['C1'])).toBe('C1')
  })
  it('levelAt clamps', () => {
    expect(levelAt(-1)).toBe('A1')
    expect(levelAt(9)).toBe('C2')
    expect(levelIndex('B2')).toBe(3)
  })
})

describe('WordSchema', () => {
  it('accepts a valid word', () => {
    expect(WordSchema.parse(word).en).toBe('decide')
  })
  it('rejects bad level and empty ru', () => {
    expect(WordSchema.safeParse({ ...word, level: 'B3' }).success).toBe(false)
    expect(WordSchema.safeParse({ ...word, ru: [] }).success).toBe(false)
  })
})

const base = { id: 'e1', level: 'A2', skill: 'grammar', ruleKey: 'r', prompt: 'p', status: 'reviewed' }
const samples: Record<string, object> = {
  gapFill: { sentence: 'I ___ it.', accepted: ['do'] },
  choice: { question: 'q', options: ['a', 'b'], answerIndex: 0 },
  reorder: { tokens: ['a', 'b'], accepted: ['a b'] },
  findError: { sentence: 'He go.', errorTokenIndex: 1, accepted: ['He goes.'] },
  translate: { ru: 'привет', accepted: ['hello'] },
  transform: { source: 'He goes.', instruction: 'neg', accepted: ["He doesn't go."] },
  dictation: { en: 'Hello.', accepted: ['Hello.'] },
  minimalPair: { options: ['ship', 'sheep'], answerIndex: 1 },
  speakPhrase: { ru: 'привет', accepted: ['hello'] },
  shadow: { en: 'Hello.', accepted: ['Hello.'] },
  paragraphOrder: { sentences: ['a', 'b'], correctOrder: [1, 0] },
  selfCheck: { task: 't', model: 'm', checklist: ['c'] },
}

describe('ExerciseSchema', () => {
  it.each(EXERCISE_TYPES)('accepts %s', (type) => {
    expect(ExerciseSchema.safeParse({ ...base, type, ...samples[type] }).success).toBe(true)
  })
  it('rejects translate without accepted', () => {
    expect(ExerciseSchema.safeParse({ ...base, type: 'translate', ru: 'x' }).success).toBe(false)
  })
  it('auto-checked excludes only selfCheck', () => {
    expect(EXERCISE_TYPES).toHaveLength(12)
    expect(AUTO_CHECKED_TYPES).toHaveLength(11)
    expect(AUTO_CHECKED_TYPES).not.toContain('selfCheck')
    const sc = ExerciseSchema.parse({ ...base, type: 'selfCheck', ...samples.selfCheck }) as Exercise
    expect(isAutoChecked(sc)).toBe(false)
  })
})
