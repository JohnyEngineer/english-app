import { useCallback, useEffect, useMemo, useState } from 'react'
import { levelIndex } from '../../content/levels'
import { loadAllPhrases, loadAllWords } from '../../content/loader'
import { db, type CardRow } from '../../db/db'
import { levelFor } from '../../level/material'
import { useProfile } from '../../profile'
import { introduceItem, setKnown } from '../../srs/cards'
import { Badge } from '../../ui/Badge'
import { Button } from '../../ui/Button'
import { ListGroup, ListRow } from '../../ui/List'
import { SegmentedControl } from '../../ui/SegmentedControl'
import { Sheet } from '../../ui/Sheet'
import { TopBar } from '../../ui/TopBar'
import { itemTypeOf, ruText, type Item } from '../cards/cardText'
import { QuickSort } from '../cards/QuickSort'
import { WordDetails } from '../cards/WordDetails'
import '../cards/cards.css'

/** Выученным считается элемент, у которого стабильность карточки не меньше 21 дня или он отмечен как известный. */
export const LEARNED_STABILITY_DAYS = 21
/** Сколько результатов показывается сразу. */
const PAGE = 100
/** Сколько слов в одной быстрой сортировке. */
export const QUICK_SORT_SIZE = 20

type Status = 'new' | 'learning' | 'learned'

export function statusOf(cards: CardRow[] | undefined): Status {
  if (!cards || cards.length === 0) return 'new'
  const learned = cards.some((c) => c.known || c.fsrs.stability >= LEARNED_STABILITY_DAYS)
  return learned ? 'learned' : 'learning'
}

const norm = (s: string) => s.toLowerCase().replaceAll('ё', 'е').trim()

function matches(item: Item, q: string): boolean {
  return norm(item.en).includes(q) || norm(ruText(item)).includes(q)
}

function StatusBadge({ status }: { status: Status }) {
  return status === 'learned' ? <Badge tone="done">Выучено</Badge> : <Badge tone={status} />
}

