import { Component, type ErrorInfo, type ReactNode } from 'react'
import { ContentError } from '../content/loader'
import { Button } from './Button'

type Props = { children: ReactNode }
type State = { error: Error | null }

export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null }

  static getDerivedStateFromError(error: Error): State {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error(error, info.componentStack)
  }

  render(): ReactNode {
    const { error } = this.state
    if (!error) return this.props.children
    const message = error instanceof ContentError ? error.userMessage : 'Что-то пошло не так'
    return (
      <div role="alert" className="error-box">
        <p>{message}</p>
        <Button onClick={() => window.location.reload()}>Перезагрузить</Button>
      </div>
    )
  }
}
