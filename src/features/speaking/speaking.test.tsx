import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Phrase } from '../../content/schema'
import { db } from '../../db/db'

const rec = vi.hoisted(() => ({
  starts: 0,
  stops: 0,
  fail: undefined as string | undefined,
  onError: undefined as undefined | ((e: Error & { userMessage: string }) => void),
  saved: [] as { kind: string; refId: string; mimeType: string; keep: number; size: number }[],
}))

vi.mock('../../speech/recorder', () => {
  class RecorderError extends Error {
    userMessage: string
    constructor(m: string) {
      super(m)
      this.userMessage = m
    }
  }
  return {
    RecorderError,
    startRecording: async () => {
      if (rec.fail) throw new RecorderError(rec.fail)
      rec.starts++
      return {
        mimeType: 'audio/mp4',
        onError: (cb: (e: Error & { userMessage: string }) => void) => {
          rec.onError = cb
        },
        stop: async () => {
          rec.stops++
          return new Blob(['x'.repeat(rec.stops)], { type: 'audio/mp4' })
        },
      }
    },
    saveRecording: async (_db: unknown, r: { kind: string; refId: string; mimeType: string; blob: Blob }, keep: number) => {
      rec.saved.push({ kind: r.kind, refId: r.refId, mimeType: r.mimeType, keep, size: r.blob.size })
    },
  }
})

// настройки не из IndexedDB: под фейковыми таймерами fake-indexeddb не отвечает
vi.mock('../../db/kv', async () => {
  const actual = await vi.importActual<typeof import('../../db/kv')>('../../db/kv')
  return { ...actual, getSettings: async () => ({ ...actual.DEFAULT_SETTINGS }) }
})

const phrase = {
  id: 'p-by-the-way', en: 'by the way', ru: 'кстати', kind: 'formula',
  example: { en: 'By the way, I am late.', ru: 'Кстати, я опаздываю.' }, level: 'A2', topics: [], status: 'reviewed',
} as Phrase
const turned = { ...phrase, id: 'p-turned', en: 'it turned out that …', ru: 'оказалось, что' } as Phrase
const check = { ...phrase, id: 'p-check', en: 'could we get the check, please?', ru: 'можно счёт' } as Phrase
vi.mock('../../content/loader', async () => {
  const actual = await vi.importActual<typeof import('../../content/loader')>('../../content/loader')
  return { ...actual, loadAllPhrases: async () => [phrase, turned, check] }
})

import { Discussion } from './Discussion'
import { FourThreeTwo, ROUNDS } from './FourThreeTwo'
import { CardPhrases } from './CardPhrases'
import { Retell } from './Retell'

const task = { question: 'Tell me about your day.', model: 'I woke up early.', usefulPhrases: ['by the way', 'you know'] }

beforeEach(() => {
  rec.starts = 0
  rec.stops = 0
  rec.fail = undefined
  rec.saved = []
  rec.onError = undefined
  URL.createObjectURL = vi.fn(() => 'blob:x')
  URL.revokeObjectURL = vi.fn()
})
afterEach(() => vi.useRealTimers())

const fakeUser = () => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  return userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
}
const tick = (s: number) => act(async () => { await vi.advanceTimersByTimeAsync(s * 1000) })

describe('FourThreeTwo', () => {
  it('rounds last 240 / 180 / 120 s and each round is saved as fourThreeTwo', async () => {
    expect(ROUNDS).toEqual([240, 180, 120])
    const user = fakeUser()
    const onDone = vi.fn()
    render(<FourThreeTwo task={task} refId="cafe-A2" onDone={onDone} />)
    await user.click(screen.getByRole('button', { name: 'Начать раунд 1' }))
    expect(await screen.findByRole('timer')).toHaveAttribute('aria-label', 'Осталось 4 мин 0 с')
    await tick(239)
    expect(rec.saved).toHaveLength(0)
    await tick(1)
    expect(rec.saved).toHaveLength(1)

    await user.click(screen.getByRole('button', { name: 'Следующий раунд' }))
    expect(await screen.findByRole('timer')).toHaveAttribute('aria-label', 'Осталось 3 мин 0 с')
    await tick(180)
    await user.click(screen.getByRole('button', { name: 'Следующий раунд' }))
    expect(await screen.findByRole('timer')).toHaveAttribute('aria-label', 'Осталось 2 мин 0 с')
    await tick(120)

    expect(rec.saved.map((s) => s.kind)).toEqual(['fourThreeTwo', 'fourThreeTwo', 'fourThreeTwo'])
    expect(rec.saved.map((s) => s.refId)).toEqual(['cafe-A2:1', 'cafe-A2:2', 'cafe-A2:3'])
    expect(rec.saved[0]).toMatchObject({ mimeType: 'audio/mp4', keep: 50 })
    expect(screen.getAllByLabelText(/^Раунд \d, \d мин$/)).toHaveLength(3)
    expect(screen.getByText('I woke up early.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'В карточки: by the way' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /you know/ })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Готово' }))
    expect(onDone).toHaveBeenCalledOnce()
  })

  it('finishing a round early saves it and moves on', async () => {
    const user = fakeUser()
    render(<FourThreeTwo task={task} refId="u" onDone={() => {}} />)
    await user.click(screen.getByRole('button', { name: 'Начать раунд 1' }))
    await user.click(await screen.findByRole('button', { name: 'Закончить раунд' }))
    expect(rec.saved).toHaveLength(1)
    expect(screen.getByRole('button', { name: 'Следующий раунд' })).toBeInTheDocument()
  })

  it('a denied microphone shows the message and lets the rounds run without recording', async () => {
    rec.fail = 'Разреши доступ к микрофону в настройках Safari.'
    const user = fakeUser()
    const onDone = vi.fn()
    render(<FourThreeTwo task={task} refId="u" onDone={onDone} />)
    await user.click(screen.getByRole('button', { name: 'Начать раунд 1' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Разреши доступ к микрофону в настройках Safari')
    await user.click(screen.getByRole('button', { name: 'Продолжить без записи' }))
    expect(await screen.findByRole('timer')).toBeInTheDocument()
    await tick(240)
    await user.click(screen.getByRole('button', { name: 'Следующий раунд' }))
    await tick(180)
    await user.click(screen.getByRole('button', { name: 'Следующий раунд' }))
    await tick(120)
    expect(rec.saved).toHaveLength(0)
    expect(rec.starts).toBe(0)
    expect(screen.getByText('I woke up early.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Готово' }))
    expect(onDone).toHaveBeenCalledOnce()
  })

  it('leaving mid-round stops the recording and the timer', async () => {
    const user = fakeUser()
    const { unmount } = render(<FourThreeTwo task={task} refId="u" onDone={() => {}} />)
    await user.click(screen.getByRole('button', { name: 'Начать раунд 1' }))
    await screen.findByRole('timer')
    expect(rec.starts).toBe(1)
    unmount()
    await tick(0)
    expect(rec.stops).toBe(1)
    await tick(300)
    expect(rec.saved).toHaveLength(0)
  })
})

describe('CardPhrases matching', () => {
  it('matches ignoring case, punctuation and ellipses; free collocations get no button', async () => {
    const user = userEvent.setup()
    render(<CardPhrases phrases={['It turned out that …', 'Could we get the check', 'make a decision']} />)
    expect(await screen.findByRole('button', { name: 'В карточки: Could we get the check' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /make a decision/ })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'В карточки: It turned out that …' }))
    await screen.findByRole('button', { name: 'В карточках: It turned out that …' })
    expect(await db.cards.where('itemId').equals('p-turned').count()).toBeGreaterThan(0)
    expect(await db.cards.where('itemId').equals('p-check').count()).toBe(0)
  })
})

