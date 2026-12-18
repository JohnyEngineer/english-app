import { Button } from './Button'

type Props = { onPlay: () => void | Promise<void>; label?: string; disabled?: boolean }

export function AudioButton({ onPlay, label = 'Послушать', disabled }: Props) {
  return (
    <Button variant="secondary" aria-label={label} disabled={disabled} onClick={() => void onPlay()}>
      <span aria-hidden="true">🔊</span> {label}
    </Button>
  )
}
