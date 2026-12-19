// Иконки интерфейса: линейные, 24×24, цвет — currentColor. Всегда декоративные (aria-hidden):
// имя действия даёт кнопка или ссылка, в которой иконка стоит.
import type { ReactNode, SVGProps } from 'react'

type IconProps = SVGProps<SVGSVGElement> & { size?: number }

function Svg({ size = 24, children, ...rest }: IconProps & { children: ReactNode }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      {...rest}
    >
      {children}
    </svg>
  )
}

export const HomeIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M4 10.5 12 4l8 6.5V19a1 1 0 0 1-1 1h-4.5v-5.5h-5V20H5a1 1 0 0 1-1-1z" />
  </Svg>
)

export const TopicsIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M12 3.5 3.5 8 12 12.5 20.5 8z" />
    <path d="m3.5 12 8.5 4.5 8.5-4.5M3.5 16l8.5 4.5 8.5-4.5" />
  </Svg>
)

export const GrammarIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M5 5.5A2.5 2.5 0 0 1 7.5 3H19v15H7.5A2.5 2.5 0 0 0 5 20.5z" />
    <path d="M5 20.5A2.5 2.5 0 0 0 7.5 23H19v-5" />
  </Svg>
)

export const WordsIcon = (p: IconProps) => (
  <Svg {...p}>
    <rect x="3.5" y="7" width="13" height="14" rx="2.5" />
    <path d="M8 3.5h10a2.5 2.5 0 0 1 2.5 2.5v11" />
  </Svg>
)

export const MoreIcon = (p: IconProps) => (
  <Svg {...p} fill="currentColor" stroke="none">
    <circle cx="5.5" cy="12" r="1.8" />
    <circle cx="12" cy="12" r="1.8" />
    <circle cx="18.5" cy="12" r="1.8" />
  </Svg>
)

export const SpeakerIcon = (p: IconProps) => (
  <Svg strokeWidth={2} {...p}>
    <path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z" fill="currentColor" />
    <path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11" />
  </Svg>
)

export const SpeakerOffIcon = (p: IconProps) => (
  <Svg strokeWidth={2} {...p}>
    <path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z" />
    <path d="m16 9.5 5 5M21 9.5l-5 5" />
  </Svg>
)

export const PlayIcon = (p: IconProps) => (
  <Svg {...p} fill="currentColor" stroke="none">
    <path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.5-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5z" />
  </Svg>
)

export const PauseIcon = (p: IconProps) => (
  <Svg {...p} fill="currentColor" stroke="none">
    <rect x="6" y="5" width="4" height="14" rx="1.2" />
    <rect x="14" y="5" width="4" height="14" rx="1.2" />
  </Svg>
)

export const CloseIcon = (p: IconProps) => (
  <Svg strokeWidth={2.2} {...p}>
    <path d="M6 6l12 12M18 6 6 18" />
  </Svg>
)

export const BackIcon = (p: IconProps) => (
  <Svg strokeWidth={2.2} {...p}>
    <path d="m15 5-7 7 7 7" />
  </Svg>
)

export const ChevronIcon = (p: IconProps) => (
  <Svg strokeWidth={2.2} {...p}>
    <path d="m9 5 7 7-7 7" />
  </Svg>
)

export const ArrowIcon = (p: IconProps) => (
  <Svg strokeWidth={2} {...p}>
    <path d="M5 12h14M13 6l6 6-6 6" />
  </Svg>
)

/** Знаки состояний ответа: верно / опечатка — галочка, почти — «≈», неверно — крест. */
export const CheckIcon = (p: IconProps) => (
  <Svg strokeWidth={3.2} {...p}>
    <path d="m5 12.5 4.5 4.5L19 7.5" />
  </Svg>
)

export const AlmostIcon = (p: IconProps) => (
  <Svg strokeWidth={3.2} {...p}>
    <path d="M5 9.5c2.3-2 4.7-2 7 0s4.7 2 7 0M5 15.5c2.3-2 4.7-2 7 0s4.7 2 7 0" />
  </Svg>
)

export const CrossIcon = (p: IconProps) => (
  <Svg strokeWidth={3.2} {...p}>
    <path d="M7 7l10 10M17 7 7 17" />
  </Svg>
)
