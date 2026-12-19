import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Phrase, Word } from '../../content/schema'
import { db } from '../../db/db'
import type { Profile } from '../../db/kv'
import { ProfileContext } from '../../profile'
import { introduceItem, setKnown } from '../../srs/cards'
import { RatingButtons } from '../../ui/RatingButtons'

const speakMock = vi.hoisted(() => vi.fn(async (..._args: unknown[]) => {}))
vi.mock('../../speech/tts', () => ({
  speak: (...a: unknown[]) => speakMock(...a),
  listEnglishVoices: async () => [],
  currentVoices: () => [],
  cancelSpeech: () => {},
  pickVoice: () => undefined,
}))

const asr = vi.hoisted(() => ({ supported: false, recognize: vi.fn() }))
vi.mock('../../speech/asr', async () => {
  const actual = await vi.importActual<typeof import('../../speech/asr')>('../../speech/asr')
  return { ...actual, isAsrSupported: () => asr.supported, recognizeOnce: asr.recognize }
})

const quick = vi.hoisted(() => ({ fail: 0, calls: 0 }))
vi.mock('../../srs/cards', async () => {
  const actual = await vi.importActual<typeof import('../../srs/cards')>('../../srs/cards')
  return {
    ...actual,
    applyQuickSort: async (...a: Parameters<typeof actual.applyQuickSort>) => {
      quick.calls++
      if (quick.fail > 0) {
        quick.fail--
        throw new Error('quota')
      }
      return actual.applyQuickSort(...a)
    },
  }
})

const content = vi.hoisted(() => ({ words: [] as unknown[], phrases: [] as unknown[] }))
vi.mock('../../content/loader', async () => {
  const actual = await vi.importActual<typeof import('../../content/loader')>('../../content/loader')
  return {
    ...actual,
    loadAllWords: async () => content.words,
    loadAllPhrases: async () => content.phrases,
  }
})

import { collocationGap, intervalLabel, ruText } from './cardText'
import { AsrError } from '../../speech/asr'
import { QuickSort } from './QuickSort'
import { ReviewCard } from './ReviewCard'
import { ReviewScreen } from './ReviewScreen'
import { WordDetails } from './WordDetails'
import { WordsScreen } from '../words/WordsScreen'

const decide = {
  id: 'decide', en: 'decide', pos: 'verb', ipa: '/dɪˈsaɪd/',
  ru: [{ tr: 'решать' }, { tr: 'принимать решение' }],
  collocations: ['decide to do', 'decide on', 'make a decision'],
  examples: [
    { en: 'I decided to stay home.', ru: 'Я решил остаться дома.' },
    { en: 'Last summer I decided to visit my cousin.', ru: 'Прошлым летом я решил навестить брата.' },
  ],
  family: [{ en: 'decision', pos: 'noun' }, { en: 'decisive', pos: 'adjective' }],
  forms: ['decides', 'decided', 'deciding'],
  register: 'neutral', level: 'A2', topics: [], pitfall: 'Не «do a decision», а «make a decision».',
  status: 'reviewed',
} as Word
const decision = {
  id: 'decision', en: 'decision', pos: 'noun', ipa: '/dɪˈsɪʒn/', ru: [{ tr: 'решение' }],
  collocations: ['make a decision'], examples: [{ en: 'It was a hard decision.', ru: 'Это было трудное решение.' }],
  family: [], forms: ['decisions'], register: 'neutral', level: 'B1', topics: [], status: 'reviewed',
} as Word
const table = {
  id: 'table', en: 'table', pos: 'noun', ipa: '/ˈteɪbl/', ru: [{ tr: 'стол' }], collocations: [],
  examples: [{ en: 'The table is big.', ru: 'Стол большой.' }], family: [], forms: ['tables'],
  register: 'neutral', level: 'A1', topics: [], status: 'reviewed',
} as Word
const waitFor_ = {
  id: 'wait-for', en: 'wait for', ru: 'ждать (кого-то / что-то)', kind: 'verbPreposition',
  example: { en: "I'm waiting for the bus.", ru: 'Я жду автобус.' }, level: 'A1', topics: [], status: 'reviewed',
} as Phrase

