import { useEffect, useState } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { ErrorBoundary } from './ErrorBoundary'

const MAIN_LINKS = [
  { to: '/', label: 'Главная', end: true },
  { to: '/topics', label: 'Темы', end: false },
  { to: '/grammar', label: 'Грамматика', end: false },
  { to: '/words', label: 'Слова', end: false },
] as const

const MORE_LINKS = [
  { to: '/reading', label: 'Чтение' },
  { to: '/progress', label: 'Прогресс' },
  { to: '/settings', label: 'Настройки' },
] as const

export function Layout() {
  const { pathname } = useLocation()
  const [moreOpen, setMoreOpen] = useState(false)
  useEffect(() => setMoreOpen(false), [pathname])

  return (
    <div className="layout">
      <main className="layout-main">
        {/* key: после перехода на другой маршрут ошибка сбрасывается */}
        <ErrorBoundary key={pathname}>
          <Outlet />
        </ErrorBoundary>
      </main>
      {moreOpen && (
        <ul className="more-menu" id="more-menu">
          {MORE_LINKS.map((l) => (
            <li key={l.to}>
              <NavLink to={l.to}>{l.label}</NavLink>
            </li>
          ))}
        </ul>
      )}
      <nav className="bottom-nav" aria-label="Основная навигация">
        {MAIN_LINKS.map((l) => (
          <NavLink key={l.to} to={l.to} end={l.end}>
            {l.label}
          </NavLink>
        ))}
        <button type="button" aria-expanded={moreOpen} aria-controls="more-menu" onClick={() => setMoreOpen((v) => !v)}>
          Ещё
        </button>
      </nav>
    </div>
  )
}
