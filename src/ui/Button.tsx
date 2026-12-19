import type { ButtonHTMLAttributes } from 'react'
import { Link, type LinkProps } from 'react-router-dom'

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger'

type Common = {
  variant?: ButtonVariant
  /** Растянуть на всю ширину (главные действия экрана). */
  block?: boolean
}

function classes({ variant = 'primary', block }: Common, extra?: string): string {
  return ['btn', `btn-${variant}`, block && 'btn-block', extra].filter(Boolean).join(' ')
}

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & Common

export function Button({ variant, block, className, type = 'button', ...rest }: ButtonProps) {
  return <button type={type} className={classes({ variant, block }, className)} {...rest} />
}

/** Переход на другой экран, оформленный как кнопка. */
export function ButtonLink({ variant, block, className, ...rest }: LinkProps & Common) {
  return <Link className={classes({ variant, block }, className)} {...rest} />
}
