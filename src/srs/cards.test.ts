import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { createDb, type AppDb } from '../db/db'
import type { Phrase, Word } from '../content/schema'
import {
  applyCardReview,
  applyQuickSort,
  dueCards,
  hasCards,
  introduceItem,
  setKnown,
} from './cards'

const DAY = 24 * 60 * 60 * 1000
const now = new Date('2026-12-18T10:00:00')

function word(over: Partial<Word> = {}): Word {
  return {
    id: 'w1',
    en: 'run',
    pos: 'verb',
    ipa: '/rʌn/',
    ru: [{ tr: 'бегать' }],
    collocations: [],
    examples: [{ en: 'I run.', ru: 'Я бегаю.' }],
    family: [],
    forms: [],
    register: 'neutral',
    level: 'B1',
    topics: [],
    status: 'reviewed',
    ...over,
  } as Word
}

function phrase(over: Partial<Phrase> = {}): Phrase {
  return {
    id: 'p1',
    en: 'look forward to',
    ru: 'ждать с нетерпением',
    kind: 'verbPreposition',
    example: { en: 'I look forward to it.', ru: 'Жду этого.' },
    level: 'A2',
    topics: [],
    status: 'reviewed',
    ...over,
  } as Phrase
}

let db: AppDb
let n = 0
beforeEach(() => {
  db = createDb(`cards-test-${n++}`)
})

describe('introduceItem', () => {
  it('слово выше уровня пользователя — только recognize', async () => {
    const cards = await introduceItem(db, word({ level: 'C1' }), 'word', 'B1', now)
    expect(cards.map((c) => c.kind)).toEqual(['recognize'])
    expect(await db.cards.count()).toBe(1)
  })

  it('слово с коллокациями на уровне — recall, speak, collocation', async () => {
    const cards = await introduceItem(db, word({ collocations: ['run fast'] }), 'word', 'B2', now)
    expect(cards.map((c) => c.kind).sort()).toEqual(['collocation', 'recall', 'speak'])
    expect(cards[0].id).toBe(`w1:${cards[0].kind}`)
  })

  it('фраза — только recall и speak', async () => {
    const cards = await introduceItem(db, phrase(), 'phrase', 'B1', now)
    expect(cards.map((c) => c.kind).sort()).toEqual(['recall', 'speak'])
  })

  it('повторный вызов не дублирует', async () => {
    await introduceItem(db, word(), 'word', 'B2', now)
    const again = await introduceItem(db, word(), 'word', 'B2', now)
    expect(await db.cards.count()).toBe(2)
    expect(again).toHaveLength(2)
  })
})

describe('applyCardReview', () => {
  it('recognize с оценкой 3 открывает recall и speak, пишет лог', async () => {
    await introduceItem(db, word({ level: 'C1' }), 'word', 'B1', now)
    await applyCardReview(db, 'w1:recognize', 3, now)
    const kinds = (await db.cards.toArray()).map((c) => c.kind).sort()
    expect(kinds).toEqual(['recall', 'recognize', 'speak'])
    const logs = await db.reviewLogs.toArray()
    expect(logs).toEqual([expect.objectContaining({ cardId: 'w1:recognize', rating: 3, at: now.getTime() })])
    const c = await db.cards.get('w1:recognize')
    expect(c!.fsrs.reps).toBe(1)
    expect(c!.due).toBe(c!.fsrs.due)
  })

  it('recognize с оценкой 2 ничего не открывает', async () => {
    await introduceItem(db, word({ level: 'C1' }), 'word', 'B1', now)
    await applyCardReview(db, 'w1:recognize', 2, now)
    expect(await db.cards.count()).toBe(1)
  })

  it('с переданным словом открывает и collocation', async () => {
    const w = word({ level: 'C1', collocations: ['run fast'] })
    await introduceItem(db, w, 'word', 'B1', now)
    await applyCardReview(db, 'w1:recognize', 4, now, w)
    const kinds = (await db.cards.toArray()).map((c) => c.kind).sort()
    expect(kinds).toEqual(['collocation', 'recall', 'recognize', 'speak'])
  })

  it('неизвестная карточка — ошибка', async () => {
    await expect(applyCardReview(db, 'nope:recall', 3, now)).rejects.toThrow()
  })
})

describe('applyQuickSort', () => {
  it('быстро и верно — длинный интервал', async () => {
    await applyQuickSort(db, word(), 'word', { correct: true, elapsedMs: 3000 }, now)
    const cards = await db.cards.toArray()
    expect(cards.map((c) => c.kind).sort()).toEqual(['recall', 'speak'])
    for (const c of cards) expect(c.due).toBeGreaterThan(now.getTime() + 3 * DAY)
    expect(await db.reviewLogs.count()).toBe(2)
  })

  it('верно, но медленно — как Снова', async () => {
    await applyQuickSort(db, word(), 'word', { correct: true, elapsedMs: 12000 }, now)
    for (const c of await db.cards.toArray()) expect(c.due).toBeLessThan(now.getTime() + DAY)
  })

  it('неверно — как Снова', async () => {
    await applyQuickSort(db, phrase(), 'phrase', { correct: false, elapsedMs: 1000 }, now)
    for (const c of await db.cards.toArray()) expect(c.due).toBeLessThan(now.getTime() + DAY)
  })
})

