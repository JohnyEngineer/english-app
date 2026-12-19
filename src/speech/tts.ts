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

export function listEnglishVoices(): Promise<SpeechSynthesisVoice[]> {
  const s = synth()
  if (!s) return Promise.resolve([])
  const now = englishOnly(s.getVoices() ?? [])
  if (now.length) return Promise.resolve(now)
  return new Promise((resolve) => {
    let done = false
    const finish = () => {
      if (done) return
      done = true
      clearTimeout(timer)
      s.removeEventListener?.('voiceschanged', onChange)
      resolve(englishOnly(s.getVoices() ?? []))
    }
    const onChange = () => {
      if (englishOnly(s.getVoices() ?? []).length) finish()
    }
    const timer = setTimeout(finish, 3000)
    s.addEventListener?.('voiceschanged', onChange)
  })
}

/**
 * Озвучивает фразу. Никогда не отклоняется: `true` — фраза прозвучала или её прервали мы сами
 * (`cancel()` даёт ошибку 'interrupted'/'canceled'); `false` — озвучка недоступна или синтез сломался.
 */
export function speak(text: string, o: { voice?: SpeechSynthesisVoice; rate: number }): Promise<boolean> {
  const s = synth()
  const Utter = (globalThis as { SpeechSynthesisUtterance?: typeof SpeechSynthesisUtterance })
    .SpeechSynthesisUtterance
  if (!s || !Utter) return Promise.resolve(false)
  return new Promise((resolve) => {
    if (s.speaking || s.pending) s.cancel()
    const u = new Utter(text)
    if (o.voice) {
      u.voice = o.voice
      u.lang = o.voice.lang
    }
    u.rate = o.rate
    u.onend = () => resolve(true)
    u.onerror = (e) => resolve(e.error === 'interrupted' || e.error === 'canceled')
    s.speak(u)
  })
}

export function cancelSpeech(): void {
  synth()?.cancel()
}
