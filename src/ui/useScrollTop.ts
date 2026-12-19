import { useEffect } from 'react'

/**
 * Прокручивает окно к началу, когда меняется `key` (и при первом показе): новый экран, шаг или задание
 * начинается сверху, а не с того места, где был предыдущий.
 */
export function useScrollTop(key: unknown): void {
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [key])
}
