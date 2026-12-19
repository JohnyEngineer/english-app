import { Button } from '../../ui/Button'

/**
 * ЗАГЛУШКА речевых блоков до Task 23 (ruling R5): задание словами и «Готово».
 * Task 23 заменяет этот компонент в SessionRunner на FourThreeTwo / Retell.
 */
export function SpeakingStub({ activity, onDone }: { activity: 'fourThreeTwo' | 'retell'; onDone: () => void }) {
  return (
    <section className="ss-stub">
      <h1>{activity === 'retell' ? 'Пересказ' : 'Рассказ 4/3/2'}</h1>
      <p>
        {activity === 'retell'
          ? 'Перескажи вслух своими словами текст из этой темы.'
          : 'Расскажи вслух на тему юнита три раза подряд: за 4, за 3 и за 2 минуты.'}
      </p>
      <Button block onClick={onDone}>
        Готово
      </Button>
    </section>
  )
}
