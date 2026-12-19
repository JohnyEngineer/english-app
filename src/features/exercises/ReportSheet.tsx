import { useState } from 'react'
import { Button } from '../../ui/Button'
import { Sheet } from '../../ui/Sheet'

type Props = { open: boolean; onClose: () => void; onSend: (text: string) => void | Promise<void> }

/** Форма «Сообщить об ошибке в задании»: одно поле комментария. */
export function ReportSheet({ open, onClose, onSend }: Props) {
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)

  const send = async () => {
    setBusy(true)
    try {
      await onSend(text.trim())
      setText('')
      onClose()
    } finally {
      setBusy(false)
    }
  }

  return (
    <Sheet open={open} onClose={onClose} label="Сообщить об ошибке в задании">
      <div className="ex-report">
        <label className="ex-field">
          <span className="caption">Что не так в задании?</span>
          <textarea
            className="ex-input"
            rows={3}
            value={text}
            onChange={(e) => setText(e.target.value)}
            autoCapitalize="off"
            spellCheck={false}
          />
        </label>
        <Button block disabled={busy || text.trim() === ''} onClick={() => void send()}>
          Отправить
        </Button>
      </div>
    </Sheet>
  )
}
