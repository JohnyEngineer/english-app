import { useEffect, useState, type ReactNode } from 'react'
import { loadText, loadUnit } from '../../content/loader'
import { Button } from '../../ui/Button'
import { FourThreeTwo } from './FourThreeTwo'
import { Retell } from './Retell'

/** Грузит материал блока; если не вышло — понятное сообщение и возможность пропустить блок. */
function Loader<T>({ load, onDone, children }: { load: () => Promise<T>; onDone: () => void; children: (data: T) => ReactNode }) {
  const [state, setState] = useState<{ data: T } | 'failed'>()
  useEffect(() => {
    let alive = true
    load().then(
      (data) => alive && setState({ data }),
      () => alive && setState('failed'),
    )
    return () => {
      alive = false
    }
    // загрузка один раз на блок
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  if (!state) return <p role="status">Загрузка…</p>
  if (state === 'failed') {
    return (
      <div className="sp">
        <p role="alert" className="ex-error">Материал не загрузился — проверь подключение. Это задание можно пропустить.</p>
        <Button block onClick={onDone}>Пропустить</Button>
      </div>
    )
  }
  return <>{children(state.data)}</>
}

/** Блок занятия «Рассказ 4/3/2»: `unitId` — юнит темы, из которого берётся задание. */
export function SessionFourThreeTwo({ unitId, onDone }: { unitId: string; onDone: () => void }) {
  return (
    <section className="sp-block">
      <h1>Рассказ 4/3/2</h1>
      <Loader load={() => loadUnit(unitId)} onDone={onDone}>
        {(unit) => <FourThreeTwo task={unit.speaking.fourThreeTwo} refId={unit.id} onDone={onDone} />}
      </Loader>
    </section>
  )
}

/** Блок занятия «Пересказ»: текст по `textId`. */
export function SessionRetell({ textId, onDone }: { textId: string; onDone: () => void }) {
  return (
    <section className="sp-block">
      <h1>Пересказ</h1>
      <Loader load={() => loadText(textId)} onDone={onDone}>
        {(text) => <Retell keywords={text.retell.keywords} model={text.retell.model} refId={text.id} onDone={onDone} />}
      </Loader>
    </section>
  )
}
