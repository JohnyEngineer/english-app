export type AsrErrorCode = 'not-allowed' | 'no-speech' | 'network' | 'unsupported' | 'aborted' | 'other'

const MESSAGES: Record<AsrErrorCode, string> = {
  'not-allowed': 'Разреши доступ к микрофону в настройках Safari.',
  'no-speech': 'Ничего не слышно — попробуй ещё раз.',
  network: 'Для распознавания речи нужен интернет. Проверь подключение.',
  unsupported: 'Распознавание речи не поддерживается на этом устройстве.',
  aborted: 'Не получилось распознать — попробуй ещё раз.',
  other: 'Не получилось распознать — попробуй ещё раз.',
}

export class AsrError extends Error {
  code: AsrErrorCode
  userMessage: string
  constructor(code: AsrErrorCode) {
    super(`ASR error: ${code}`)
    this.name = 'AsrError'
    this.code = code
    this.userMessage = MESSAGES[code]
  }
}

const MIN_GAP_MS = 1000
const ATTEMPT_TIMEOUT_MS = 15000

let active = false
let lastEndAt = 0

type Recognition = {
  lang: string
  interimResults: boolean
  continuous: boolean
  maxAlternatives: number
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null
  onerror: ((e: { error: string }) => void) | null
  onend: (() => void) | null
  start(): void
  abort?(): void
}
type RecognitionCtor = new () => Recognition

function getCtor(): RecognitionCtor | undefined {
  if (typeof window === 'undefined') return undefined
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor }
  return w.SpeechRecognition ?? w.webkitSpeechRecognition
}

export function isAsrSupported(): boolean {
  return getCtor() !== undefined
}

/** True while a recognizeOnce call is in progress (the mic is busy). */
export function isAsrActive(): boolean {
  return active
}

function mapError(code: string): AsrErrorCode {
  switch (code) {
    case 'not-allowed':
    case 'service-not-allowed':
      return 'not-allowed'
    case 'no-speech':
      return 'no-speech'
    case 'network':
      return 'network'
    case 'aborted':
      return 'aborted'
    default:
      return 'other'
  }
}

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))

/**
 * Ждёт, пока с конца последнего распознавания пройдёт ≥ 1 с: раньше микрофон на iPhone ещё занят
 * (новое распознавание падает с 'aborted', запись получается пустой — спайк).
 */
export async function waitForMicGap(): Promise<void> {
  const wait = lastEndAt + MIN_GAP_MS - Date.now()
  if (wait > 0) await sleep(wait)
}

function attempt(Ctor: RecognitionCtor, lang: string, maxAlternatives: number): Promise<string[]> {
  return new Promise((resolve, reject) => {
    const rec = new Ctor()
    rec.lang = lang
    rec.interimResults = false
    rec.continuous = false
    rec.maxAlternatives = maxAlternatives
    let transcripts: string[] | null = null
    let error: AsrErrorCode | null = null
    let settled = false
    const timer = setTimeout(() => {
      if (settled) return
      settled = true
      lastEndAt = Date.now()
      try {
        rec.abort?.()
      } catch {
        // ignore
      }
      reject(new AsrError('other'))
    }, ATTEMPT_TIMEOUT_MS)
    const settle = (fn: () => void) => {
      lastEndAt = Date.now()
      if (settled) return
      settled = true
      clearTimeout(timer)
      fn()
    }
    rec.onresult = (e) => {
      const last = e.results[e.results.length - 1]
      transcripts = Array.from({ length: last.length }, (_, i) => last[i].transcript)
    }
    rec.onerror = (e) => {
      error = mapError(e.error)
    }
    rec.onend = () =>
      settle(() => {
        if (error) reject(new AsrError(error))
        else if (transcripts && transcripts.length) resolve(transcripts)
        else reject(new AsrError('no-speech'))
      })
    try {
      rec.start()
    } catch {
      settle(() => reject(new AsrError('other')))
    }
  })
}

export async function recognizeOnce(o: { lang?: string; maxAlternatives?: number } = {}): Promise<string[]> {
  const Ctor = getCtor()
  if (!Ctor) throw new AsrError('unsupported')
  const lang = o.lang ?? 'en-US'
  const max = o.maxAlternatives ?? 3
  active = true
  try {
    await waitForMicGap()
    try {
      return await attempt(Ctor, lang, max)
    } catch (e) {
      if (!(e instanceof AsrError) || e.code !== 'aborted') throw e
      await sleep(MIN_GAP_MS)
      return await attempt(Ctor, lang, max)
    }
  } finally {
    active = false
  }
}
