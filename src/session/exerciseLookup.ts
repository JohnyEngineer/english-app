import { loadGrammar, loadIndex, loadText, loadUnit } from '../content/loader'
import type { Exercise } from '../content/schema'

/**
 * Находит упражнения по id: сначала среди `known`, затем в темах грамматики, юнитах и вопросах текстов.
 * Недоступный файл пропускается; ненайденные id в ответе отсутствуют.
 */
export async function findExercises(ids: string[], known: Exercise[] = []): Promise<Exercise[]> {
  const want = new Set(ids)
  const found = new Map<string, Exercise>()
  const take = (list: Exercise[]) => {
    for (const e of list) if (want.has(e.id) && !found.has(e.id)) found.set(e.id, e)
  }
  take(known)
  if (found.size < want.size) {
    const index = await loadIndex()
    const sources: (() => Promise<Exercise[]>)[] = [
      ...index.grammar.map((g) => async () => (await loadGrammar(g.id)).exercises),
      ...index.units.map((u) => async () => {
        const unit = await loadUnit(u.id)
        return [...unit.writing, ...unit.speaking.phrases]
      }),
      ...index.texts.map((t) => async () => (await loadText(t.id)).questions),
    ]
    for (const load of sources) {
      if (found.size >= want.size) break
      try {
        take(await load())
      } catch {
        // недоступный файл пропускаем: упражнение из него просто не попадёт в занятие
      }
    }
  }
  return ids.flatMap((id) => {
    const e = found.get(id)
    return e ? [e] : []
  })
}
