import { wordDiff, type DiffToken } from './diff'
import { osaDistance } from './distance'
import { words } from './normalize'

export type CheckOutcome = 'correct' | 'typo' | 'almost' | 'wrong'
export type CheckResult = { outcome: CheckOutcome; matched: string; diff: DiffToken[]; note?: string }

const ARTICLES = new Set(['a', 'an', 'the'])
const RANK: Record<CheckOutcome, number> = { correct: 3, typo: 2, almost: 1, wrong: 0 }

function sameWords(a: string[], b: string[]): boolean {
  return a.length === b.length && a.every((w, i) => w === b[i])
}

const sortedLetters = (w: string) => [...w].sort().join('')

/**
 * One slip: OSA distance 1, or a swap of two letters that are not adjacent
 * ("desicion" for "decision": OSA 2, but the same letters, so a scramble not another word).
 */
function isTypo(input: string, expected: string): boolean {
  const d = osaDistance(input, expected)
  if (d === 1) return true
  return d === 2 && input.length === expected.length && sortedLetters(input) === sortedLetters(expected)
}

function compare(
  input: string[],
  variant: string[],
  spelling: boolean,
): { outcome: CheckOutcome; note?: string } {
  if (sameWords(input, variant)) return { outcome: 'correct' }

  if (input.length === variant.length) {
    const diffIdx = input.flatMap((w, i) => (w === variant[i] ? [] : [i]))
    if (diffIdx.length === 1 && !spelling) {
      const i = diffIdx[0]
      if (variant[i].length >= 5 && isTypo(input[i], variant[i])) return { outcome: 'typo' }
    }
    return { outcome: 'wrong' }
  }

  if (Math.abs(input.length - variant.length) === 1) {
    const missing = input.length < variant.length
    const longer = missing ? variant : input
    const shorter = missing ? input : variant
    for (let i = 0; i < longer.length; i++) {
      if (!ARTICLES.has(longer[i])) continue
      if (sameWords([...longer.slice(0, i), ...longer.slice(i + 1)], shorter)) {
        return {
          outcome: 'almost',
          note: missing ? `Пропущен артикль «${longer[i]}»` : `Лишний артикль «${longer[i]}»`,
        }
      }
    }
  }
  return { outcome: 'wrong' }
}

export function checkAnswer(
  input: string,
  accepted: string[],
  opts: { spelling?: boolean } = {},
): CheckResult {
  const inputWords = words(input)
  const spelling = opts.spelling === true
  let best: { outcome: CheckOutcome; note?: string; matched: string; diff: DiffToken[]; cost: number } | null = null

  for (const variant of accepted) {
    const variantWords = words(variant)
    if (variantWords.length === 0 || inputWords.length === 0) continue
    const r = compare(inputWords, variantWords, spelling)
    const diff = wordDiff(variant, input)
    const cost = diff.filter((t) => t.kind !== 'same').length
    if (
      !best ||
      RANK[r.outcome] > RANK[best.outcome] ||
      (r.outcome === best.outcome && cost < best.cost)
    ) {
      best = { ...r, matched: variant, diff, cost }
    }
  }

  if (!best) {
    return { outcome: 'wrong', matched: accepted[0] ?? '', diff: accepted[0] ? wordDiff(accepted[0], input) : [] }
  }
  const result: CheckResult = { outcome: best.outcome, matched: best.matched, diff: best.diff }
  if (best.note) result.note = best.note
  return result
}
