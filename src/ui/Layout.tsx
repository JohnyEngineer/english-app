import { useEffect, useRef, useState } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { ErrorBoundary } from './ErrorBoundary'
import { ChevronIcon, GrammarIcon, HomeIcon, MoreIcon, TopicsIcon, WordsIcon } from './icons'
import { useScrollTop } from './useScrollTop'

const MAIN_LINKS = [
  { to: '/', label: 'Главная', end: true, Icon: HomeIcon },
  { to: '/topics', label: 'Темы', end: false, Icon: TopicsIcon },
  { to: '/grammar', label: 'Грамматика', end: false, Icon: GrammarIcon },
  { to: '/words', label: 'Слова', end: false, Icon: WordsIcon },
] as const

const MORE_LINKS = [
  { to: '/reading', label: 'Чтение' },
  { to: '/progress', label: 'Прогресс' },
  { to: '/settings', label: 'Настройки' },
] as const

/** Экраны без нижней навигации (занятие): панели результата и оценки прижимаются к низу экрана. */
const BARE_PATHS = ['/session']

const inMore = (pathname: string) => MORE_LINKS.some((l) => pathname === l.to || pathname.startsWith(`${l.to}/`))

export function Layout() {
  const { pathname } = useLocation()
  const [moreOpen, setMoreOpen] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)
  const moreRef = useRef<HTMLButtonElement>(null)

  const bare = BARE_PATHS.includes(pathname)
  useScrollTop(pathname)

  useEffect(() => setMoreOpen(false), [pathname])

  useEffect(() => {
    if (!moreOpen) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      setMoreOpen(false)
      moreRef.current?.focus()
    }
    const onPointer = (e: PointerEvent) => {
      const t = e.target as Node
      if (menuRef.current?.contains(t) || moreRef.current?.contains(t)) return
      setMoreOpen(false)
    }
    document.addEventListener('keydown', onKey)
    document.addEventListener('pointerdown', onPointer)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('pointerdown', onPointer)
    }
  }, [moreOpen])

  return (
    <div className={bare ? 'layout layout-bare' : 'layout'}>
      <main className="page layout-main">
        {/* key: после перехода на другой маршрут ошибка сбрасывается */}
        <ErrorBoundary key={pathname}>
          <Outlet />
        </ErrorBoundary>
      </main>
      {!bare && (
        <>
          <div className="more-menu" id="more-menu" ref={menuRef} hidden={!moreOpen}>
            <ul>
              {MORE_LINKS.map((l) => (
                <li key={l.to}>
                  <NavLink to={l.to}>
                    <span>{l.label}</span>
                    <ChevronIcon size={18} />
                  </NavLink>
                </li>
              ))}
            </ul>
          </div>
          <nav className="bottom-nav" aria-label="Основная навигация">
            {MAIN_LINKS.map(({ to, label, end, Icon }) => (
              <NavLink key={to} to={to} end={end}>
                <Icon />
                <span>{label}</span>
              </NavLink>
            ))}
            <button
              ref={moreRef}
              type="button"
              className={inMore(pathname) ? 'active' : undefined}
              aria-expanded={moreOpen}
              aria-controls="more-menu"
              onClick={() => setMoreOpen((v) => !v)}
            >
              <MoreIcon />
              <span>Ещё</span>
            </button>
          </nav>
        </>
      )}
    </div>
  )
}
