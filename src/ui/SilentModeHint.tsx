import { SpeakerOffIcon } from './icons'

export const SILENT_MODE_HINT = 'Не слышно? Выключи беззвучный режим (переключатель сбоку)'

/** Подсказка рядом с первой озвучкой на экране: на iPhone беззвучный режим глушит речь. */
export function SilentModeHint() {
  return (
    <p className="hint">
      <SpeakerOffIcon size={16} />
      <span>{SILENT_MODE_HINT}</span>
    </p>
  )
}
