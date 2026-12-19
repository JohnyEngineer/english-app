/** Пропсы блока занятия: текущий шаг и переход дальше (`'done'` — блок пройден). */
export type StepProps = {
  item: number
  onStep: (next: number | 'done') => void
}
