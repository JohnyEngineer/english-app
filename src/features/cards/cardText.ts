import type { Phrase, Pos, Word } from '../../content/schema'
import { review, type Rating } from '../../srs/scheduler'
import type { FsrsState } from '../../srs/types'

export type Item = Word | Phrase
export type ItemType = 'word' | 'phrase'

export const itemTypeOf = (item: Item): ItemType => ('pos' in item ? 'word' : 'phrase')

/** Русский перевод для показа: переводы слова через запятую или перевод фразы. */
export function ruText(item: Item): string {
  return 'pos' in item ? item.ru.map((r) => r.tr).join(', ') : item.ru
}

export const POS_LABEL: Record<Pos, string> = {
  noun: 'сущ.',
  verb: 'глагол',
  adjective: 'прил.',
  adverb: 'нареч.',
  preposition: 'предлог',
  conjunction: 'союз',
  pronoun: 'мест.',
  determiner: 'определитель',
  phrasalVerb: 'фразовый глагол',
  idiom: 'идиома',
  interjection: 'межд.',
  number: 'числит.',
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/**
 * Сочетание слова с пропуском на месте слова (или его формы). `seed` выбирает среди подходящих
 * сочетаний (число повторений карточки), чтобы карточка не повторяла одно и то же.
 * `undefined`, если у слова нет сочетания, в котором оно встречается.
 */
export function collocationGap(item: Item, seed: number): { text: string; answer: string } | undefined {
  if (!('collocations' in item)) return undefined
  // длинные формы первыми: «decided» раньше «decide»
  const tokens = [item.en, ...item.forms].sort((a, b) => b.length - a.length)
  const re = new RegExp(`(^|[^A-Za-z'])(${tokens.map(escapeRe).join('|')})(?![A-Za-z'])`, 'i')
  const matches = item.collocations.flatMap((c) => {
    const m = re.exec(c)
    return m ? [{ text: `${c.slice(0, m.index + m[1].length)}___${c.slice(m.index + m[1].length + m[2].length)}`, answer: m[2] }] : []
  })
  return matches.length > 0 ? matches[seed % matches.length] : undefined
}

/** Русская форма слова для числа: 1 день, 2 дня, 5 дней. */
export function plural(n: number, one: string, few: string, many: string): string {
  const m100 = n % 100
  const m10 = n % 10
  if (m100 >= 11 && m100 <= 14) return many
  if (m10 === 1) return one
  return m10 >= 2 && m10 <= 4 ? few : many
}

const MIN = 60_000
const HOUR = 60 * MIN
const DAY = 24 * HOUR

/** Короткая подпись интервала под кнопкой оценки: «10 мин», «3 ч», «2 дня», «2 мес.». */
export function intervalLabel(ms: number): string {
  if (ms < HOUR) return `${Math.max(1, Math.round(ms / MIN))} мин`
  if (ms < DAY) return `${Math.round(ms / HOUR)} ч`
  const days = Math.round(ms / DAY)
  if (days < 30) return `${days} ${plural(days, 'день', 'дня', 'дней')}`
  if (days < 365) return `${Math.round(days / 30)} мес.`
  return `${Math.round(days / 365)} г.`
}

/** Когда карточка вернётся при каждой оценке (без записи). Сдвиг FSRS случайный, поэтому подпись приблизительная. */
export function ratingHints(fsrs: FsrsState, now: Date): Record<Rating, string> {
  const at = (r: Rating) => intervalLabel(review(fsrs, r, now).due - now.getTime())
  return { 1: at(1), 2: at(2), 3: at(3), 4: at(4) }
}
