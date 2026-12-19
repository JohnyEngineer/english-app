import { useState } from 'react'
import { db, type ReportRow } from '../../db/db'
import { dayKey } from '../../db/dayKey'
import { Button } from '../../ui/Button'

const KIND: Record<ReportRow['kind'], string> = {
  contentError: 'Ошибка в задании',
  acceptedCandidate: 'Вариант ответа',
}

export function reportsText(rows: ReportRow[]): string {
  return rows
    .map((r) => `${dayKey(new Date(r.at))} · ${KIND[r.kind]} · ${r.itemId}\n${r.text}`)
    .join('\n\n')
}

/** Жалобы на задания и «мой ответ тоже верный» — копируются в буфер, чтобы отправить автору материала. */
export function ReportsSection() {
  const [note, setNote] = useState<string>()

  const copy = async () => {
    const rows = await db.reports.orderBy('at').toArray()
    if (rows.length === 0) return setNote('Пока нет жалоб и вариантов ответов.')
    try {
      await navigator.clipboard.writeText(reportsText(rows))
      setNote('Скопировано.')
    } catch {
      setNote('Не удалось скопировать — попробуй ещё раз.')
    }
  }

  return (
    <section className="settings-group" aria-labelledby="settings-reports">
      <h2 id="settings-reports">Жалобы и варианты ответов</h2>
      <p className="muted">Здесь собраны твои сообщения об ошибках в заданиях и ответы, отмеченные как верные. Скопируй и отправь их, чтобы материал стал лучше.</p>
      <Button block variant="secondary" onClick={() => void copy()}>
        Скопировать жалобы и варианты ответов
      </Button>
      {note && <p role="status" className="muted">{note}</p>}
    </section>
  )
}
