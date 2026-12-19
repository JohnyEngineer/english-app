import { useCallback, useEffect, useState } from 'react'
import { db } from '../../db/db'
import { getSettings, type Settings } from '../../db/kv'
import { listEnglishVoices, pickVoice, speak } from '../../speech/tts'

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

/** Озвучка английского текста со скоростью и голосом из настроек (читаются в момент нажатия). */
export function useSpeaker(): (text: string) => Promise<void> {
  return useCallback(async (text: string) => {
    const s = await getSettings(db)
    const voices = await listEnglishVoices()
    const voice = voices.find((v) => v.voiceURI === s.voiceURI) ?? pickVoice(voices, 'en-US')
    await speak(text, { voice, rate: s.ttsRate })
  }, [])
}
