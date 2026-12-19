import type { AnswerRow, MistakeRow } from '../db/db'

export type GrammarStatus = 'new' | 'learning' | 'weak' | 'done'

const WINDOW = 20
const DONE_RATIO = 0.8

const meetsDone = (own: AnswerRow[]) =>
  own.length >= WINDOW && own.slice(-WINDOW).filter((a) => a.correct).length / WINDOW >= DONE_RATIO

/**
 * Статус темы грамматики (R9). Ответы темы — это ответы с `ruleKey === topicId`.
 * Тема с неотработанной ошибкой — 'weak'. Тема из `weakGrammar` (итог последнего теста) остаётся
 * 'weak', пока ответы после теста (`at > lastTestAt`) не дотянут до правила 'done'.
 */
export function grammarStatus(
  topicId: string,
  answers: AnswerRow[],
  mistakes: MistakeRow[],
  weakGrammar: string[],
  lastTestAt: number,
): GrammarStatus {
  if (mistakes.some((m) => m.ruleKey === topicId)) return 'weak'
  const own = answers.filter((a) => a.ruleKey === topicId).sort((a, b) => a.at - b.at)
  if (weakGrammar.includes(topicId)) return meetsDone(own.filter((a) => a.at > lastTestAt)) ? 'done' : 'weak'
  if (meetsDone(own)) return 'done'
  return own.length > 0 ? 'learning' : 'new'
}
