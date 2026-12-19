import { db, type AnswerRow, type MistakeRow } from '../../db/db'

export type GrammarProgress = { answers: AnswerRow[]; mistakes: MistakeRow[] }

/** Ответы по грамматике и ошибки из базы — вход для `grammarStatus`. */
export async function readGrammarProgress(): Promise<GrammarProgress> {
  const [answers, mistakes] = await Promise.all([db.answers.where('skill').equals('grammar').toArray(), db.mistakes.toArray()])
  return { answers, mistakes }
}
