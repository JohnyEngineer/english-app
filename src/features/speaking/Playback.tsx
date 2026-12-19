import { useEffect, useState } from 'react'

/** Прослушивание собственной записи. Ссылка на запись освобождается при уходе с экрана. */
export function Playback({ blob, label }: { blob: Blob; label: string }) {
  const [url, setUrl] = useState<string>()
  useEffect(() => {
    if (typeof URL.createObjectURL !== 'function') return
    const u = URL.createObjectURL(blob)
    setUrl(u)
    return () => URL.revokeObjectURL(u)
  }, [blob])
  if (!url) return null
  return <audio className="sp-audio" controls preload="metadata" src={url} aria-label={label} />
}
