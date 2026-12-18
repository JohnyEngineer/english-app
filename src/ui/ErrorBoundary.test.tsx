import { render, screen } from '@testing-library/react'
import { ErrorBoundary } from './ErrorBoundary'
import { ContentError } from '../content/loader'

function Boom({ error }: { error: Error }): never {
  throw error
}

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => vi.restoreAllMocks())

describe('ErrorBoundary', () => {
  it('shows ContentError.userMessage', () => {
    render(
      <ErrorBoundary>
        <Boom error={new ContentError('fetch failed', 'Не удалось загрузить материал. Проверь интернет.')} />
      </ErrorBoundary>,
    )
    expect(screen.getByRole('alert')).toHaveTextContent('Не удалось загрузить материал. Проверь интернет.')
    expect(screen.getByRole('button', { name: 'Перезагрузить' })).toBeInTheDocument()
  })

  it('shows a generic message for other errors', () => {
    render(
      <ErrorBoundary>
        <Boom error={new Error('x')} />
      </ErrorBoundary>,
    )
    expect(screen.getByRole('alert')).toHaveTextContent('Что-то пошло не так')
  })

  it('renders children when nothing throws', () => {
    render(
      <ErrorBoundary>
        <p>ok</p>
      </ErrorBoundary>,
    )
    expect(screen.getByText('ok')).toBeInTheDocument()
  })
})
