import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { Layout } from './Layout'

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route element={<Layout />}>
          <Route path="*" element={<h1>Экран</h1>} />
        </Route>
      </Routes>
    </MemoryRouter>,
  )
}

describe('Layout bottom navigation', () => {
  it('has the five items with the current one marked', () => {
    renderAt('/grammar')
    const nav = screen.getByRole('navigation', { name: 'Основная навигация' })
    for (const name of ['Главная', 'Темы', 'Грамматика', 'Слова', 'Ещё']) expect(nav).toHaveTextContent(name)
    expect(screen.getByRole('link', { name: 'Грамматика' })).toHaveAttribute('aria-current', 'page')
  })

  it('«Ещё» closes on Escape', async () => {
    const user = userEvent.setup()
    renderAt('/')
    const more = screen.getByRole('button', { name: 'Ещё' })
    await user.click(more)
    expect(more).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByRole('link', { name: 'Чтение' })).toBeInTheDocument()
    await user.keyboard('{Escape}')
    expect(more).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByRole('link', { name: 'Чтение' })).not.toBeInTheDocument()
    expect(more).toHaveFocus()
  })

  it('«Ещё» closes on a tap outside, the toggle still toggles', async () => {
    const user = userEvent.setup()
    renderAt('/')
    const more = screen.getByRole('button', { name: 'Ещё' })
    await user.click(more)
    await user.click(screen.getByRole('heading', { name: 'Экран' }))
    expect(more).toHaveAttribute('aria-expanded', 'false')
    await user.click(more)
    expect(more).toHaveAttribute('aria-expanded', 'true')
    await user.click(more)
    expect(more).toHaveAttribute('aria-expanded', 'false')
  })

  it.each(['/reading', '/progress/x', '/settings'])('«Ещё» looks active on %s', (path) => {
    renderAt(path)
    expect(screen.getByRole('button', { name: 'Ещё' })).toHaveClass('active')
  })

  it('«Ещё» is not active on a main section', () => {
    renderAt('/words')
    expect(screen.getByRole('button', { name: 'Ещё' })).not.toHaveClass('active')
  })

  it('hides the bottom navigation during the session', () => {
    renderAt('/session')
    expect(screen.queryByRole('navigation', { name: 'Основная навигация' })).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Экран' })).toBeInTheDocument()
  })
})

describe('Layout scroll', () => {
  it('a new screen starts at the top', async () => {
    const user = userEvent.setup()
    renderAt('/')
    vi.mocked(window.scrollTo).mockClear()
    await user.click(screen.getByRole('link', { name: 'Темы' }))
    expect(window.scrollTo).toHaveBeenCalledWith(0, 0)
  })
})
