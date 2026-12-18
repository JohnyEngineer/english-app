const SPECIAL: Record<string, string> = {
  "won't": 'will not',
  "can't": 'cannot',
  "let's": 'let us',
  "ain't": 'is not',
}

const NEGATIONS = [
  'do', 'does', 'did', 'is', 'are', 'was', 'were', 'have', 'has', 'had',
  'could', 'should', 'would', 'must', 'need',
]

const PRONOUN_SUFFIXES: Record<string, string[]> = {
  "'m": ['i'],
  "'re": ['you', 'we', 'they'],
  "'ve": ['i', 'you', 'we', 'they'],
  "'d": ['i', 'you', 'we', 'they', 'he', 'she', 'it'],
  "'ll": ['i', 'you', 'we', 'they', 'he', 'she', 'it'],
  "'s": ['it', 'he', 'she', 'that', 'there', 'what', 'where', 'who', 'here'],
}
const SUFFIX_WORDS: Record<string, string> = {
  "'m": 'am', "'re": 'are', "'ve": 'have', "'d": 'would', "'ll": 'will', "'s": 'is',
}

const CONTRACTIONS: Record<string, string> = { ...SPECIAL }
for (const w of NEGATIONS) CONTRACTIONS[`${w}n't`] = `${w} not`
for (const [suffix, pronouns] of Object.entries(PRONOUN_SUFFIXES)) {
  for (const p of pronouns) CONTRACTIONS[`${p}${suffix}`] = `${p} ${SUFFIX_WORDS[suffix]}`
}

const NUMBER_WORDS = [
  'zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten',
  'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen',
  'eighteen', 'nineteen', 'twenty',
]

export function normalize(s: string): string {
  let t = s
    .toLowerCase()
    .replace(/[’‘ʼ`´]/g, "'")
    .replace(/[“”«»]/g, '"')
    // punctuation -> space, except apostrophes inside words and . , between digits
    .replace(/(?<!\d)[.,]|[.,](?!\d)/g, ' ')
    .replace(/[;:!?"()…—–\-_/\\[\]{}]/g, ' ')
    .replace(/(?<![a-z])'|'(?![a-z])/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

  t = t
    .split(' ')
    .map((w) => CONTRACTIONS[w] ?? w)
    .join(' ')
    .replace(/\bcan not\b/g, 'cannot')

  return t
    .split(' ')
    .map((w) => (/^\d{1,2}$/.test(w) && Number(w) <= 20 ? NUMBER_WORDS[Number(w)] : w))
    .join(' ')
    .trim()
}

export function words(s: string): string[] {
  const n = normalize(s)
  return n === '' ? [] : n.split(' ')
}
