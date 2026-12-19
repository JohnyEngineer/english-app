import { useCallback, useEffect, useState } from 'react'
import { db } from '../../db/db'
import { getSettings, settingsSnapshot, type Settings } from '../../db/kv'
import { currentVoices, pickVoice, speak } from '../../speech/tts'

/** Настройки приложения; `undefined`, пока не прочитаны из базы. */
export function useExerciseSettings(): Settings | undefined {
  const [settings, setSettings] = useState<Settings>()
  useEffect(() => {
    let alive = true
    void getSettings(db).then((s) => {
      if (alive) setSettings(s)
    })
    return () => {
      alive = false
    }
  }, [])
  return settings
}

/** Голос рассказчика из настроек (или en-US), без ожидания: из уже загруженных настроек и голосов. */
export function narratorVoice(voiceURI: string | undefined): SpeechSynthesisVoice | undefined {
  const voices = currentVoices()
  return voices.find((v) => v.voiceURI === voiceURI) ?? pickVoice(voices, 'en-US')
}

/**
 * Озвучка английского текста со скоростью и голосом из настроек. `speechSynthesis.speak` вызывается
 * синхронно, в том же нажатии (иначе iPhone может не пропустить звук): настройки и голоса берутся из
 * памяти, а не из базы.
 */
export function useSpeaker(): (text: string) => Promise<void> {
  return useCallback((text: string) => {
    const s = settingsSnapshot()
    return speak(text, { voice: narratorVoice(s.voiceURI), rate: s.ttsRate }).then(() => {})
  }, [])
}