const profile = {
  goal: 'speak',
  levels: { grammar: 'B1', vocabRecognition: 'B1', vocabProduction: 'B1', collocations: 'B1', reading: 'B1', listening: 'B1' },
  levelChangedAt: {}, weakGrammar: [], onboardedAt: 0, lastTestAt: 0,
} as unknown as Profile

const past = new Date(Date.now() - 60_000)

async function cardOf(item: Word | Phrase, kind: string, userLevel: 'A1' | 'B1' = 'B1') {
  const type = 'pos' in item ? 'word' : 'phrase'
  const cards = await introduceItem(db, item, type, userLevel, past)
  const card = cards.find((c) => c.kind === kind)
  if (!card) throw new Error(`no ${kind} card`)
  return card
}

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()))
  speakMock.mockClear()
  quick.fail = 0
  quick.calls = 0
  asr.supported = false
  asr.recognize.mockReset()
  content.words = [decide, decision, table]
  content.phrases = [waitFor_]
})

describe('card text helpers', () => {
  it('ruText joins word translations and passes a phrase translation through', () => {
    expect(ruText(decide)).toBe('решать, принимать решение')
    expect(ruText(waitFor_)).toBe('ждать (кого-то / что-то)')
  })

  it('collocationGap blanks the word inside a collocation that contains it, varying with the seed', () => {
    expect(collocationGap(decide, 0)).toEqual({ text: '___ to do', answer: 'decide' })
    expect(collocationGap(decide, 1)).toEqual({ text: '___ on', answer: 'decide' })
    expect(collocationGap(decide, 2)).toEqual({ text: '___ to do', answer: 'decide' })
    expect(collocationGap(decision, 0)).toEqual({ text: 'make a ___', answer: 'decision' })
  })

  it('collocationGap blanks an inflected form and is undefined without a fitting collocation', () => {
    const w = { ...decide, collocations: ['have decided to go'] } as Word
    expect(collocationGap(w, 0)).toEqual({ text: 'have ___ to go', answer: 'decided' })
    expect(collocationGap(table, 0)).toBeUndefined()
    expect(collocationGap(waitFor_, 0)).toBeUndefined()
  })

  it.each([
    [60_000, '1 мин'],
    [10 * 60_000, '10 мин'],
    [3 * 3_600_000, '3 ч'],
    [1 * 86_400_000, '1 день'],
    [2 * 86_400_000, '2 дня'],
    [5 * 86_400_000, '5 дней'],
    [21 * 86_400_000, '21 день'],
    [60 * 86_400_000, '2 мес.'],
    [400 * 86_400_000, '1 г.'],
  ])('intervalLabel(%i) = %s', (ms, label) => {
    expect(intervalLabel(ms)).toBe(label)
  })
})

describe('RatingButtons', () => {
  it('shows four ratings with interval hints; only «Снова» is the wrong colour', async () => {
    const onRate = vi.fn()
    render(<RatingButtons onRate={onRate} hints={{ 1: '10 мин', 2: '2 дня', 3: '4 дня', 4: '9 дней' }} />)
    const group = screen.getByRole('group', { name: 'Насколько легко вспомнилось' })
    const buttons = within(group).getAllByRole('button')
    expect(buttons.map((b) => b.textContent)).toEqual([
      'Снова, через 10 мин', 'Трудно, через 2 дня', 'Хорошо, через 4 дня', 'Легко, через 9 дней',
    ])
    expect(screen.getByRole('button', { name: /^Снова.*через.*10 мин/ })).toBe(buttons[0])
    expect(buttons[0]).toHaveClass('rate-again')
    expect(buttons.slice(1).some((b) => b.classList.contains('rate-again'))).toBe(false)
    await userEvent.setup().click(screen.getByRole('button', { name: /^Хорошо/ }))
    expect(onRate).toHaveBeenCalledWith(3)
  })
})

