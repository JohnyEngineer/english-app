import { db } from '../../db/db'
import { UNIT_STEPS, unitStepKey, type UnitStep } from '../../session/context'

/** Ключи прогресса шагов тем (`unit:<id>:<step>`), которые уже есть в базе. */
export async function readUnitKeys(): Promise<Set<string>> {
  const keys = await db.progress.where('key').startsWith('unit:').primaryKeys()
  return new Set(keys)
}

/** Сколько шагов юнита пройдено, из 6. */
export function stepsDone(unitId: string, keys: Set<string>): number {
  return UNIT_STEPS.filter((s) => keys.has(unitStepKey(unitId, s))).length
}

/** Отмечает шаг пройденным: так сборщик занятия видит, что юнит продвинулся. */
export async function markStep(unitId: string, step: UnitStep): Promise<void> {
  await db.progress.put({ key: unitStepKey(unitId, step), value: true, at: Date.now() })
}
