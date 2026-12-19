export type Accent = 'en-US' | 'en-GB' | 'en-AU' | 'en-IE' | 'en-ZA' | 'en-IN'

export const ACCENT_ORDER: readonly Accent[] = ['en-US', 'en-GB', 'en-AU', 'en-IE', 'en-ZA', 'en-IN']

// Voices verified on the user's iPhone (English and Russian-localized names).
const PREFERRED: Record<Accent, string[]> = {
  'en-US': ['samantha', 'саманта'],
  'en-GB': ['daniel', 'дэниэл', 'дэниел'],
  'en-AU': ['karen', 'карен'],
  'en-IE': ['moira', 'мойра'],
  'en-ZA': ['tessa', 'тесса'],
  'en-IN': ['rishi', 'риши'],
}

// iOS novelty voices (labelled en-US); matched against voiceURI tail or name.
const NOVELTY = [
  'albert', 'bad news', 'badnews', 'bahh', 'bells', 'boing', 'bubbles', 'cellos', 'deranged',
  'fred', 'good news', 'goodnews', 'hysterical', 'jester', 'junior', 'kathy', 'organ', 'princess',
  'ralph', 'superstar', 'trinoids', 'whisper', 'wobble', 'zarvox',
  'плохие новости', 'хорошие новости', 'пузырьки', 'колокола', 'колокольчики', 'виолончели',
  'орган', 'шепот', 'шёпот', 'бух', 'бэ', 'альберт', 'фред', 'джуниор', 'ральф', 'тринойды',
  'зарвокс', 'шут', 'суперзвезда', 'качели', 'бе-е-е',
  // так их называют Safari и Chrome на Mac с русским интерфейсом
  'бах', 'виолончель', 'воббл', 'колокольчик', 'кэти', 'прыг-скок', 'триноид', 'шутник',
]

// голоса Eloquence: на iPhone узнаются по voiceURI, на Mac — по имени («Eddy (английский (Великобритания))»)
const ELOQUENCE = ['eddy', 'flo', 'grandma', 'grandpa', 'reed', 'rocko', 'sandy', 'shelley']

function normLang(lang: string): string {
  return lang.replace('_', '-').toLowerCase()
}

function isNovelty(v: SpeechSynthesisVoice): boolean {
  const uri = (v.voiceURI ?? '').toLowerCase()
  if (uri.includes('com.apple.eloquence')) return true
  const tail = uri.startsWith('com.apple.speech.synthesis.voice.')
    ? uri.slice('com.apple.speech.synthesis.voice.'.length)
    : ''
  const name = (v.name ?? '').toLowerCase()
  const base = name.split(' (')[0].trim()
  if (ELOQUENCE.includes(base)) return true
  return NOVELTY.some((n) => name === n || base === n || (tail !== '' && tail === n.replace(/ /g, '')))
}

/** Голоса для выбора в настройках: без «шуточных» голосов iOS; уже выбранный голос остаётся в списке. */
export function pickableVoices(voices: SpeechSynthesisVoice[], chosenURI?: string): SpeechSynthesisVoice[] {
  return voices.filter((v) => !isNovelty(v) || v.voiceURI === chosenURI)
}

export function pickVoice(voices: SpeechSynthesisVoice[], accent: Accent): SpeechSynthesisVoice | undefined {
  const target = accent.toLowerCase()
  const ofAccent = voices.filter((v) => normLang(v.lang) === target)
  const preferred = PREFERRED[accent]
  const verified = ofAccent.find((v) => {
    const uri = (v.voiceURI ?? '').toLowerCase()
    const name = (v.name ?? '').toLowerCase()
    return preferred.some((p) => uri.includes(p) || name.includes(p))
  })
  if (verified) return verified
  const plain = ofAccent.filter((v) => !isNovelty(v))
  return plain.find((v) => v.localService) ?? plain[0] ?? ofAccent[0]
}

export function assignVoices(
  speakers: string[],
  voices: SpeechSynthesisVoice[],
): Map<string, SpeechSynthesisVoice | undefined> {
  const available = ACCENT_ORDER.map((a) => pickVoice(voices, a)).filter(
    (v): v is SpeechSynthesisVoice => v !== undefined,
  )
  const result = new Map<string, SpeechSynthesisVoice | undefined>()
  let i = 0
  for (const s of speakers) {
    if (result.has(s)) continue
    result.set(s, available.length ? available[i % available.length] : undefined)
    i++
  }
  return result
}

