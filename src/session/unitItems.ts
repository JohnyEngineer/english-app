import { loadAllPhrases, loadAllWords, loadUnit } from '../content/loader'
import type { AppDb } from '../db/db'
import { unitStepKey, type UnitStep } from './context'

/**
 * После блока «Новое» занятия: отмечает шаги юнита «Слова» (слова и сочетания) и «Фразы»
 * (разговорные фразы), если у всех их элементов уже есть карточки. Элементы, которых нет в контенте,
 * не учитываются (их нет и среди кандидатов занятия). Уже отмеченный шаг не перезаписывается.
 */
export async function markUnitItemsDone(db: AppDb, unitId: string, now: Date): Promise<void> {
  const [unit, words, phrases] = await Promise.all([loadUnit(unitId), loadAllWords(), loadAllPhrases()])
  const known = new Set([...words, ...phrases].map((x) => x.id))
  const allCarded = async (ids: string[]) => {
    for (const id of ids) {
      if (known.has(id) && (await db.cards.where('itemId').equals(id).count()) === 0) return false
    }
    return true
  }
  const steps: [UnitStep, string[]][] = [
    ['words', [...unit.wordIds, ...unit.phraseIds]],
    ['phrases', unit.conversationPhraseIds],
  ]
  for (const [step, ids] of steps) {
    const key = unitStepKey(unitId, step)
    if (!(await allCarded(ids)) || (await db.progress.get(key))) continue
    await db.progress.put({ key, value: true, at: now.getTime() })
  }
}
