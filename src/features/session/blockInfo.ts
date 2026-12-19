import type { Block } from '../../session/buildDailySession'

/** Число шагов блока (карточек, слов, упражнений); у чтения и речи — один шаг. */
export function blockSteps(b: Block): number {
  switch (b.kind) {
    case 'review': return b.cardIds.length
    case 'new': return b.items.length
    case 'grammar': return b.exerciseIds.length
    case 'input': return 1
    case 'fluency': return b.activity === 'speakPhrases' ? b.refIds.length : 1
  }
}

/** Примерная длительность блока в секундах: веса сегментов прогресса и минуты на главной. */
export function blockSeconds(b: Block): number {
  switch (b.kind) {
    case 'review': return b.cardIds.length * 10
    case 'new': return b.items.reduce((s, i) => s + (i.mode === 'introduce' ? 30 : 10), 0)
    case 'grammar': return b.exerciseIds.length * 40
    case 'input': return 180
    case 'fluency':
      if (b.activity === 'fourThreeTwo') return 540
      if (b.activity === 'retell') return 180
      return b.refIds.length * 15
  }
}

/** Название блока по-русски (без названия текста). */
export function blockTitle(b: Block): string {
  switch (b.kind) {
    case 'review': return 'Повторение карточек'
    case 'new': return 'Новые слова'
    case 'grammar': return 'Грамматика'
    case 'input': return b.mode === 'read' ? 'Чтение' : 'Аудирование'
    case 'fluency':
      if (b.activity === 'fourThreeTwo') return 'Рассказ 4/3/2'
      if (b.activity === 'retell') return 'Пересказ'
      return 'Фразы вслух на скорость'
  }
}

/** Минуты занятия, разделённые между блоками по весу; у каждого блока не меньше минуты. */
export function blockMinutes(blocks: Block[], total: number): number[] {
  const secs = blocks.map(blockSeconds)
  const sum = secs.reduce((a, b) => a + b, 0) || 1
  return secs.map((s) => Math.max(1, Math.round((s / sum) * total)))
}
