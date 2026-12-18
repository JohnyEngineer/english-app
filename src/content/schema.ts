import { z } from 'zod'
import { LEVELS, SKILLS } from './levels'

export const LevelSchema = z.enum(LEVELS)
export const SkillSchema = z.enum(SKILLS)
export const StatusSchema = z.enum(['draft', 'reviewed'])
export const RegisterSchema = z.enum(['informal', 'neutral', 'formal'])
export const PosSchema = z.enum([
  'noun', 'verb', 'adjective', 'adverb', 'preposition', 'conjunction',
  'pronoun', 'determiner', 'phrasalVerb', 'idiom', 'interjection', 'number',
])
export const GoalSchema = z.enum(['speak', 'travel', 'work', 'zero'])
export const PairSchema = z.object({ en: z.string(), ru: z.string() })

export type Status = z.infer<typeof StatusSchema>
export type Register = z.infer<typeof RegisterSchema>
export type Pos = z.infer<typeof PosSchema>
export type Goal = z.infer<typeof GoalSchema>
export type Pair = z.infer<typeof PairSchema>

export const WordSchema = z.object({
  id: z.string().min(1),
  en: z.string().min(1),
  pos: PosSchema,
  ipa: z.string(),
  ru: z.array(z.object({ tr: z.string().min(1), sense: z.string().optional() })).min(1),
  collocations: z.array(z.string()).max(5),
  examples: z.array(PairSchema).min(1).max(2),
  family: z.array(z.object({ en: z.string(), pos: PosSchema })),
  forms: z.array(z.string()),
  register: RegisterSchema,
  level: LevelSchema,
  topics: z.array(z.string()),
  variant: z.enum(['US', 'UK']).optional(),
  pitfall: z.string().optional(),
  status: StatusSchema,
})
export type Word = z.infer<typeof WordSchema>

export const PhraseSchema = z.object({
  id: z.string().min(1),
  en: z.string().min(1),
  ru: z.string().min(1),
  kind: z.enum(['collocation', 'verbPreposition', 'adjPreposition', 'verbAdverb', 'formula', 'pitfall']),
  group: z.string().optional(),
  wrong: z.string().optional(),
  example: PairSchema,
  level: LevelSchema,
  topics: z.array(z.string()),
  status: StatusSchema,
})
export type Phrase = z.infer<typeof PhraseSchema>

const accepted = z.array(z.string().min(1)).min(1)

const exerciseBase = {
  id: z.string().min(1),
  level: LevelSchema,
  skill: SkillSchema,
  ruleKey: z.string().min(1),
  prompt: z.string(),
  status: StatusSchema,
}

export const ExerciseSchema = z.discriminatedUnion('type', [
  z.object({ ...exerciseBase, type: z.literal('gapFill'), sentence: z.string(), accepted, hint: z.string().optional() }),
  z.object({
    ...exerciseBase,
    type: z.literal('choice'),
    question: z.string(),
    options: z.array(z.string()).min(2),
    answerIndex: z.number().int().min(0),
  }),
  z.object({ ...exerciseBase, type: z.literal('reorder'), tokens: z.array(z.string()).min(1), accepted }),
  z.object({
    ...exerciseBase,
    type: z.literal('findError'),
    sentence: z.string(),
    errorTokenIndex: z.number().int().min(0),
    accepted,
  }),
  z.object({ ...exerciseBase, type: z.literal('translate'), ru: z.string(), accepted }),
  z.object({ ...exerciseBase, type: z.literal('transform'), source: z.string(), instruction: z.string(), accepted }),
  z.object({ ...exerciseBase, type: z.literal('dictation'), en: z.string(), accepted }),
  z.object({
    ...exerciseBase,
    type: z.literal('minimalPair'),
    options: z.tuple([z.string(), z.string()]),
    answerIndex: z.union([z.literal(0), z.literal(1)]),
  }),
  z.object({ ...exerciseBase, type: z.literal('speakPhrase'), ru: z.string(), accepted }),
  z.object({ ...exerciseBase, type: z.literal('shadow'), en: z.string(), accepted }),
  z.object({
    ...exerciseBase,
    type: z.literal('paragraphOrder'),
    sentences: z.array(z.string()).min(2),
    correctOrder: z.array(z.number().int().min(0)).min(2),
  }),
  z.object({
    ...exerciseBase,
    type: z.literal('selfCheck'),
    task: z.string(),
    model: z.string(),
    checklist: z.array(z.string()),
  }),
])
export type Exercise = z.infer<typeof ExerciseSchema>
export type ExerciseType = Exercise['type']

