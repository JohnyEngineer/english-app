import type { AppDb, CardRow } from '../db/db'
import { levelIndex, type Level } from '../content/levels'
import type { Phrase, Word } from '../content/schema'
import { SLOW_MS } from './grade'
import { newState, review, type Rating } from './scheduler'
import type { CardKind } from './types'

export type { CardKind } from './types'

type Item = Word | Phrase
type ItemType = 'word' | 'phrase'

function collocationsOf(item: Item): string[] {
  return 'collocations' in item ? item.collocations : []
}

/** Виды «продуктивных» карточек элемента (без recognize). */
function productiveKinds(item: Item): CardKind[] {
  const kinds: CardKind[] = ['recall', 'speak']
  if (collocationsOf(item).length > 0) kinds.push('collocation')
  return kinds
}

/** Создаёт недостающие карточки заданных видов; возвращает все карточки этих видов. */
async function ensureCards(
  db: AppDb,
  item: Item,
  itemType: ItemType,
  kinds: CardKind[],
  now: Date,
): Promise<CardRow[]> {
  return db.transaction('rw', db.cards, async () => {
    const out: CardRow[] = []
    for (const kind of kinds) {
      const id = `${item.id}:${kind}`
      const existing = await db.cards.get(id)
      if (existing) {
        out.push(existing)
        continue
      }
      const fsrs = newState(now)
      const row: CardRow = {
        id,
        itemId: item.id,
        itemType,
        kind,
        fsrs,
        due: fsrs.due,
        suspended: false,
        known: false,
      }
      await db.cards.add(row)
      out.push(row)
    }
    return out
  })
}

export async function introduceItem(
  db: AppDb,
  item: Item,
  itemType: ItemType,
  userLevel: Level,
  now: Date,
): Promise<CardRow[]> {
  const kinds: CardKind[] =
    levelIndex(item.level) > levelIndex(userLevel) ? ['recognize'] : productiveKinds(item)
  return ensureCards(db, item, itemType, kinds, now)
}

async function reviewCard(db: AppDb, card: CardRow, rating: Rating, now: Date): Promise<void> {
  const fsrs = review(card.fsrs, rating, now)
  await db.cards.update(card.id, { fsrs, due: fsrs.due })
  await db.reviewLogs.add({ cardId: card.id, rating, at: now.getTime() })
}

/**
 * Если передан `item`, при открытии продуктивных видов учитываются его коллокации;
 * без него создаются только recall и speak.
 */
export async function applyCardReview(
  db: AppDb,
  cardId: string,
  rating: Rating,
  now: Date,
  item?: Item,
): Promise<void> {
  const card = await db.cards.get(cardId)
  if (!card) throw new Error(`Карточка не найдена: ${cardId}`)
  await reviewCard(db, card, rating, now)

  if (card.kind === 'recognize' && rating >= 3) {
    const siblings = await db.cards.where('itemId').equals(card.itemId).toArray()
    if (siblings.every((c) => c.kind === 'recognize')) {
      const stub = item ?? ({ id: card.itemId, level: 'A1' } as Item)
      await ensureCards(db, stub, card.itemType, productiveKinds(stub), now)
    }
  }
}

export async function applyQuickSort(
  db: AppDb,
  item: Item,
  itemType: ItemType,
  r: { correct: boolean; elapsedMs: number },
  now: Date,
): Promise<void> {
  const rating: Rating = r.correct && r.elapsedMs <= SLOW_MS ? 4 : 1
  const kinds: CardKind[] = ['recall', 'speak']
  const existing = new Set((await db.cards.where('itemId').equals(item.id).toArray()).map((c) => c.id))
  const cards = await ensureCards(db, item, itemType, kinds, now)
  // Карточки с историей не трогаем: оценка применяется только к созданным сейчас.
  for (const card of cards) if (!existing.has(card.id)) await reviewCard(db, card, rating, now)
}

export async function setKnown(db: AppDb, itemId: string, known: boolean): Promise<void> {
  await db.cards.where('itemId').equals(itemId).modify({ suspended: known, known })
}

/** `suspended` фильтруется в JS: булевы значения в индексе Dexie ненадёжны. */
export async function dueCards(db: AppDb, now: Date, limit: number): Promise<CardRow[]> {
  const due = (await db.cards.where('due').belowOrEqual(now.getTime()).sortBy('due')).filter(
    (c) => !c.suspended,
  )
  const groups = new Map<CardKind, CardRow[]>()
  for (const c of due) {
    const g = groups.get(c.kind)
    if (g) g.push(c)
    else groups.set(c.kind, [c])
  }
  const lists = [...groups.values()]
  const out: CardRow[] = []
  for (let i = 0; out.length < limit && lists.some((l) => i < l.length); i++) {
    for (const l of lists) {
      if (i < l.length && out.length < limit) out.push(l[i])
    }
  }
  return out
}

export async function hasCards(db: AppDb, itemId: string): Promise<boolean> {
  return (await db.cards.where('itemId').equals(itemId).count()) > 0
}
