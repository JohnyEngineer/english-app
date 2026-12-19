import type { ButtonHTMLAttributes, ReactNode } from 'react'

type Props = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children' | 'aria-label'> & {
  /** Имя для экранного диктора — обязательно, на кнопке только иконка. */
  label: string
  icon: ReactNode
  /** plain — без фона; soft — мягкий акцентный фон; solid — залитая акцентом. */
  tone?: 'plain' | 'soft' | 'solid'
  /** md — 44 px, lg — 52 px. */
  size?: 'md' | 'lg'
}

export function IconButton({ label, icon, tone = 'plain', size = 'md', className, type = 'button', ...rest }: Props) {
  const cls = ['icon-btn', `icon-btn-${tone}`, `icon-btn-${size}`, className].filter(Boolean).join(' ')
  return (
    <button type={type} className={cls} aria-label={label} title={label} {...rest}>
      {icon}
    </button>
  )
}
