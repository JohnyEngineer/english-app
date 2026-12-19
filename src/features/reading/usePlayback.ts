import { useCallback, useEffect, useRef, useState } from 'react'
import type { ReadingText } from '../../content/schema'
import { db } from '../../db/db'
import { getSettings } from '../../db/kv'
import { assignVoices, listEnglishVoices, pickVoice } from '../../speech/tts'
import { useExerciseSettings } from '../exercises/exerciseHooks'
import { createPlayer, NARRATOR, type Player } from './player'

export type Rate = 0.75 | 1 | 1.25

/** Озвучка текста: play/pause, скорость, номер звучащего предложения. Остановка при размонтировании. */
export function usePlayback(sentences: ReadingText['sentences']) {
  const settings = useExerciseSettings()
  const [rate, setRate] = useState<Rate>(1)
  const [current, setCurrent] = useState(-1)
  const [playing, setPlaying] = useState(false)
  const [failed, setFailed] = useState(false)
  const player = useRef<Player | undefined>(undefined)
  const token = useRef(0)
  const rateTouched = useRef(false)

  useEffect(() => {
    if (settings && !rateTouched.current) setRate(settings.ttsRate)
  }, [settings])

  const pause = useCallback(() => {
    token.current++
    player.current?.stop()
    setPlaying(false)
  }, [])

  useEffect(
    () => () => {
      token.current++
      player.current?.stop()
    },
    [],
  )

  const start = useCallback(
    async (from: number, r: Rate) => {
      const mine = ++token.current
      player.current?.stop()
      setFailed(false)
      setPlaying(true)
      try {
        const [s, all] = [await getSettings(db), await listEnglishVoices()]
        const speakers = [...new Set(sentences.flatMap((x) => (x.speaker ? [x.speaker] : [])))]
        const voices = assignVoices(speakers, all)
        voices.set(NARRATOR, all.find((v) => v.voiceURI === s.voiceURI) ?? pickVoice(all, 'en-US'))
        if (mine !== token.current) return
        const p = createPlayer(sentences, voices, r)
        p.onSentence((i) => {
          if (mine === token.current) setCurrent(i)
        })
        player.current = p
        await p.play(from)
        if (mine !== token.current) return
        setCurrent(-1)
        setPlaying(false)
      } catch {
        if (mine !== token.current) return
        setFailed(true)
        setPlaying(false)
      }
    },
    [sentences],
  )

  const toggle = useCallback(() => {
    if (playing) pause()
    else void start(Math.max(0, current), rate)
  }, [playing, pause, start, current, rate])

  const changeRate = useCallback(
    (r: Rate) => {
      rateTouched.current = true
      setRate(r)
      if (playing) void start(Math.max(0, current), r)
    },
    [playing, start, current],
  )

  return { rate, changeRate, current, setCurrent, playing, failed, toggle }
}