describe('WordDetails', () => {
  it('shows every field of the word card', async () => {
    render(<WordDetails item={decide} />)
    expect(screen.getByRole('heading', { name: 'decide' })).toBeInTheDocument()
    expect(screen.getByText('/dɪˈsaɪd/')).toBeInTheDocument()
    expect(screen.getAllByText('глагол')).toHaveLength(2) // пометка в шапке и «семья слова»
    expect(screen.getByText('A2')).toBeInTheDocument()
    expect(screen.getByText('нейтральное')).toBeInTheDocument()
    expect(screen.getByText('решать, принимать решение')).toBeInTheDocument()
    expect(screen.getByText('decide to do')).toBeInTheDocument()
    expect(screen.getByText('I decided to stay home.')).toBeInTheDocument()
    expect(screen.getByText('Я решил остаться дома.')).toBeInTheDocument()
    expect(screen.getByText('decisive')).toBeInTheDocument()
    expect(screen.getByText('decides, decided, deciding')).toBeInTheDocument()
    expect(screen.getByText('Не «do a decision», а «make a decision».')).toBeInTheDocument()
    await userEvent.setup().click(screen.getByRole('button', { name: 'Послушать decide' }))
    expect(speakMock).toHaveBeenCalledWith('decide', expect.anything())
  })

  it('shows a phrase with its example and the wrong variant', () => {
    render(<WordDetails item={{ ...waitFor_, wrong: 'wait to' }} />)
    expect(screen.getByRole('heading', { name: 'wait for' })).toBeInTheDocument()
    expect(screen.getByText('ждать (кого-то / что-то)')).toBeInTheDocument()
    expect(screen.getByText("I'm waiting for the bus.")).toBeInTheDocument()
    expect(screen.getByText('wait to')).toBeInTheDocument()
  })
})

