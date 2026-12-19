const SPECIAL: [string, string[]][] = [
  ["won't", ['will not']],
  ["can't", ['cannot']],
  ["let's", ['let us']],
  ["ain't", ['is not']],
]

const NEGATIONS = [
  'do', 'does', 'did', 'is', 'are', 'was', 'were', 'have', 'has', 'had',
  'could', 'should', 'would', 'must', 'need',
]

// 's and 'd are ambiguous (is/has, would/had): every reading is produced, the first is the default.
const PRONOUN_SUFFIXES: [string, string[], string[]][] = [
  ["'m", ['i'], ['am']],
  ["'re", ['you', 'we', 'they'], ['are']],
  ["'ve", ['i', 'you', 'we', 'they'], ['have']],
  ["'d", ['i', 'you', 'we', 'they', 'he', 'she', 'it'], ['would', 'had']],
  ["'ll", ['i', 'you', 'we', 'they', 'he', 'she', 'it'], ['will']],
  ["'s", ['it', 'he', 'she', 'that', 'there', 'what', 'where', 'who', 'here'], ['is', 'has']],
]

// iPhone без автокоррекции: сокращения без апострофа. Совпадающие с настоящими словами
// (its, were, well, ill, id, hell, shell, wed, shed) не трогаем; hes/shes словами не бывают.
const APOSTROPHELESS = new Map<string, string>(
  [
    'dont', 'doesnt', 'didnt', 'cant', 'wont', 'isnt', 'arent', 'wasnt', 'werent', 'havent', 'hasnt', 'hadnt',
    'wouldnt', 'couldnt', 'shouldnt',
  ]
    .map((w): [string, string] => [w, `${w.slice(0, -1)}'t`])
    .concat([
      ['im', "i'm"], ['ive', "i've"], ['youre', "you're"], ['theyre', "they're"], ['weve', "we've"],
      ['youve', "you've"], ['theyve', "they've"], ['thats', "that's"], ['whats', "what's"],
      ['theres', "there's"], ['lets', "let's"], ['hes', "he's"], ['shes', "she's"],
    ]),
)

const CONTRACTIONS = new Map<string, string[]>(SPECIAL)
for (const w of NEGATIONS) CONTRACTIONS.set(`${w}n't`, [`${w} not`])
for (const [suffix, pronouns, readings] of PRONOUN_SUFFIXES) {
  for (const p of pronouns) CONTRACTIONS.set(`${p}${suffix}`, readings.map((r) => `${p} ${r}`))
}

const MAX_VARIANTS = 8

const NUMBER_WORDS = [
  'zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten',
  'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen',
  'eighteen', 'nineteen', 'twenty',
]

function clean(s: string): string[] {
  const t = s
    .toLowerCase()
    .replace(/[’‘ʼ`´]/g, "'")
    .replace(/[“”«»]/g, '"')
    // punctuation -> space, except apostrophes inside words and . , between digits
    .replace(/(?<!\d)[.,]|[.,](?!\d)/g, ' ')
    .replace(/[;:!?"()…—–\-_/\\[\]{}]/g, ' ')
    .replace(/(?<![a-z])'|'(?![a-z])/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  return t === '' ? [] : t.split(' ')
}

/** All readings of the text after contraction expansion (at most 8); the first is the default. */
export function normalizeVariants(s: string): string[] {
  let acc: string[][] = [[]]
  for (const raw of clean(s)) {
    const w = APOSTROPHELESS.get(raw) ?? raw
    const options = CONTRACTIONS.get(w) ?? [w]
    const next: string[][] = []
    for (const prefix of acc) {
      for (const o of options) {
        if (next.length < MAX_VARIANTS) next.push([...prefix, o])
      }
    }
    acc = next
  }
  const out = new Set<string>()
  for (const parts of acc) {
    const joined = parts.join(' ').replace(/\bcan not\b/g, 'cannot')
    out.add(
      joined
        .split(' ')
        .map((w) => (/^\d{1,2}$/.test(w) && Number(w) <= 20 ? NUMBER_WORDS[Number(w)] : w))
        .join(' ')
        .trim(),
    )
  }
  return [...out]
}

export function normalize(s: string): string {
  return normalizeVariants(s)[0]
}

export function words(s: string): string[] {
  const n = normalize(s)
  return n === '' ? [] : n.split(' ')
}

export function wordsVariants(s: string): string[][] {
  return normalizeVariants(s).map((n) => (n === '' ? [] : n.split(' ')))
}
