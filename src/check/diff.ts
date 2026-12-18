import { words } from './normalize'

/**
 * same: word matches; missing: expected word absent from the answer (text = expected word);
 * extra: answer word not expected (text = answer word); wrong: answer word in place of
 * an expected one (text = answer word).
 */
export type DiffToken = { text: string; kind: 'same' | 'missing' | 'extra' | 'wrong' }

export function wordDiff(expected: string, actual: string): DiffToken[] {
  return diffWords(words(expected), words(actual))
}

export function diffWords(e: string[], a: string[]): DiffToken[] {
  const n = e.length
  const m = a.length
  const lcs: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0))
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      lcs[i][j] = e[i] === a[j] ? lcs[i + 1][j + 1] + 1 : Math.max(lcs[i + 1][j], lcs[i][j + 1])
    }
  }

  const out: DiffToken[] = []
  let gapE: string[] = []
  let gapA: string[] = []
  const flush = () => {
    const pairs = Math.min(gapE.length, gapA.length)
    for (let k = 0; k < pairs; k++) out.push({ text: gapA[k], kind: 'wrong' })
    for (let k = pairs; k < gapE.length; k++) out.push({ text: gapE[k], kind: 'missing' })
    for (let k = pairs; k < gapA.length; k++) out.push({ text: gapA[k], kind: 'extra' })
    gapE = []
    gapA = []
  }

  let i = 0
  let j = 0
  while (i < n || j < m) {
    if (i < n && j < m && e[i] === a[j]) {
      flush()
      out.push({ text: e[i], kind: 'same' })
      i++
      j++
    } else if (j >= m || (i < n && lcs[i + 1][j] >= lcs[i][j + 1])) {
      gapE.push(e[i++])
    } else {
      gapA.push(a[j++])
    }
  }
  flush()
  return out
}
