import { diffWords, wordDiff, type DiffToken } from './diff'
import { osaDistance } from './distance'
import { wordsVariants } from './normalize'

export type CheckOutcome = 'correct' | 'typo' | 'almost' | 'wrong'
export type CheckResult = { outcome: CheckOutcome; matched: string; diff: DiffToken[]; note?: string }

const ARTICLES = new Set(['a', 'an', 'the'])
const RANK: Record<CheckOutcome, number> = { correct: 3, typo: 2, almost: 1, wrong: 0 }

function sameWords(a: string[], b: string[]): boolean {
  return a.length === b.length && a.every((w, i) => w === b[i])
}

/**
 * One slip: OSA distance exactly 1, but never an end-only difference (work/works,
 * walk/walked, goin/going): that is a grammar ending error, not a typo.
 */
function isTypo(input: string, expected: string): boolean {
  if (expected.startsWith(input) || input.startsWith(expected)) return false
  return osaDistance(input, expected) === 1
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
          note: missing ? `Пропущен артикль «${longer[i]}».` : `Лишний артикль «${longer[i]}».`,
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
  const inputReadings = wordsVariants(input)
  const spelling = opts.spelling === true
  type Best = { outcome: CheckOutcome; note?: string; matched: string; diff: DiffToken[]; cost: number }
  let best: Best | null = null

  for (const variant of accepted) {
    for (const variantWords of wordsVariants(variant)) {
      for (const inputWords of inputReadings) {
        if (variantWords.length === 0 || inputWords.length === 0) continue
        const r = compare(inputWords, variantWords, spelling)
        const diff = diffWords(variantWords, inputWords)
        const cost = diff.filter((t) => t.kind !== 'same').length
        if (
          !best ||
          RANK[r.outcome] > RANK[best.outcome] ||
          (r.outcome === best.outcome && cost < best.cost)
        ) {
          best = { ...r, matched: variant, diff, cost }
        }
      }
    }
  }

  if (!best) {
    return { outcome: 'wrong', matched: accepted[0] ?? '', diff: accepted[0] ? wordDiff(accepted[0], input) : [] }
  }
  const result: CheckResult = { outcome: best.outcome, matched: best.matched, diff: best.diff }
  if (best.note) result.note = best.note
  return result
}