/** Раздел «Слова»: поиск, счётчики, карточка слова, добавление в карточки, быстрая сортировка. */
export function WordsScreen() {
  const { profile } = useProfile()
  const [items, setItems] = useState<Item[]>()
  const [cards, setCards] = useState<Map<string, CardRow[]>>(new Map())
  const [query, setQuery] = useState('')
  const [mine, setMine] = useState<'all' | 'mine'>('all')
  const [shown, setShown] = useState(PAGE)
  const [selected, setSelected] = useState<Item>()
  const [sorting, setSorting] = useState<Item[]>()
  const [error, setError] = useState<unknown>()
  const [actionFailed, setActionFailed] = useState(false)

  const reloadCards = useCallback(async () => {
    const map = new Map<string, CardRow[]>()
    for (const c of await db.cards.toArray()) map.set(c.itemId, [...(map.get(c.itemId) ?? []), c])
    setCards(map)
  }, [])

  useEffect(() => {
    let alive = true
    void (async () => {
      const [words, phrases] = await Promise.all([loadAllWords(), loadAllPhrases()])
      await reloadCards()
      if (alive) setItems([...words, ...phrases])
    })().catch((e: unknown) => {
      if (alive) setError(e)
    })
    return () => {
      alive = false
    }
  }, [reloadCards])

  const userLevel = profile ? levelFor('newWords', profile) : 'A1'

  const counts = useMemo(() => {
    const c = { new: 0, learning: 0, learned: 0 }
    for (const i of items ?? []) c[statusOf(cards.get(i.id))]++
    return c
  }, [items, cards])

  const found = useMemo(() => {
    const q = norm(query)
    return (items ?? []).filter((i) => (mine === 'all' || cards.has(i.id)) && (q === '' || matches(i, q)))
  }, [items, cards, query, mine])

  if (error) throw error
  if (!items) return <p role="status">Загрузка…</p>

  const act = async (fn: () => Promise<void>) => {
    setActionFailed(false)
    try {
      await fn()
      await reloadCards()
    } catch {
      setActionFailed(true)
    }
  }
  const introduce = (item: Item) => introduceItem(db, item, itemTypeOf(item), userLevel, new Date())
  const addToCards = (item: Item) => act(async () => void (await introduce(item)))
  const markKnown = (item: Item) =>
    act(async () => {
      // setKnown ничего не делает без карточек, поэтому сначала создаём их
      if (!cards.has(item.id)) await introduce(item)
      await setKnown(db, item.id, true)
    })
  const unmarkKnown = (item: Item) => act(() => setKnown(db, item.id, false))

  if (sorting) {
    return (
      <div className="words">
        <TopBar
          title="Быстрая сортировка"
          onClose={() => {
            setSorting(undefined)
            void reloadCards()
          }}
        />
        <QuickSort
          items={sorting}
          onDone={() => {
            setSorting(undefined)
            void reloadCards()
          }}
        />
      </div>
    )
  }

  const quickItems = items
    .filter((i) => 'pos' in i && !cards.has(i.id) && levelIndex(i.level) <= levelIndex(userLevel))
    .sort((a, b) => levelIndex(a.level) - levelIndex(b.level))
    .slice(0, QUICK_SORT_SIZE)

  const sel = selected ? cards.get(selected.id) : undefined
  const selStatus = statusOf(sel)

  return (
    <div className="words">
      <h1>Слова</h1>
      <div className="words-counts">
        <span>{`Новые: ${counts.new}`}</span>
        <span>{`В изучении: ${counts.learning}`}</span>
        <span>{`Выученные: ${counts.learned}`}</span>
      </div>
      <input
        type="search"
        className="words-search"
        aria-label="Поиск"
        placeholder="Слово или перевод"
        autoCapitalize="off"
        autoCorrect="off"
        spellCheck={false}
        value={query}
        onChange={(e) => {
          setQuery(e.target.value)
          setShown(PAGE)
        }}
      />
      <SegmentedControl
        label="Какие слова показывать"
        options={[
          { value: 'all', label: 'Все' },
          { value: 'mine', label: 'Мои' },
        ]}
        value={mine}
        onChange={(v) => {
          setMine(v)
          setShown(PAGE)
        }}
      />
      {quickItems.length > 0 && (
        <Button block variant="secondary" onClick={() => setSorting(quickItems)}>
          Быстрая сортировка
        </Button>
      )}
      {found.length === 0 ? (
        <p className="muted">
          {mine === 'mine' && query === ''
            ? 'Здесь появятся слова из твоих карточек. Открой слово и нажми «Добавить в карточки».'
            : 'Ничего не найдено. Проверь написание или поищи по-русски.'}
        </p>
      ) : (
        <ListGroup label="Слова">
          {found.slice(0, shown).map((i) => (
            <ListRow
              key={i.id}
              onClick={() => setSelected(i)}
              label={
                <span className="words-item">
                  <span className="en" lang="en">{i.en}</span>
                  <span className="words-ru">{ruText(i)}</span>
                </span>
              }
              value={<StatusBadge status={statusOf(cards.get(i.id))} />}
            />
          ))}
        </ListGroup>
      )}
      {found.length > shown && (
        <Button block variant="ghost" onClick={() => setShown(shown + PAGE)}>
          Показать ещё
        </Button>
      )}
      <Sheet open={selected !== undefined} onClose={() => setSelected(undefined)} label={selected?.en ?? ''}>
        {selected && (
          <div className="words-sheet">
            <WordDetails item={selected} />
            {actionFailed && (
              <p role="alert" className="ex-error">
                Не удалось сохранить — попробуй ещё раз.
              </p>
            )}
            {!sel && (
              <Button block onClick={() => void addToCards(selected)}>
                Добавить в карточки
              </Button>
            )}
            {selStatus === 'learned' && sel?.some((c) => c.known) ? (
              <Button block variant="secondary" onClick={() => void unmarkKnown(selected)}>
                Вернуть в карточки
              </Button>
            ) : (
              <Button block variant="ghost" onClick={() => void markKnown(selected)}>
                Знаю отлично
              </Button>
            )}
          </div>
        )}
      </Sheet>
    </div>
  )
}
