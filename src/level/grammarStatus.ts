import type { AnswerRow, MistakeRow } from '../db/db'

export type GrammarStatus = 'new' | 'learning' | 'weak' | 'done'

const WINDOW = 20
const DONE_RATIO = 0.8

/** Статус темы грамматики (R9). Ответы темы — это ответы с `ruleKey === topicId`. */
export function grammarStatus(
  topicId: string,
  answers: AnswerRow[],
  mistakes: MistakeRow[],
  weakGrammar: string[],
): GrammarStatus {
  if (weakGrammar.includes(topicId) || mistakes.some((m) => m.ruleKey === topicId)) return 'weak'
  const own = answers.filter((a) => a.ruleKey === topicId).sort((a, b) => a.at - b.at)
  if (own.length >= WINDOW) {
    const last = own.slice(-WINDOW)
    if (last.filter((a) => a.correct).length / WINDOW >= DONE_RATIO) return 'done'
  }
  return own.length > 0 ? 'learning' : 'new'
}
