import { z } from 'zod'
import { LEVELS, type Level } from './levels'
import {
  ContentIndexSchema,
  ExerciseSchema,
  GrammarTopicSchema,
  PhraseSchema,
  ReadingTextSchema,
  TopicUnitSchema,
  WordSchema,
  type ContentIndex,
  type Exercise,
  type GrammarTopic,
  type Phrase,
  type ReadingText,
  type TopicUnit,
  type Word,
} from './schema'

const LOAD_FAILED = 'Не удалось загрузить материал. Проверь интернет и открой приложение ещё раз.'

export class ContentError extends Error {
  userMessage: string
  constructor(message: string, userMessage: string = LOAD_FAILED) {
    super(message)
    this.name = 'ContentError'
    this.userMessage = userMessage
  }
}

const cache = new Map<string, Promise<unknown>>()

export function resetContentCache(): void {
  cache.clear()
}

const isReviewed = <T extends { status: string }>(x: T): boolean => x.status === 'reviewed'
const onlyReviewed = <T extends { status: string }>(xs: T[]): T[] => xs.filter(isReviewed)

/** Загружает и проверяет JSON; результат (и запрос в полёте) кэшируется по пути. */
function load<T>(path: string, schema: z.ZodType<T>, opts: { missingAsNull?: boolean } = {}): Promise<T | null> {
  const hit = cache.get(path)
  if (hit) return hit as Promise<T | null>
  const p = (async (): Promise<T | null> => {
    let res: Response
    try {
      res = await fetch(`${import.meta.env.BASE_URL}content/${path}`)
    } catch (e) {
      throw new ContentError(`fetch ${path} failed: ${String(e)}`)
    }
    if (res.status === 404 && opts.missingAsNull) return null
    if (!res.ok) throw new ContentError(`fetch ${path}: HTTP ${res.status}`)
    let raw: unknown
    try {
      raw = await res.json()
    } catch (e) {
      throw new ContentError(`${path}: invalid JSON: ${String(e)}`)
    }
    const parsed = schema.safeParse(raw)
    if (!parsed.success) throw new ContentError(`${path}: schema mismatch: ${parsed.error.message}`)
    return parsed.data
  })()
  cache.set(path, p)
  // Неудачу не кэшируем: повторный вызов должен попробовать снова.
  p.catch(() => {
    if (cache.get(path) === p) cache.delete(path)
  })
  return p
}

async function loadList<T extends { status: string }>(path: string, item: z.ZodType<T>): Promise<T[]> {
  const data = await load(path, z.array(item), { missingAsNull: true })
  return data ? onlyReviewed(data) : []
}

async function loadOne<T extends { status: string }>(path: string, schema: z.ZodType<T>): Promise<T> {
  const data = (await load(path, schema)) as T
  if (!isReviewed(data)) throw new ContentError(`${path}: status is not reviewed`)
  return data
}

export const loadIndex = (): Promise<ContentIndex> =>
  load('index.json', ContentIndexSchema) as Promise<ContentIndex>

export const loadWords = (level: Level): Promise<Word[]> => loadList(`words/${level}.json`, WordSchema)
export const loadPhrases = (level: Level): Promise<Phrase[]> => loadList(`phrases/${level}.json`, PhraseSchema)
export const loadTestBank = (): Promise<Exercise[]> => loadList('test/bank.json', ExerciseSchema)
export const loadMinimalPairs = (): Promise<Exercise[]> => loadList('listening/minimal-pairs.json', ExerciseSchema)

export async function loadGrammar(id: string): Promise<GrammarTopic> {
  const t = await loadOne(`grammar/${id}.json`, GrammarTopicSchema)
  return { ...t, exercises: onlyReviewed(t.exercises) }
}

export async function loadUnit(id: string): Promise<TopicUnit> {
  const u = await loadOne(`units/${id}.json`, TopicUnitSchema)
  return {
    ...u,
    writing: onlyReviewed(u.writing),
    speaking: { ...u.speaking, phrases: onlyReviewed(u.speaking.phrases) },
  }
}

export async function loadText(id: string): Promise<ReadingText> {
  const t = await loadOne(`texts/${id}.json`, ReadingTextSchema)
  return { ...t, questions: onlyReviewed(t.questions) }
}

export async function loadAllWords(): Promise<Word[]> {
  return (await Promise.all(LEVELS.map(loadWords))).flat()
}

export async function loadAllPhrases(): Promise<Phrase[]> {
  return (await Promise.all(LEVELS.map(loadPhrases))).flat()
}
