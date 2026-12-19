import { useEffect, useRef, useState } from 'react'
import { loadAllPhrases, loadAllWords } from '../../content/loader'
import { db } from '../../db/db'
import { levelFor } from '../../level/material'
import { useProfile } from '../../profile'
import type { Block } from '../../session/buildDailySession'
import { introduceItem } from '../../srs/cards'
import { Button } from '../../ui/Button'
import { useScrollTop } from '../../ui/useScrollTop'
import type { Item } from '../cards/cardText'
import { QuickSort } from '../cards/QuickSort'
import { WordDetails } from '../cards/WordDetails'
import type { StepProps } from './stepProps'

type NewItem = Extract<Block, { kind: 'new' }>['items'][number]

/**
 * Новое: сначала знакомство со словами выше уровня (по одному, шаг = индекс среди них), затем одна
 * быстрая сортировка остальных (шаг = число знакомств). При возврате в сортировку слова, у которых
 * уже есть карточки, не повторяются.
 */
export function NewBlock({ items, item, onStep }: StepProps & { items: NewItem[] }) {
  const { profile } = useProfile()
  const [loaded, setLoaded] = useState<{ intro: (Item | null)[]; quick: Item[] }>()
  const [error, setError] = useState<unknown>()

  useEffect(() => {
    let alive = true
    void (async () => {
      const [words, phrases] = await Promise.all([loadAllWords(), loadAllPhrases()])
      const byId = new Map<string, Item>([...words, ...phrases].map((i) => [i.id, i]))
      const intro = items.filter((i) => i.mode === 'introduce').map((i) => byId.get(i.itemId) ?? null)
      const quick: Item[] = []
      for (const q of items.filter((i) => i.mode === 'quickSort')) {
        const it = byId.get(q.itemId)
        if (it && (await db.cards.where('itemId').equals(it.id).count()) === 0) quick.push(it)
      }
      if (alive) setLoaded({ intro, quick })
    })().catch((e: unknown) => {
      if (alive) setError(e)
    })
    return () => {
      alive = false
    }
  }, [items])

  const nextFrom = (from: number) => {
    let n = from
    while (loaded && n < loaded.intro.length && !loaded.intro[n]) n++
    return n
  }
  const current = nextFrom(item)
  const finished = loaded !== undefined && current >= loaded.intro.length && loaded.quick.length === 0

  useEffect(() => {
    if (finished) onStep('done')
  }, [finished, onStep])

  if (error) throw error
  if (!loaded || finished) return <p role="status">Загрузка…</p>

  if (current >= loaded.intro.length) {
    return <QuickSort items={loaded.quick} onDone={() => onStep('done')} />
  }

  const word = loaded.intro[current]!
  const userLevel = profile ? levelFor('pos' in word ? 'newWords' : 'phrases', profile) : 'A1'
  const next = () => {
    const n = nextFrom(current + 1)
    onStep(n >= loaded.intro.length && loaded.quick.length === 0 ? 'done' : n)
  }
  return (
    <Introduce
      key={word.id}
      word={word}
      caption={`Новое слово ${current + 1} из ${loaded.intro.length}`}
      save={() => introduceItem(db, word, 'pos' in word ? 'word' : 'phrase', userLevel, new Date())}
      onNext={next}
    />
  )
}

function Introduce(p: { word: Item; caption: string; save: () => Promise<unknown>; onNext: () => void }) {
  useScrollTop(p.word.id)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const latch = useRef(false)
  const go = async () => {
    if (latch.current) return
    latch.current = true
    setBusy(true)
    setFailed(false)
    try {
      await p.save()
    } catch {
      latch.current = false
      setBusy(false)
      setFailed(true)
      return
    }
    p.onNext()
  }
  return (
    <div className="rc">
      <p className="caption muted">{p.caption}</p>
      <WordDetails item={p.word} />
      {failed && (
        <p role="alert" className="ex-error">
          Не удалось добавить слово в карточки — попробуй ещё раз.
        </p>
      )}
      <div className="rc-dock">
        <div className="rc-rate">
          <Button block disabled={busy} onClick={() => void go()}>
            {failed ? 'Повторить' : 'Дальше'}
          </Button>
        </div>
      </div>
    </div>
  )
}
