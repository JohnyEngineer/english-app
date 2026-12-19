import { IconButton } from './IconButton'
import { SpeakerIcon } from './icons'

type Props = { onPlay: () => void | Promise<void>; label?: string; disabled?: boolean }

/** Круглая кнопка озвучки. `label` — имя для диктора, например «Послушать decide». */
export function AudioButton({ onPlay, label = 'Послушать', disabled }: Props) {
  return (
    <IconButton
      label={label}
      icon={<SpeakerIcon />}
      tone="soft"
      size="lg"
      disabled={disabled}
      onClick={() => void onPlay()}
    />
  )
}
