import { speak } from '../../speech/tts'
import type { ReadingText } from '../../content/schema'

type Voices = Map<string, SpeechSynthesisVoice | undefined>

/** Ключ голоса рассказчика (предложения без `speaker`) в карте голосов. */
export const NARRATOR = ''

export type Player = {
  /**
   * Озвучивает предложения по очереди с `from`; завершается в конце текста или после `stop()`.
   * Отклоняется, если синтез речи не сработал (дальше не идёт).
   */
  play(from?: number): Promise<void>
  /** Останавливает озвучку (идущую фразу обрывает, только если она звучит). */
  stop(): void
  /** Один обработчик: вызывается с индексом предложения перед его озвучкой. */
  onSentence(cb: (i: number) => void): void
}

/** Прерывает текущую фразу, если синтезатор что-то говорит. */
export function stopSpeaking(): void {
  const s = typeof window !== 'undefined' ? (window as { speechSynthesis?: SpeechSynthesis }).speechSynthesis : undefined
  if (s && (s.speaking || s.pending)) s.cancel()
}

/** Плеер текста: голос берётся по `speaker` предложения, иначе голос рассказчика (`NARRATOR`). */
export function createPlayer(sentences: ReadingText['sentences'], voices: Voices, rate: number): Player {
  let cb: (i: number) => void = () => {}
  let run = 0
  return {
    onSentence(f) {
      cb = f
    },
    stop() {
      run++
      stopSpeaking()
    },
    async play(from = 0) {
      const mine = ++run
      for (let i = Math.max(0, from); i < sentences.length; i++) {
        if (mine !== run) return
        const s = sentences[i]
        cb(i)
        if (mine !== run) return // обработчик мог остановить плеер
        const voice = (s.speaker !== undefined ? voices.get(s.speaker) : undefined) ?? voices.get(NARRATOR)
        const ok = await speak(s.en, { voice, rate })
        if (!ok && mine === run) throw new Error('speech synthesis failed')
      }
    },
  }
}
