import { useState } from 'react'
import { db } from '../../db/db'
import { useProfile } from '../../profile'
import { Button } from '../../ui/Button'
import { Sheet } from '../../ui/Sheet'

const WORD = 'удалить'

/** «Сбросить всё» с подтверждением вводом слова. */
export function ResetSection() {
  const { reload } = useProfile()
  const [open, setOpen] = useState(false)
  const [typed, setTyped] = useState('')
  const [failed, setFailed] = useState(false)
  const ready = typed.trim().toLowerCase() === WORD

  const close = () => {
    setOpen(false)
    setTyped('')
  }

  const wipe = async () => {
    if (!ready) return
    setFailed(false)
    try {
      await db.transaction('rw', db.tables, async () => {
        for (const t of db.tables) await t.clear()
      })
      close()
      await reload()
    } catch {
      setFailed(true)
    }
  }

  return (
    <section className="settings-group" aria-labelledby="settings-reset">
      <h2 id="settings-reset">Сброс</h2>
      <Button block variant="danger" onClick={() => setOpen(true)}>
        Сбросить всё
      </Button>
      <Sheet open={open} onClose={close} label="Сброс данных">
        <h2>Удалить все данные?</h2>
        <p>Прогресс, карточки, записи и настройки на этом устройстве будут удалены. Это нельзя отменить. Сначала сохрани копию.</p>
        <label className="settings-field">
          <span>Слово для подтверждения</span>
          <input
            type="text"
            className="settings-input"
            placeholder="удалить"
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
          />
        </label>
        <p className="caption">Чтобы подтвердить, введи слово «удалить».</p>
        {failed && <p role="alert" className="settings-error">Не получилось удалить — попробуй ещё раз.</p>}
        <Button block variant="danger" disabled={!ready} onClick={() => void wipe()}>
          Удалить всё
        </Button>
        <Button block variant="ghost" onClick={close}>
          Не удалять
        </Button>
      </Sheet>
    </section>
  )
}
