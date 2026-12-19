import { render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { SKILLS } from '../../content/levels'
import { db, type CardRow } from '../../db/db'
import { dayKey } from '../../db/dayKey'
import { addTestResult, saveProfile, type Profile } from '../../db/kv'
import { ProfileContext } from '../../profile'

import { ProgressScreen } from './ProgressScreen'

const profile: Profile = {
  goal: 'travel',
  levels: { grammar: 'B1', vocabRecognition: 'B2', vocabProduction: 'A2', collocations: 'A2', reading: 'B1', listening: 'A2' },
  levelChangedAt: Object.fromEntries(SKILLS.map((s) => [s, 0])) as Profile['levelChangedAt'],
  weakGrammar: [],
  onboardedAt: 1,
  lastTestAt: 1,
}

const card = (itemId: string, stability: number, over: Partial<CardRow> = {}): CardRow => ({
  id: `${itemId}:recognize`, itemId, itemType: 'word', kind: 'recognize',
  fsrs: { stability } as CardRow['fsrs'], due: 0, suspended: false, known: false, ...over,
})

const dayAgo = (n: number) => dayKey(new Date(Date.now() - n * 86_400_000))

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()))
  vi.useRealTimers()
})

const renderIt = () =>
  render(
    <MemoryRouter>
      <ProfileContext.Provider value={{ profile, reload: async () => {} }}>
        <ProgressScreen />
      </ProfileContext.Provider>
    </MemoryRouter>,
  )

describe('ProgressScreen', () => {
  it('показывает уровни по навыкам и общий уровень', async () => {
    await saveProfile(db, profile)
    renderIt()
    expect(await screen.findByRole('progressbar', { name: 'Грамматика, уровень B1' })).toBeInTheDocument()
    expect(screen.getByText('Общий уровень')).toBeInTheDocument()
    expect(screen.getByLabelText('Общий уровень: A2')).toBeInTheDocument()
  })

  it('считает выученные слова: стабильность от 21 дня или «знаю»; фразы и новые не считаются', async () => {
    await db.cards.bulkAdd([
      card('a', 30),
      card('b', 3),
      card('c', 1, { known: true }),
      card('d', 40, { id: 'd:recall', kind: 'recall' }),
      card('d', 40),
      card('p', 99, { itemType: 'phrase', id: 'p:recognize' }),
    ])
    renderIt()
    expect(await screen.findByText('Выученные слова')).toBeInTheDocument()
    expect(screen.getByLabelText('Выученные слова: 3')).toBeInTheDocument()
  })

  it('серия дней и календарь последних 30 дней', async () => {
    await db.days.bulkAdd([
      { date: dayAgo(0), sessionDone: true, activeMs: 1 },
      { date: dayAgo(1), sessionDone: true, activeMs: 1 },
      { date: dayAgo(2), sessionDone: true, activeMs: 1 },
      { date: dayAgo(5), sessionDone: true, activeMs: 1 },
      { date: dayAgo(6), sessionDone: false, activeMs: 1 },
    ])
    renderIt()
    expect(await screen.findByText('3 дня подряд')).toBeInTheDocument()
    const cal = screen.getByRole('list', { name: 'Последние 30 дней' })
    expect(within(cal).getAllByRole('listitem')).toHaveLength(30)
    expect(within(cal).getAllByText(/занятие пройдено/)).toHaveLength(4)
  })

  it('история тестов по датам; пустая — подсказка', async () => {
    renderIt()
    expect(await screen.findByText(/Здесь появятся результаты тестов/)).toBeInTheDocument()
  })

  it('история тестов: даты и общий уровень', async () => {
    const at = new Date(2026, 11, 1, 12).getTime()
    await addTestResult(db, { at, levels: { ...profile.levels } })
    renderIt()
    const list = await screen.findByRole('list', { name: 'История тестов' })
    expect(within(list).getByText(/1 декабря 2026/)).toBeInTheDocument()
    expect(within(list).getByText('A2')).toBeInTheDocument()
  })
})
