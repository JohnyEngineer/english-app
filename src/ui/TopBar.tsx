import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { IconButton } from './IconButton'
import { BackIcon, CloseIcon } from './icons'

type Props = {
  /** Подпись или содержимое по центру (например, StepsProgress занятия). */
  title?: ReactNode
  /** Куда ведёт «назад»; без него кнопки нет. */
  backTo?: string
  backLabel?: string
  /** Крестик слева (занятие, повторение); без обработчика кнопки нет. */
  onClose?: () => void
  closeLabel?: string
  /** Действия справа. */
  children?: ReactNode
}

/** Верхняя строка экрана: назад или закрыть, заголовок, действия. */
export function TopBar({ title, backTo, backLabel = 'Назад', onClose, closeLabel = 'Закрыть', children }: Props) {
  return (
    <header className="topbar">
      {backTo && (
        <Link to={backTo} className="icon-btn icon-btn-plain icon-btn-md" aria-label={backLabel} title={backLabel}>
          <BackIcon size={22} />
        </Link>
      )}
      {onClose && <IconButton label={closeLabel} icon={<CloseIcon size={22} />} onClick={onClose} />}
      <div className="topbar-title">{title}</div>
      {children}
    </header>
  )
}
