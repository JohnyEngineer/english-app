import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'

type Props = {
  to: string
  title: string
  /** Строка состояния раздела: «Истории из жизни, шаг 3 из 7», бейдж и т. п. */
  children?: ReactNode
  /** На всю ширину сетки. */
  wide?: boolean
}

/** Плитка раздела на главной (сетка в 2 колонки). */
export function Tile({ to, title, children, wide }: Props) {
  return (
    <Link to={to} className={wide ? 'tile tile-wide' : 'tile'}>
      <span className="tile-title">{title}</span>
      {children && <span className="tile-body">{children}</span>}
    </Link>
  )
}