function synth(): SpeechSynthesis | undefined {
  return typeof window !== 'undefined' ? (window as { speechSynthesis?: SpeechSynthesis }).speechSynthesis : undefined
}

function englishOnly(all: SpeechSynthesisVoice[]): SpeechSynthesisVoice[] {
  return all.filter((v) => /^en[-_]/i.test(v.lang))
}

let lastVoices: SpeechSynthesisVoice[] = []

/**
 * Английские голоса без ожидания: `getVoices()` синхронный, а если список ещё пуст — последний
 * непустой. Нужен в обработчике нажатия: `speak` должен вызываться синхронно, без await.
 */
export function currentVoices(): SpeechSynthesisVoice[] {
  const now = englishOnly(synth()?.getVoices?.() ?? [])
  if (now.length) lastVoices = now
  return lastVoices
}

export function listEnglishVoices(): Promise<SpeechSynthesisVoice[]> {
  const s = synth()
  if (!s) return Promise.resolve([])
  const live = () => {
    const list = englishOnly(s.getVoices() ?? [])
    if (list.length) lastVoices = list
    return list
  }
  const now = live()
  if (now.length) return Promise.resolve(now)
  return new Promise((resolve) => {
    let done = false
    const finish = () => {
      if (done) return
      done = true
      clearTimeout(timer)
      s.removeEventListener?.('voiceschanged', onChange)
      resolve(live())
    }
    const onChange = () => {
      if (englishOnly(s.getVoices() ?? []).length) finish()
    }
    const timer = setTimeout(finish, 3000)
    s.addEventListener?.('voiceschanged', onChange)
  })
}

/** После `cancel()` iPhone теряет фразу, сказанную сразу же: следующая ждёт столько (спайк). */
const AFTER_CANCEL_MS = 150
let lastCancelAt = -Infinity
/** Фраза, ждущая конца паузы после `cancel()`: новая фраза её заменяет. */
let waiting: { timer: ReturnType<typeof setTimeout>; resolve: (ok: boolean) => void } | undefined

/** Прерывает озвучку, только если синтезатор что-то говорит или собирается (спайк). */
export function cancelSpeech(): void {
  const s = synth()
  if (waiting) {
    clearTimeout(waiting.timer)
    waiting.resolve(true)
    waiting = undefined
  }
  if (s && (s.speaking || s.pending)) {
    s.cancel()
    lastCancelAt = Date.now()
  }
}

/** Страховка: если ни `end`, ни `error` не пришли, фраза считается несостоявшейся. */
function safetyMs(text: string, rate: number): number {
  return Math.max(4000, ((text.length / 8) * 1000) / rate)
}

/**
 * Озвучивает фразу. Никогда не отклоняется: `true` — фраза прозвучала или её прервали мы сами
 * (`cancel()` даёт ошибку 'interrupted'/'canceled', новая фраза заменила ждущую); `false` — озвучка
 * недоступна, синтез сломался или не ответил за отведённое время.
 *
 * Если ничего не звучит, `speechSynthesis.speak` вызывается синхронно — в том же нажатии, иначе iPhone
 * может её не пропустить. Если пришлось прервать звучащую фразу, новая начинается через 150 мс.
 */
export function speak(text: string, o: { voice?: SpeechSynthesisVoice; rate: number }): Promise<boolean> {
  const s = synth()
  const Utter = (globalThis as { SpeechSynthesisUtterance?: typeof SpeechSynthesisUtterance })
    .SpeechSynthesisUtterance
  if (!s || !Utter) return Promise.resolve(false)
  cancelSpeech()
  return new Promise((resolve) => {
    let settled = false
    const settle = (ok: boolean) => {
      if (settled) return
      settled = true
      clearTimeout(safety)
      resolve(ok)
    }
    const u = new Utter(text)
    if (o.voice) {
      u.voice = o.voice
      u.lang = o.voice.lang
    }
    u.rate = o.rate
    u.onend = () => settle(true)
    u.onerror = (e) => settle(e.error === 'interrupted' || e.error === 'canceled')
    const wait = lastCancelAt + AFTER_CANCEL_MS - Date.now()
    const safety = setTimeout(() => settle(false), safetyMs(text, o.rate))
    if (wait <= 0) {
      s.speak(u)
      return
    }
    const w = {
      timer: setTimeout(() => {
        if (waiting === w) waiting = undefined
        s.speak(u)
      }, wait),
      resolve: settle,
    }
    waiting = w
  })
}
