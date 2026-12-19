import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { z } from 'zod'
import { unknownRatio } from '../src/content/formsIndex.ts'
import { LEVELS } from '../src/content/levels.ts'
import {
  ContentIndexSchema, ExerciseSchema, GrammarTopicSchema, PhraseSchema, ReadingTextSchema,
  TopicUnitSchema, WordSchema,
  type Exercise, type GrammarTopic, type Phrase, type ReadingText, type TopicUnit, type Word,
} from '../src/content/schema.ts'

export interface ValidationResult {
  errors: string[]
  warnings: string[]
}

const UNKNOWN_ERROR = 0.05
const UNKNOWN_WARN = 0.02

/**
 * Проверяет папку с материалом. Если папки нет совсем — только предупреждение
 * (сборка работает до появления материала); если папка есть, а `index.json`
 * нет — ошибка.
 */
export function validateContent(dir: string): ValidationResult {
  const errors: string[] = []
  const warnings: string[] = []
  if (!existsSync(dir) || !statSync(dir).isDirectory()) {
    warnings.push(`Папка с материалом не найдена: ${dir} — проверка пропущена`)
    return { errors, warnings }
  }

  /** Читает и разбирает JSON-файл по схеме; при проблеме пишет ошибку и возвращает null. */
  function load<S extends z.ZodType>(rel: string, schema: S): z.infer<S> | null {
    const raw = readJson(rel)
    if (raw === undefined) return null
    const parsed = schema.safeParse(raw)
    if (parsed.success) return parsed.data
    for (const issue of parsed.error.issues) {
      errors.push(`${rel}: ${issue.path.join('.') || '(корень)'} — ${issue.message}`)
    }
    return null
  }
  function readJson(rel: string): unknown {
    try {
      return JSON.parse(readFileSync(join(dir, rel), 'utf8'))
    } catch (e) {
      errors.push(`${rel}: не удалось прочитать JSON (${(e as Error).message})`)
      return undefined
    }
  }
  const jsonFiles = (sub: string): string[] =>
    existsSync(join(dir, sub))
      ? readdirSync(join(dir, sub)).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5))
      : []

  const index = existsSync(join(dir, 'index.json')) ? load('index.json', ContentIndexSchema) : null
  if (!existsSync(join(dir, 'index.json'))) errors.push('index.json: файл не найден')

  // --- слова и фразы по уровням
  const words: Word[] = []
  const phrases: Phrase[] = []
  for (const level of LEVELS) {
    for (const [sub, schema, out] of [
      ['words', WordSchema, words],
      ['phrases', PhraseSchema, phrases],
    ] as const) {
      const rel = `${sub}/${level}.json`
      if (!existsSync(join(dir, rel))) continue
      const items = load(rel, z.array(schema))
      for (const item of items ?? []) {
        if (item.level !== level) errors.push(`${rel}: «${item.id}» имеет level ${item.level}, а лежит в файле ${level}`)
        ;(out as Array<Word | Phrase>).push(item)
      }
    }
  }
  for (const stray of jsonFiles('words').concat(jsonFiles('phrases')))
    if (!(LEVELS as readonly string[]).includes(stray)) errors.push(`words|phrases/${stray}.json: неизвестный уровень`)

  // --- файлы по id
  const grammar = loadById('grammar', GrammarTopicSchema)
  const units = loadById('units', TopicUnitSchema)
  const texts = loadById('texts', ReadingTextSchema)
  function loadById<S extends z.ZodType<{ id: string }>>(sub: string, schema: S): Array<z.infer<S>> {
    const out: Array<z.infer<S>> = []
    for (const id of jsonFiles(sub)) {
      const item = load(`${sub}/${id}.json`, schema)
      if (!item) continue
      if (item.id !== id) errors.push(`${sub}/${id}.json: id «${item.id}» не совпадает с именем файла`)
      out.push(item)
    }
    return out
  }

  // --- банк теста и минимальные пары (необязательные файлы)
  const looseExercises: Array<{ where: string; ex: Exercise }> = []
  for (const rel of ['test/bank.json', 'listening/minimal-pairs.json']) {
    if (!existsSync(join(dir, rel))) continue
    const list = load(rel, z.array(ExerciseSchema))
    list?.forEach((ex, i) => looseExercises.push({ where: `${rel}[${i}]`, ex }))
  }

  // --- 1. index.json ↔ файлы
  if (index) {
    const sync = (sub: string, listed: string[], actual: string[]) => {
      for (const id of listed) if (!actual.includes(id)) errors.push(`index.json: ${sub} «${id}» указан, но файла ${sub}/${id}.json нет`)
      for (const id of actual) if (!listed.includes(id)) errors.push(`${sub}/${id}.json: файл не указан в index.json`)
    }
    sync('grammar', index.grammar.map((g) => g.id), jsonFiles('grammar'))
    sync('units', index.units.map((u) => u.id), jsonFiles('units'))
    sync('texts', index.texts.map((t) => t.id), jsonFiles('texts'))
    const topicIds = new Set(index.topics.map((t) => t.id))
    for (const u of index.units) if (!topicIds.has(u.topicId)) errors.push(`index.json: unit «${u.id}» ссылается на тему «${u.topicId}», которой нет`)
  }

  // --- 2. уникальность id
  unique('слов', words.map((w) => w.id))
  unique('фраз', phrases.map((p) => p.id))
  unique('грамматических тем', grammar.map((g) => g.id))
  unique('юнитов', units.map((u) => u.id))
  unique('текстов', texts.map((t) => t.id))
  if (index) unique('тем', index.topics.map((t) => t.id))
  function unique(what: string, ids: string[]) {
    const seen = new Set<string>()
    for (const id of ids) {
      if (seen.has(id)) errors.push(`Повторяется id «${id}» среди ${what}`)
      seen.add(id)
    }
  }

  // --- 3. ссылки
  const wordIds = new Set(words.map((w) => w.id))
  const phraseIds = new Set(phrases.map((p) => p.id))
  const grammarIds = new Set(grammar.map((g) => g.id))
  const textIds = new Set(texts.map((t) => t.id))
  const ref = (where: string, field: string, id: string, set: Set<string>) => {
    if (!set.has(id)) errors.push(`${where}: ${field} ссылается на несуществующий «${id}»`)
  }
  for (const u of units) {
    const where = `units/${u.id}.json`
    u.wordIds.forEach((id) => ref(where, 'wordIds', id, wordIds))
    u.phraseIds.forEach((id) => ref(where, 'phraseIds', id, phraseIds))
    u.conversationPhraseIds.forEach((id) => ref(where, 'conversationPhraseIds', id, phraseIds))
    u.textIds.forEach((id) => ref(where, 'textIds', id, textIds))
  }
  for (const t of texts) {
    const where = `texts/${t.id}.json`
    for (const g of t.glossary) {
      if (g.wordId) ref(where, 'glossary.wordId', g.wordId, wordIds)
      if (g.phraseId) ref(where, 'glossary.phraseId', g.phraseId, phraseIds)
    }
    t.analysis.grammar.forEach((g) => ref(where, 'analysis.grammar.topicId', g.topicId, grammarIds))
    for (const e of t.analysis.expressions) if (e.phraseId) ref(where, 'analysis.expressions.phraseId', e.phraseId, phraseIds)
  }
  for (const g of grammar) g.related.forEach((id) => ref(`grammar/${g.id}.json`, 'related', id, grammarIds))

  // --- 4. доля незнакомых слов в текстах
  for (const t of texts) {
    const { ratio, unknown } = unknownRatio(t, words)
    const msg = `texts/${t.id}.json: незнакомых слов ${(ratio * 100).toFixed(1)}% (${unknown.join(', ')})`
    if (ratio > UNKNOWN_ERROR) errors.push(msg)
    else if (ratio > UNKNOWN_WARN) warnings.push(msg)
  }

  // --- 5. упражнения во всех местах
  const exerciseSources: Array<{ where: string; ex: Exercise }> = [...looseExercises]
  const add = (where: string, list: Exercise[]) => list.forEach((ex, i) => exerciseSources.push({ where: `${where}[${i}]`, ex }))
  grammar.forEach((g: GrammarTopic) => add(`grammar/${g.id}.json exercises`, g.exercises))
  units.forEach((u: TopicUnit) => {
    add(`units/${u.id}.json writing`, u.writing)
    add(`units/${u.id}.json speaking.phrases`, u.speaking.phrases)
  })
  texts.forEach((t: ReadingText) => add(`texts/${t.id}.json questions`, t.questions))
  unique('упражнений', exerciseSources.map((s) => s.ex.id))
  for (const { where, ex } of exerciseSources) {
    const bad = (msg: string) => errors.push(`${where} «${ex.id}»: ${msg}`)
    switch (ex.type) {
      case 'gapFill':
        if (!ex.sentence.includes('___')) bad('в sentence нет пропуска ___')
        // подсказку экран показывает сам — в тексте предложения она повторилась бы дважды
        if (ex.hint && ex.sentence.includes(`(${ex.hint})`)) bad(`подсказка «${ex.hint}» повторена в sentence`)
        break
      case 'choice':
        if (ex.answerIndex >= ex.options.length) bad(`answerIndex ${ex.answerIndex} вне options (${ex.options.length})`)
        break
      case 'paragraphOrder': {
        const n = ex.sentences.length
        const ok = ex.correctOrder.length === n && new Set(ex.correctOrder).size === n && ex.correctOrder.every((i) => i < n)
        if (!ok) bad(`correctOrder не перестановка индексов 0..${n - 1}`)
        break
      }
      case 'findError': {
        const n = ex.sentence.split(/\s+/).filter(Boolean).length
        if (ex.errorTokenIndex >= n) bad(`errorTokenIndex ${ex.errorTokenIndex} вне предложения (${n} слов)`)
        break
      }
    }
  }

  return { errors, warnings }
}

// --- CLI
const isMain = process.argv[1] !== undefined && import.meta.url === pathToFileURL(resolve(process.argv[1])).href
if (isMain) {
  const dir = resolve(process.argv[2] ?? 'public/content')
  const { errors, warnings } = validateContent(dir)
  for (const w of warnings) console.warn(`WARN  ${w}`)
  for (const e of errors) console.error(`ERROR ${e}`)
  if (errors.length > 0) {
    console.error(`\nМатериал не прошёл проверку: ${errors.length} ошибок`)
    process.exit(1)
  }
  console.log(`Материал в порядке (${warnings.length} предупреждений)`)
}
