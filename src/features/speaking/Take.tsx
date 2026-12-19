import { Playback } from './Playback'
import type { Kept } from './RecordStep'

/** Блок «Твоя запись»: плеер или пояснение, почему записи нет. */
export function MyTake({ take, label }: { take: Kept | null; label: string }) {
  if (!take) return <p className="muted">Записи нет: сравни образец со своим рассказом по памяти.</p>
  return (
    <div className="sp-take">
      <Playback blob={take.blob} label={label} />
      {!take.saved && (
        <p role="alert" className="ex-error">
          Запись не сохранилась в памяти — её можно послушать только сейчас.
        </p>
      )}
    </div>
  )
}
