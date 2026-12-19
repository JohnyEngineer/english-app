import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ChevronIcon } from './icons'

/** Группа строк на одном листе (как список настроек iOS). */
export function ListGroup({ children, label }: { children: ReactNode; label?: string }) {
  return (
    <ul className="list-group" aria-label={label}>
      {children}
    </ul>
  )
}

type RowProps = {
  label: ReactNode
  /** Значение справа: «23 карточки», «7». */
  value?: ReactNode
  to?: string
  onClick?: () => void
}

/** Строка группы: ссылка (`to`), кнопка (`onClick`) или просто строка; у нажимаемых — шеврон. */
export function ListRow({ label, value, to, onClick }: RowProps) {
  const inner = (
    <>
      <span className="row-label">{label}</span>
      {value != null && <span className="row-value">{value}</span>}
      {(to || onClick) && <ChevronIcon size={18} className="row-chev" />}
    </>
  )
  return (
    <li>
      {to ? (
        <Link to={to} className="row">
          {inner}
        </Link>
      ) : onClick ? (
        <button type="button" className="row" onClick={onClick}>
          {inner}
        </button>
      ) : (
        <div className="row">{inner}</div>
      )}
    </li>
  )
}