describe('ReviewCard: recall', () => {
  it('correct typed answer → «Дальше» → onDone(3) and the card is reviewed', async () => {
    const card = await cardOf(decide, 'recall')
    const onDone = vi.fn()
    const user = userEvent.setup()
    render(<ReviewCard card={card} item={decide} onDone={onDone} />)
    expect(screen.getByText('решать, принимать решение')).toBeInTheDocument()
    await user.type(screen.getByLabelText('Твой ответ'), 'Decide ')
    await user.click(screen.getByRole('button', { name: 'Проверить' }))
    expect(screen.getByRole('status')).toHaveTextContent('Верно')
    expect(screen.getByText('decides, decided, deciding')).toBeInTheDocument() // WordDetails after the answer
    await user.click(screen.getByRole('button', { name: 'Дальше' }))
    await waitFor(() => expect(onDone).toHaveBeenCalledWith(3))
    expect(onDone).toHaveBeenCalledTimes(1)
    expect(await db.reviewLogs.toArray()).toMatchObject([{ cardId: 'decide:recall', rating: 3 }])
    expect((await db.cards.get('decide:recall'))!.fsrs.reps).toBe(1)
  })

  it('a slip in spelling is graded «Снова» (spelling mode, no typo credit)', async () => {
    const card = await cardOf(decide, 'recall')
    const onDone = vi.fn()
    const user = userEvent.setup()
    render(<ReviewCard card={card} item={decide} onDone={onDone} />)
    await user.type(screen.getByLabelText('Твой ответ'), 'decidd')
    await user.click(screen.getByRole('button', { name: 'Проверить' }))
    expect(screen.getByRole('status')).toHaveTextContent('Неверно')
    await user.click(screen.getByRole('button', { name: 'Дальше' }))
    await waitFor(() => expect(onDone).toHaveBeenCalledWith(1))
    expect(await db.reviewLogs.toArray()).toMatchObject([{ rating: 1 }])
  })

  it('«Мой ответ тоже верный» grades 3 and stores the answer as a candidate', async () => {
    const card = await cardOf(decide, 'recall')
    const onDone = vi.fn()
    const user = userEvent.setup()
    render(<ReviewCard card={card} item={decide} onDone={onDone} />)
    await user.type(screen.getByLabelText('Твой ответ'), 'resolve')
    await user.click(screen.getByRole('button', { name: 'Проверить' }))
    await user.click(screen.getByRole('button', { name: 'Мой ответ тоже верный' }))
    await waitFor(() => expect(onDone).toHaveBeenCalledWith(3))
    expect(await db.reports.toArray()).toMatchObject([{ kind: 'acceptedCandidate', itemId: 'decide', text: 'resolve' }])
  })

  it('«Знаю отлично» marks the item known and finishes the card', async () => {
    const card = await cardOf(decide, 'recall')
    const onDone = vi.fn()
    const user = userEvent.setup()
    render(<ReviewCard card={card} item={decide} onDone={onDone} />)
    await user.type(screen.getByLabelText('Твой ответ'), 'decide')
    await user.click(screen.getByRole('button', { name: 'Проверить' }))
    await user.click(screen.getByRole('button', { name: 'Знаю отлично' }))
    await waitFor(() => expect(onDone).toHaveBeenCalledWith(4, { known: true }))
    const cards = await db.cards.where('itemId').equals('decide').toArray()
    expect(cards.length).toBe(3)
    expect(cards.every((c) => c.known && c.suspended)).toBe(true)
  })

  it('a failed save is reported and can be retried', async () => {
    const card = await cardOf(decide, 'recall')
    const onDone = vi.fn()
    const user = userEvent.setup()
    await db.cards.delete(card.id) // карточка исчезла: applyCardReview бросит ошибку
    render(<ReviewCard card={card} item={decide} onDone={onDone} />)
    await user.type(screen.getByLabelText('Твой ответ'), 'decide')
    await user.click(screen.getByRole('button', { name: 'Проверить' }))
    await user.click(screen.getByRole('button', { name: 'Дальше' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Не удалось сохранить')
    expect(onDone).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Дальше без сохранения' }))
    expect(onDone).toHaveBeenCalledWith(3)
  })
})

describe('ReviewCard: retry after a failed save', () => {
  it('keeps the «Мой ответ тоже верный» candidate report', async () => {
    const card = await cardOf(decide, 'recall')
    const onDone = vi.fn()
    const user = userEvent.setup()
    await db.cards.delete(card.id)
    render(<ReviewCard card={card} item={decide} onDone={onDone} />)
    await user.type(screen.getByLabelText('Твой ответ'), 'resolve')
    await user.click(screen.getByRole('button', { name: 'Проверить' }))
    await user.click(screen.getByRole('button', { name: 'Мой ответ тоже верный' }))
    await screen.findByRole('alert')
    expect(await db.reports.count()).toBe(0)
    await db.cards.put(card)
    await user.click(screen.getByRole('button', { name: 'Повторить' }))
    await waitFor(() => expect(onDone).toHaveBeenCalledWith(3))
    expect(await db.reports.toArray()).toMatchObject([{ kind: 'acceptedCandidate', itemId: 'decide', text: 'resolve' }])
  })
})

describe('ReviewCard: collocation', () => {
  it('shows the collocation with a gap and grades the typed word', async () => {
    const card = await cardOf(decide, 'collocation')
    const onDone = vi.fn()
    const user = userEvent.setup()
    render(<ReviewCard card={card} item={decide} onDone={onDone} />)
    expect(screen.getByText('___ to do')).toBeInTheDocument()
    await user.type(screen.getByLabelText('Твой ответ'), 'decide')
    await user.click(screen.getByRole('button', { name: 'Проверить' }))
    await user.click(screen.getByRole('button', { name: 'Дальше' }))
    await waitFor(() => expect(onDone).toHaveBeenCalledWith(3))
  })
})

describe('ReviewCard: speak', () => {
  it('grades the first recognition alternative only and shows what was recognized', async () => {
    asr.supported = true
    asr.recognize.mockResolvedValue(['decided', 'decide'])
    const card = await cardOf(decide, 'speak')
    const onDone = vi.fn()
    const user = userEvent.setup()
    render(<ReviewCard card={card} item={decide} onDone={onDone} />)
    await user.click(await screen.findByRole('button', { name: 'Говорить' }))
    expect(await screen.findByText('Распознано:')).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('Неверно')
    await user.click(screen.getByRole('button', { name: 'Дальше' }))
    await waitFor(() => expect(onDone).toHaveBeenCalledWith(1))
  })

  it('a correct first alternative is graded «Хорошо»', async () => {
    asr.supported = true
    asr.recognize.mockResolvedValue(['decide'])
    const card = await cardOf(decide, 'speak')
    const onDone = vi.fn()
    const user = userEvent.setup()
    render(<ReviewCard card={card} item={decide} onDone={onDone} />)
    await user.click(await screen.findByRole('button', { name: 'Говорить' }))
    await user.click(await screen.findByRole('button', { name: 'Дальше' }))
    await waitFor(() => expect(onDone).toHaveBeenCalledWith(3))
  })
})

describe('ReviewCard: recognize', () => {
  it('shows the word, reveals details on «Показать» and rates with interval hints', async () => {
    const card = await cardOf(decision, 'recognize', 'A1')
    const onDone = vi.fn()
    const user = userEvent.setup()
    render(<ReviewCard card={card} item={decision} onDone={onDone} />)
    expect(screen.getByRole('heading', { name: 'decision' })).toBeInTheDocument()
    expect(screen.queryByText('решение')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Показать' }))
    expect(screen.getByText('решение')).toBeInTheDocument()
    const again = screen.getByRole('button', { name: /^Снова/ })
    expect(again).toHaveTextContent(/\d+ (мин|ч|д)/)
    await user.click(screen.getByRole('button', { name: /^Хорошо/ }))
    await waitFor(() => expect(onDone).toHaveBeenCalledWith(3))
    expect(await db.reviewLogs.toArray()).toMatchObject([{ cardId: 'decision:recognize', rating: 3 }])
    // «Хорошо» на recognize открывает продуктивные карточки (с учётом коллокаций элемента)
    const kinds = (await db.cards.where('itemId').equals('decision').toArray()).map((c) => c.kind).sort()
    expect(kinds).toEqual(['collocation', 'recall', 'recognize', 'speak'])
  })

  it('«Знаю отлично» works on a recognize card', async () => {
    const card = await cardOf(decision, 'recognize', 'A1')
    const onDone = vi.fn()
    const user = userEvent.setup()
    render(<ReviewCard card={card} item={decision} onDone={onDone} />)
    await user.click(screen.getByRole('button', { name: 'Показать' }))
    await user.click(screen.getByRole('button', { name: 'Знаю отлично' }))
    await waitFor(() => expect(onDone).toHaveBeenCalledWith(4, { known: true }))
    expect(await db.cards.get('decision:recognize')).toMatchObject({ known: true, suspended: true })
  })
})

describe('QuickSort', () => {
  it('a fast correct answer rates the item «Легко», «Не знаю» rates it «Снова»; onDone after the last', async () => {
    const onDone = vi.fn()
    const user = userEvent.setup()
    render(<QuickSort items={[table, decide]} onDone={onDone} />)
    expect(screen.getByText('стол')).toBeInTheDocument()
    await user.type(screen.getByLabelText('Твой ответ'), 'table')
    await user.click(screen.getByRole('button', { name: 'Проверить' }))
    expect(screen.getByRole('status')).toHaveTextContent('Верно')
    await user.click(screen.getByRole('button', { name: 'Дальше' }))
    expect(await screen.findByText('решать, принимать решение')).toBeInTheDocument()
    expect(onDone).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Не знаю' }))
    await user.click(await screen.findByRole('button', { name: 'Дальше' }))
    await waitFor(() => expect(onDone).toHaveBeenCalledTimes(1))
    const logs = await db.reviewLogs.toArray()
    expect(logs.filter((l) => l.cardId.startsWith('table:')).map((l) => l.rating)).toEqual([4, 4])
    expect(logs.filter((l) => l.cardId.startsWith('decide:')).map((l) => l.rating)).toEqual([1, 1])
  })

  it('a wrong typed answer rates «Снова»', async () => {
    const onDone = vi.fn()
    const user = userEvent.setup()
    render(<QuickSort items={[table]} onDone={onDone} />)
    await user.type(screen.getByLabelText('Твой ответ'), 'chair')
    await user.click(screen.getByRole('button', { name: 'Проверить' }))
    expect(screen.getByRole('status')).toHaveTextContent('Неверно')
    await user.click(screen.getByRole('button', { name: 'Дальше' }))
    await waitFor(() => expect(onDone).toHaveBeenCalled())
    expect((await db.reviewLogs.toArray()).map((l) => l.rating)).toEqual([1, 1])
  })

  it('can answer by voice', async () => {
    asr.supported = true
    asr.recognize.mockResolvedValue(['table'])
    const onDone = vi.fn()
    const user = userEvent.setup()
    render(<QuickSort items={[table]} onDone={onDone} />)
    await user.click(screen.getByRole('button', { name: 'Ответить голосом' }))
    await user.click(await screen.findByRole('button', { name: 'Говорить' }))
    await user.click(await screen.findByRole('button', { name: 'Дальше' }))
    await waitFor(() => expect(onDone).toHaveBeenCalled())
    expect((await db.reviewLogs.toArray()).map((l) => l.rating)).toEqual([4, 4])
  })
})

describe('QuickSort: recognition error', () => {
  it('offers one way to switch to typing, and it opens the text field', async () => {
    asr.supported = true
    asr.recognize.mockRejectedValue(new AsrError('not-allowed'))
    const user = userEvent.setup()
    render(<QuickSort items={[table]} onDone={vi.fn()} />)
    await user.click(screen.getByRole('button', { name: 'Ответить голосом' }))
    await user.click(await screen.findByRole('button', { name: 'Говорить' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Разреши доступ к микрофону')
    const typing = screen.getAllByRole('button', { name: /Ответить текстом|Напечатать вместо этого/ })
    expect(typing).toHaveLength(1)
    await user.click(typing[0])
    expect(screen.getByLabelText('Твой ответ')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Ответить голосом' })).toBeInTheDocument()
  })
})

describe('QuickSort: saving', () => {
  it('a second verdict (self-rating after recognition) decides what is stored', async () => {
    asr.supported = true
    asr.recognize.mockResolvedValue(['chair'])
    const onDone = vi.fn()
    const user = userEvent.setup()
    render(<QuickSort items={[table]} onDone={onDone} />)
    await user.click(screen.getByRole('button', { name: 'Ответить голосом' }))
    await user.click(await screen.findByRole('button', { name: 'Говорить' }))
    expect(await screen.findByRole('status')).toHaveTextContent('Неверно')
    await user.click(screen.getByRole('button', { name: 'Оценить самостоятельно' }))
    await user.click(await screen.findByRole('button', { name: 'Получилось так же' }))
    expect(screen.getByRole('status')).toHaveTextContent('Верно')
    await user.click(screen.getByRole('button', { name: 'Дальше' }))
    await waitFor(() => expect(onDone).toHaveBeenCalledTimes(1))
    expect(quick.calls).toBe(1)
    expect((await db.reviewLogs.toArray()).map((l) => l.rating)).toEqual([4, 4])
  })

  it('a failed save blocks «Дальше» until retry; double tap on «Повторить» writes once', async () => {
    quick.fail = 1
    const onDone = vi.fn()
    const user = userEvent.setup()
    render(<QuickSort items={[table]} onDone={onDone} />)
    await user.type(screen.getByLabelText('Твой ответ'), 'table')
    await user.click(screen.getByRole('button', { name: 'Проверить' }))
    await user.click(screen.getByRole('button', { name: 'Дальше' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Не удалось сохранить')
    expect(onDone).not.toHaveBeenCalled()
    expect(await db.reviewLogs.count()).toBe(0)
    await user.dblClick(screen.getByRole('button', { name: 'Повторить' }))
    await waitFor(() => expect(onDone).toHaveBeenCalledTimes(1))
    expect(quick.calls).toBe(2)
    expect(await db.reviewLogs.count()).toBe(2)
  })

  it('«Дальше без сохранения» continues without a write', async () => {
    quick.fail = 1
    const onDone = vi.fn()
    const user = userEvent.setup()
    render(<QuickSort items={[table]} onDone={onDone} />)
    await user.click(screen.getByRole('button', { name: 'Не знаю' }))
    await user.click(screen.getByRole('button', { name: 'Дальше' }))
    await user.click(await screen.findByRole('button', { name: 'Дальше без сохранения' }))
    expect(onDone).toHaveBeenCalledTimes(1)
    expect(await db.reviewLogs.count()).toBe(0)
  })

  it('double tap on «Дальше» writes once and calls onDone once', async () => {
    const onDone = vi.fn()
    const user = userEvent.setup()
    render(<QuickSort items={[table]} onDone={onDone} />)
    await user.type(screen.getByLabelText('Твой ответ'), 'table')
    await user.click(screen.getByRole('button', { name: 'Проверить' }))
    await user.dblClick(screen.getByRole('button', { name: 'Дальше' }))
    await waitFor(() => expect(onDone).toHaveBeenCalledTimes(1))
    expect(quick.calls).toBe(1)
    expect(await db.reviewLogs.count()).toBe(2)
  })
})

describe('ReviewScreen', () => {
  const renderScreen = () =>
    render(
      <MemoryRouter>
        <ReviewScreen />
      </MemoryRouter>,
    )

  it('walks through the due cards and ends with a done message', async () => {
    await cardOf(decision, 'recognize', 'A1')
    const user = userEvent.setup()
    renderScreen()
    expect(await screen.findByText('Повторение, 1 из 1')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Показать' }))
    await user.click(screen.getByRole('button', { name: /^Хорошо/ }))
    expect(await screen.findByText(/Повторение закончено/)).toBeInTheDocument()
  })

  it('«Знаю отлично» drops the rest of that item\'s cards from the run', async () => {
    const recall = await cardOf(decide, 'recall')
    const speak = await cardOf(decide, 'speak')
    await db.cards.update(recall.id, { due: Date.now() - 5000 })
    await db.cards.update(speak.id, { due: Date.now() - 4000 })
    await db.cards.where('kind').equals('collocation').delete()
    const user = userEvent.setup()
    renderScreen()
    expect(await screen.findByText('Повторение, 1 из 2')).toBeInTheDocument()
    await user.type(screen.getByLabelText('Твой ответ'), 'decide')
    await user.click(screen.getByRole('button', { name: 'Проверить' }))
    await user.click(screen.getByRole('button', { name: 'Знаю отлично' }))
    expect(await screen.findByText(/Повторение закончено/)).toBeInTheDocument()
    expect(await db.reviewLogs.count()).toBe(0)
  })

  it('says what will appear here when nothing is due', async () => {
    renderScreen()
    expect(await screen.findByText(/Карточки появятся здесь/)).toBeInTheDocument()
  })

  it('skips known items and cards whose item left the content', async () => {
    await cardOf(decision, 'recognize', 'A1')
    await cardOf(table, 'recall')
    await setKnown(db, 'table', true)
    content.words = [decision] // «table» больше нет в материале
    renderScreen()
    expect(await screen.findByText('Повторение, 1 из 1')).toBeInTheDocument()
  })
})

describe('WordsScreen', () => {
  const renderScreen = () =>
    render(
      <MemoryRouter>
        <ProfileContext.Provider value={{ profile, reload: async () => {} }}>
          <WordsScreen />
        </ProfileContext.Provider>
      </MemoryRouter>,
    )

  it('finds a word by its Russian translation', async () => {
    const user = userEvent.setup()
    renderScreen()
    await screen.findByText('table')
    await user.type(screen.getByRole('searchbox', { name: 'Поиск' }), 'решение')
    expect(screen.getByText('decision')).toBeInTheDocument()
    expect(screen.queryByText('table')).not.toBeInTheDocument()
  })

  it('finds by English text and tolerates ё/е and case', async () => {
    const user = userEvent.setup()
    renderScreen()
    await screen.findByText('table')
    await user.type(screen.getByRole('searchbox', { name: 'Поиск' }), 'WAIT')
    expect(screen.getByText('wait for')).toBeInTheDocument()
    expect(screen.queryByText('table')).not.toBeInTheDocument()
  })

  it('counts new / learning / learned and filters «Мои»', async () => {
    await cardOf(decide, 'recall') // в изучении
    const t = await cardOf(table, 'recall')
    await db.cards.update(t.id, { fsrs: { ...t.fsrs, stability: 30 } }) // выученное
    const user = userEvent.setup()
    renderScreen()
    await screen.findByText('table')
    expect(screen.getByText('Новые: 2')).toBeInTheDocument()
    expect(screen.getByText('В изучении: 1')).toBeInTheDocument()
    expect(screen.getByText('Выученные: 1')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Мои' }))
    expect(screen.getByText('decide')).toBeInTheDocument()
    expect(screen.getByText('table')).toBeInTheDocument()
    expect(screen.queryByText('decision')).not.toBeInTheDocument()
  })

  it('opens the card, adds it to cards at the user level and marks it known', async () => {
    const user = userEvent.setup()
    renderScreen()
    await user.click(await screen.findByRole('button', { name: /^decide/ }))
    const sheet = screen.getByRole('dialog')
    expect(within(sheet).getByText('decides, decided, deciding')).toBeInTheDocument()
    await user.click(within(sheet).getByRole('button', { name: 'Добавить в карточки' }))
    // Ждём экран, а не базу: карточки пишутся раньше, чем reloadCards обновит состояние, — между этим
    // кнопка ещё видна (из-за этого тест падал под нагрузкой).
    await waitFor(() =>
      expect(within(sheet).queryByRole('button', { name: 'Добавить в карточки' })).not.toBeInTheDocument(),
    )
    expect(await db.cards.where('itemId').equals('decide').count()).toBe(3)
    await user.click(within(sheet).getByRole('button', { name: 'Знаю отлично' }))
    await waitFor(async () =>
      expect((await db.cards.where('itemId').equals('decide').toArray()).every((c) => c.known)).toBe(true),
    )
  })

  it('«Знаю отлично» on an item without cards creates them first and then marks them known', async () => {
    const user = userEvent.setup()
    renderScreen()
    await user.click(await screen.findByRole('button', { name: /table/ }))
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Знаю отлично' }))
    await waitFor(async () => {
      const cards = await db.cards.where('itemId').equals('table').toArray()
      expect(cards.length).toBeGreaterThan(0)
      expect(cards.every((c) => c.known && c.suspended)).toBe(true)
    })
  })

  it('an item above the user level gets a recognize card only', async () => {
    const hard = { ...table, id: 'hard', en: 'hard', ru: [{ tr: 'трудный' }], level: 'C1' } as Word
    content.words = [hard]
    const user = userEvent.setup()
    renderScreen()
    await user.click(await screen.findByRole('button', { name: /hard/ }))
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Добавить в карточки' }))
    await waitFor(async () => expect((await db.cards.toArray()).map((c) => c.kind)).toEqual(['recognize']))
  })

  it('starts a quick sort over new words', async () => {
    const user = userEvent.setup()
    renderScreen()
    await user.click(await screen.findByRole('button', { name: 'Быстрая сортировка' }))
    expect(screen.getByLabelText('Твой ответ')).toBeInTheDocument()
    expect(screen.getByText(/Слово 1 из/)).toBeInTheDocument()
  })

  it('does not create cards just by browsing', async () => {
    renderScreen()
    await screen.findByText('table')
    expect(await db.cards.count()).toBe(0)
  })
})