describe('Retell', () => {
  it('keywords → record → listen → model', async () => {
    const user = userEvent.setup()
    const onDone = vi.fn()
    render(<Retell keywords={['train', 'late']} model="I took the wrong train." refId="t1" onDone={onDone} />)
    expect(screen.getByText('train · late')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Начать запись' }))
    await user.click(await screen.findByRole('button', { name: 'Остановить запись' }))
    expect(await screen.findByLabelText('Твой пересказ')).toBeInTheDocument()
    expect(rec.saved[0]).toMatchObject({ kind: 'retell', refId: 't1' })
    expect(screen.getByText('I took the wrong train.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Готово' }))
    expect(onDone).toHaveBeenCalledOnce()
  })

  it('a microphone failure still allows continuing', async () => {
    rec.fail = 'Запись голоса не поддерживается на этом устройстве.'
    const user = userEvent.setup()
    render(<Retell keywords={[]} model="Model text." refId="t1" onDone={() => {}} />)
    await user.click(screen.getByRole('button', { name: 'Начать запись' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('не поддерживается')
    await user.click(screen.getByRole('button', { name: 'Продолжить без записи' }))
    expect(screen.getByText('Model text.')).toBeInTheDocument()
    expect(rec.saved).toHaveLength(0)
  })
})

describe('mid-recording failure', () => {
  it('shows the message at once and offers to continue without a recording', async () => {
    const user = userEvent.setup()
    render(<Retell keywords={[]} model="Model text." refId="t1" onDone={() => {}} />)
    await user.click(screen.getByRole('button', { name: 'Начать запись' }))
    await screen.findByText('Идёт запись')
    const { RecorderError } = await import('../../speech/recorder')
    act(() => rec.onError?.(new RecorderError('Запись прервалась — попробуй ещё раз.')))
    expect(await screen.findByRole('alert')).toHaveTextContent('Запись прервалась')
    expect(screen.queryByText('Идёт запись')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Продолжить без записи' }))
    expect(screen.getByText('Model text.')).toBeInTheDocument()
  })
})

describe('Discussion', () => {
  const items = [
    { q: 'Do you cook?', model: 'Yes, by the way I cook daily.', highlights: ['by the way'] },
    { q: 'Where do you shop?', model: 'At the market.', highlights: [] },
  ]

  it('goes through the questions, highlights expressions and saves discussion recordings', async () => {
    const user = userEvent.setup()
    const onDone = vi.fn()
    render(<Discussion items={items} refId="cafe-A2" onDone={onDone} />)
    await user.click(screen.getByRole('button', { name: 'Начать запись' }))
    await user.click(await screen.findByRole('button', { name: 'Остановить запись' }))
    await screen.findByLabelText('Твой ответ')
    expect(rec.saved[0]).toMatchObject({ kind: 'discussion', refId: 'cafe-A2:1' })
    expect(document.querySelector('mark')).toHaveTextContent('by the way')
    await user.click(await screen.findByRole('button', { name: 'В карточки: by the way' }))
    expect(await screen.findByRole('button', { name: 'В карточках: by the way' })).toBeDisabled()
    expect(await db.cards.where('itemId').equals('p-by-the-way').count()).toBeGreaterThan(0)
    await user.click(screen.getByRole('button', { name: 'Дальше' }))
    expect(screen.getByText('Where do you shop?')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Начать запись' }))
    await user.click(await screen.findByRole('button', { name: 'Остановить запись' }))
    await user.click(await screen.findByRole('button', { name: 'Готово' }))
    expect(onDone).toHaveBeenCalledOnce()
    expect(rec.saved.map((s) => s.refId)).toEqual(['cafe-A2:1', 'cafe-A2:2'])
  })
})