export const EXERCISE_TYPES = [
  'gapFill', 'choice', 'reorder', 'findError', 'translate', 'transform',
  'dictation', 'minimalPair', 'speakPhrase', 'shadow', 'paragraphOrder', 'selfCheck',
] as const satisfies readonly ExerciseType[]

export const AUTO_CHECKED_TYPES: readonly ExerciseType[] = EXERCISE_TYPES.filter((t) => t !== 'selfCheck')

export type AutoCheckedExercise = Exclude<Exercise, { type: 'selfCheck' }>

export function isAutoChecked(ex: Exercise): ex is AutoCheckedExercise {
  return ex.type !== 'selfCheck'
}

export const GrammarTopicSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  level: LevelSchema,
  order: z.number(),
  explanation: z.string(),
  table: z.object({ head: z.array(z.string()), rows: z.array(z.array(z.string())) }).optional(),
  examples: z.array(PairSchema),
  pitfalls: z.array(z.string()),
  related: z.array(z.string()),
  russianSpeakerPitfall: z.boolean(),
  exercises: z.array(ExerciseSchema),
  status: StatusSchema,
})
export type GrammarTopic = z.infer<typeof GrammarTopicSchema>

export const ReadingTextSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  level: LevelSchema,
  topics: z.array(z.string()),
  genre: z.enum(['story', 'dialogue', 'note', 'letter', 'news', 'opinion']),
  sentences: z.array(
    z.object({ en: z.string(), ru: z.string().optional(), speaker: z.string().optional(), para: z.number().int() }),
  ),
  glossary: z.array(
    z.object({ surface: z.string(), wordId: z.string().optional(), phraseId: z.string().optional() }),
  ),
  allowList: z.array(z.string()),
  analysis: z.object({
    expressions: z
      .array(z.object({ en: z.string(), ru: z.string(), note: z.string(), phraseId: z.string().optional() }))
      .min(5)
      .max(8),
    grammar: z
      .array(z.object({ topicId: z.string(), explanation: z.string(), examples: z.array(z.string()) }))
      .min(1)
      .max(2),
  }),
  questions: z.array(ExerciseSchema),
  retell: z.object({ keywords: z.array(z.string()), model: z.string() }),
  status: StatusSchema,
})
export type ReadingText = z.infer<typeof ReadingTextSchema>

export const TopicMetaSchema = z.object({
  id: z.string().min(1),
  titleRu: z.string().min(1),
  group: z.enum(['daily', 'personal', 'wide']),
  minLevel: LevelSchema,
  goals: z.array(GoalSchema),
})
export type TopicMeta = z.infer<typeof TopicMetaSchema>

export const TopicUnitSchema = z.object({
  id: z.string().min(1),
  topicId: z.string().min(1),
  level: LevelSchema,
  wordIds: z.array(z.string()),
  phraseIds: z.array(z.string()),
  conversationPhraseIds: z.array(z.string()),
  textIds: z.array(z.string()),
  writing: z.array(ExerciseSchema),
  speaking: z.object({
    phrases: z.array(ExerciseSchema),
    fourThreeTwo: z.object({ question: z.string(), model: z.string(), usefulPhrases: z.array(z.string()) }),
  }),
  discussion: z.array(z.object({ q: z.string(), model: z.string(), highlights: z.array(z.string()) })),
  status: StatusSchema,
})
export type TopicUnit = z.infer<typeof TopicUnitSchema>

export const ContentIndexSchema = z.object({
  version: z.number(),
  topics: z.array(TopicMetaSchema),
  grammar: z.array(z.object({ id: z.string(), title: z.string(), level: LevelSchema, order: z.number() })),
  texts: z.array(
    z.object({
      id: z.string(),
      title: z.string(),
      level: LevelSchema,
      topics: z.array(z.string()),
      genre: ReadingTextSchema.shape.genre,
    }),
  ),
  units: z.array(z.object({ id: z.string(), topicId: z.string(), level: LevelSchema })),
})
export type ContentIndex = z.infer<typeof ContentIndexSchema>
