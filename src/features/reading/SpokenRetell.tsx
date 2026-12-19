import type { ReadingText } from '../../content/schema'
import { Button } from '../../ui/Button'

/**
 * ЗАГЛУШКА устного пересказа до Task 23 (ruling R6): граница одна — Task 23 заменяет этот компонент
 * настоящим `Retell` внутри ReadingView. Письменный пересказ (SelfCheck) уже настоящий.
 */
export function SpokenRetell({ text, onDone }: { text: ReadingText; onDone: () => void }) {
  return (
    <section className="retell-stub">
      <p>Перескажи вслух своими словами текст «{text.title}».</p>
      <Button block onClick={onDone}>
        Готово
      </Button>
    </section>
  )
}
