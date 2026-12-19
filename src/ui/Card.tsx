import type { HTMLAttributes } from 'react'

type Props = HTMLAttributes<HTMLElement> & {
  as?: 'div' | 'section' | 'article'
  /** sunken — утопленная (фон страницы) внутри панели, например контекст в GlossPopup. */
  tone?: 'raised' | 'sunken'
}

/** Лист на фоне страницы: без тени, радиус карточки. */
export function Card({ as: Tag = 'div', tone = 'raised', className, ...rest }: Props) {
  return <Tag className={['card', tone === 'sunken' && 'card-sunken', className].filter(Boolean).join(' ')} {...rest} />
}
