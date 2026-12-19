import { useEffect, useState } from 'react'
import { loadText } from '../../content/loader'
import type { ReadingText } from '../../content/schema'
import { AudioButton } from '../../ui/AudioButton'
import { Button } from '../../ui/Button'
import { SilentModeHint } from '../../ui/SilentModeHint'
import { useSpeaker } from '../exercises/exerciseHooks'

/**
 * ЗАГЛУШКА блока «Ввод» до Task 22 (ruling R5): текст целиком и «Готово».
 * Task 22 заменяет этот компонент в SessionRunner на ReadingView.
 */
export function ReadingStub({ textId, mode, onDone }: { textId: string; mode: 'read' | 'listen'; onDone: () => void }) {
  const [text, setText] = useState<ReadingText>()
  const [error, setError] = useState<unknown>()
  const speak = useSpeaker()

  useEffect(() => {
    let alive = true
    loadText(textId).then(
      (t) => alive && setText(t),
      (e: unknown) => alive && setError(e),
    )
    return () => {
      alive = false
    }
  }, [textId])

  if (error) throw error
  if (!text) return <p role="status">Загрузка…</p>
  const paras = [...new Set(text.sentences.map((s) => s.para))].map((p) =>
    text.sentences.filter((s) => s.para === p).map((s) => s.en).join(' '),
  )
  return (
    <section className="ss-stub">
      <h1>{mode === 'read' ? 'Чтение' : 'Аудирование'}</h1>
      <h2 className="en" lang="en">{text.title}</h2>
      {mode === 'listen' && (
        <>
          <AudioButton label={`Послушать ${text.title}`} onPlay={() => speak(paras.join(' '))} />
          <SilentModeHint />
        </>
      )}
      <div className="reading-text" lang="en">
        {paras.map((p, i) => (
          <p key={i}>{p}</p>
        ))}
      </div>
      <Button block onClick={onDone}>
        Готово
      </Button>
    </section>
  )
}
