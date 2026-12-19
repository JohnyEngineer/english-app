import { Component, type ErrorInfo, type ReactNode } from 'react'
import { ContentError } from '../content/loader'
import { Button } from './Button'

export const GENERIC_ERROR = 'Что-то пошло не так. Твой прогресс сохранён.'

type Props = { children: ReactNode; /** Выход из упавшего места без перезагрузки (например, к списку шагов). */ onClose?: () => void; closeLabel?: string }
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
    const message = error instanceof ContentError ? error.userMessage : GENERIC_ERROR
    return (
      <ErrorBox message={message}>
        {this.props.onClose && (
          <Button block variant="secondary" onClick={this.props.onClose}>
            {this.props.closeLabel ?? 'Закрыть'}
          </Button>
        )}
      </ErrorBox>
    )
  }
}

/** Сообщение об ошибке с кнопкой «Перезагрузить» (и дополнительными действиями ниже). */
export function ErrorBox({ message = GENERIC_ERROR, children }: { message?: string; children?: ReactNode }) {
  return (
    <div role="alert" className="error-box">
      <p className="error-box-text">{message}</p>
      <Button block onClick={() => window.location.reload()}>
        Перезагрузить
      </Button>
      {children}
    </div>
  )
}
