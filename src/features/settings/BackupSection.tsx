import { useRef, useState } from 'react'
import { BackupError, exportAll, importAll, validateBackup } from '../../backup/backup'
import { db } from '../../db/db'
import { dayKey } from '../../db/dayKey'
import { getProfile, saveProfile } from '../../db/kv'
import { useProfile } from '../../profile'
import { Button } from '../../ui/Button'
import { Sheet } from '../../ui/Sheet'
import { saveFile } from './saveFile'

const NOT_A_BACKUP = new BackupError('not json').userMessage

type Pending = { data: unknown; hasRecordings: boolean; localRecordings: number }

/** Сохранить копию данных в файл и восстановить из файла. */
export function BackupSection({ onImported }: { onImported: () => void }) {
  const { reload } = useProfile()
  const [withAudio, setWithAudio] = useState(false)
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState<{ text: string; error: boolean }>()
  const [pending, setPending] = useState<Pending>()
  const fileRef = useRef<HTMLInputElement>(null)

  const fail = (e: unknown) =>
    setNote({ text: e instanceof BackupError ? e.userMessage : 'Не получилось — попробуй ещё раз.', error: true })

  const exportNow = async () => {
    setBusy(true)
    setNote(undefined)
    try {
      const now = new Date()
      const backup = await exportAll(db, { includeRecordings: withAudio })
      const file = new File([JSON.stringify(backup)], `english-backup-${dayKey(now)}.json`, { type: 'application/json' })
      if (!(await saveFile(file))) return
      const profile = await getProfile(db)
      if (profile) await saveProfile(db, { ...profile, lastBackupAt: now.getTime() })
      await reload()
      setNote({ text: 'Копия сохранена.', error: false })
    } catch (e) {
      fail(e)
    } finally {
      setBusy(false)
    }
  }

  const choose = async (file: File | undefined) => {
    if (fileRef.current) fileRef.current.value = ''
    if (!file) return
    setNote(undefined)
    try {
      let data: unknown
      try {
        data = JSON.parse(await file.text())
      } catch {
        throw new BackupError('not json')
      }
      const { hasRecordings } = validateBackup(db, data)
      setPending({ data, hasRecordings, localRecordings: await db.recordings.count() })
    } catch (e) {
      fail(e instanceof BackupError ? e : new BackupError('unreadable', NOT_A_BACKUP))
    }
  }

  const replace = async () => {
    if (!pending) return
    setBusy(true)
    try {
      await importAll(db, pending.data)
      setPending(undefined)
      await reload()
      onImported()
      setNote({ text: 'Копия восстановлена.', error: false })
    } catch (e) {
      setPending(undefined)
      fail(e)
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="settings-group" aria-labelledby="settings-backup">
      <h2 id="settings-backup">Копия данных</h2>
      <p className="muted">Файл с прогрессом и карточками. Сохраняй его, чтобы не потерять данные.</p>
      <label className="settings-check">
        <input type="checkbox" checked={withAudio} onChange={(e) => setWithAudio(e.target.checked)} />
        С записями голоса
      </label>
      <Button block variant="secondary" disabled={busy} onClick={() => void exportNow()}>
        Сохранить копию
      </Button>
      <label className="btn btn-secondary btn-block settings-file">
        Восстановить из копии
        <input
          ref={fileRef}
          type="file"
          accept=".json,application/json"
          aria-label="Файл копии"
          className="vh"
          onChange={(e) => void choose(e.target.files?.[0])}
        />
      </label>
      {note && (
        <p role="status" className={note.error ? 'settings-error' : 'muted'}>
          {note.text}
        </p>
      )}
      <Sheet open={pending !== undefined} onClose={() => setPending(undefined)} label="Восстановление из копии">
        <h2>Заменить данные копией?</h2>
        <p>Текущий прогресс и карточки на этом устройстве будут заменены данными из файла. Это нельзя отменить.</p>
        {pending && !pending.hasRecordings && pending.localRecordings > 0 && (
          <p>В копии нет записей голоса, поэтому записи голоса на этом устройстве тоже удалятся.</p>
        )}
        <Button block variant="danger" disabled={busy} onClick={() => void replace()}>
          Заменить данные
        </Button>
        <Button block variant="ghost" onClick={() => setPending(undefined)}>
          Не заменять
        </Button>
      </Sheet>
    </section>
  )
}