describe('setKnown / hasCards', () => {
  it('known скрывает карточки из dueCards', async () => {
    await introduceItem(db, word(), 'word', 'B2', now)
    const later = new Date(now.getTime() + DAY)
    expect(await dueCards(db, later, 10)).toHaveLength(2)
    await setKnown(db, 'w1', true)
    expect(await dueCards(db, later, 10)).toHaveLength(0)
    const all = await db.cards.toArray()
    expect(all.every((c) => c.suspended && c.known)).toBe(true)
    await setKnown(db, 'w1', false)
    expect(await dueCards(db, later, 10)).toHaveLength(2)
  })

  it('hasCards', async () => {
    expect(await hasCards(db, 'w1')).toBe(false)
    await introduceItem(db, word(), 'word', 'B2', now)
    expect(await hasCards(db, 'w1')).toBe(true)
  })
})

describe('dueCards', () => {
  it('не отдаёт карточки со сроком в будущем', async () => {
    await introduceItem(db, word(), 'word', 'B2', now)
    await db.cards.toCollection().modify((c) => {
      c.due = now.getTime() + DAY
    })
    expect(await dueCards(db, now, 10)).toHaveLength(0)
  })

  it('чередует виды при 3 recall и 3 speak подряд по сроку', async () => {
    for (let i = 0; i < 3; i++) await introduceItem(db, word({ id: `w${i}` }), 'word', 'B2', now)
    await db.cards.toCollection().modify((c) => {
      const i = Number(c.itemId.slice(1))
      c.due = now.getTime() - (c.kind === 'recall' ? 1000 : 500) * 1 + i
    })
    const out = await dueCards(db, now, 10)
    expect(out.map((c) => c.kind)).toEqual(['recall', 'speak', 'recall', 'speak', 'recall', 'speak'])
  })

  it('учитывает limit', async () => {
    for (let i = 0; i < 3; i++) await introduceItem(db, word({ id: `w${i}` }), 'word', 'B2', now)
    expect(await dueCards(db, new Date(now.getTime() + DAY), 4)).toHaveLength(4)
  })
})

describe('раунд правок', () => {
  it('quick sort не трогает уже существующие карточки', async () => {
    await introduceItem(db, word(), 'word', 'B2', now)
    await applyCardReview(db, 'w1:recall', 3, now)
    const before = await db.cards.get('w1:recall')
    const logsBefore = await db.reviewLogs.where('cardId').equals('w1:recall').count()
    await applyQuickSort(db, word(), 'word', { correct: true, elapsedMs: 1000 }, now)
    const after = await db.cards.get('w1:recall')
    expect(after!.fsrs).toEqual(before!.fsrs)
    expect(after!.due).toBe(before!.due)
    expect(await db.reviewLogs.where('cardId').equals('w1:recall').count()).toBe(logsBefore)
    expect((await db.cards.get('w1:speak'))!.fsrs.reps).toBe(0)
  })

  it('повторный introduceItem сохраняет FSRS-состояние', async () => {
    await introduceItem(db, word(), 'word', 'B2', now)
    await applyCardReview(db, 'w1:recall', 3, now)
    const before = await db.cards.get('w1:recall')
    await introduceItem(db, word(), 'word', 'B2', new Date(now.getTime() + DAY))
    const after = await db.cards.get('w1:recall')
    expect(after!.fsrs).toEqual(before!.fsrs)
    expect(after!.due).toBe(before!.due)
  })

  it('recognize 3 не открывает виды, если другой вид уже есть', async () => {
    await introduceItem(db, word({ level: 'C1' }), 'word', 'B1', now)
    await db.cards.add({ ...(await db.cards.get('w1:recognize'))!, id: 'w1:recall', kind: 'recall' })
    await applyCardReview(db, 'w1:recognize', 3, now)
    expect((await db.cards.toArray()).map((c) => c.kind).sort()).toEqual(['recall', 'recognize'])
  })

  it('граница SLOW_MS: 8000 быстро, 8001 медленно', async () => {
    await applyQuickSort(db, word({ id: 'a' }), 'word', { correct: true, elapsedMs: 8000 }, now)
    await applyQuickSort(db, word({ id: 'b' }), 'word', { correct: true, elapsedMs: 8001 }, now)
    expect((await db.cards.get('a:recall'))!.due).toBeGreaterThan(now.getTime() + 3 * DAY)
    expect((await db.cards.get('b:recall'))!.due).toBeLessThan(now.getTime() + DAY)
  })

  it('limit применяется после фильтра suspended', async () => {
    for (let i = 0; i < 3; i++) await introduceItem(db, word({ id: `w${i}` }), 'word', 'B2', now)
    await db.cards.toCollection().modify((c) => {
      c.due = now.getTime() - 1000 + (c.itemId === 'w2' ? 100 : 0)
    })
    await setKnown(db, 'w0', true)
    await setKnown(db, 'w1', true)
    const out = await dueCards(db, now, 2)
    expect(out.map((c) => c.itemId)).toEqual(['w2', 'w2'])
  })

  it('слово уровня пользователя — продуктивные карточки', async () => {
    const cards = await introduceItem(db, word({ level: 'B1', collocations: ['run fast'] }), 'word', 'B1', now)
    expect(cards.map((c) => c.kind).sort()).toEqual(['collocation', 'recall', 'speak'])
  })
})
