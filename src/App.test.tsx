import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { vi } from 'vitest'
import App from './App'
import { db } from './db/db'
import { saveProfile, type Profile } from './db/kv'

// раздел «Грамматика» читает индекс материала; сеть в тесте недоступна
vi.mock('./content/loader', async () => ({
  ...(await vi.importActual<typeof import('./content/loader')>('./content/loader')),
  loadIndex: async () => ({ version: 1, topics: [], units: [], texts: [], grammar: [] }),
}))

const profile: Profile = {
  goal: 'travel',
  levels: {
    grammar: 'A2',
    vocabRecognition: 'A2',
    vocabProduction: 'A2',
    collocations: 'A2',
    reading: 'A2',
    listening: 'A2',
  },
  levelChangedAt: { grammar: 0, vocabRecognition: 0, vocabProduction: 0, collocations: 0, reading: 0, listening: 0 },
  weakGrammar: [],
  onboardedAt: 1,
  lastTestAt: 1,
}

beforeEach(async () => {
  await db.kv.clear()
  window.location.hash = ''
})

describe('App shell', () => {
  it('without a profile redirects to onboarding', async () => {
    render(<App />)
    expect(await screen.findByRole('heading', { name: 'Привет!' })).toBeInTheDocument()
    expect(window.location.hash).toBe('#/onboarding')
  })

  it('with a profile shows home and bottom navigation', async () => {
    await saveProfile(db, profile)
    render(<App />)
    expect(await screen.findByRole('heading', { name: 'Главная' })).toBeInTheDocument()
    const nav = screen.getByRole('navigation', { name: 'Основная навигация' })
    for (const name of ['Главная', 'Темы', 'Грамматика', 'Слова', 'Ещё']) {
      expect(nav).toHaveTextContent(name)
    }
  })

  it('navigates between sections and opens the "Ещё" menu', async () => {
    await saveProfile(db, profile)
    const user = userEvent.setup()
    render(<App />)
    await screen.findByRole('heading', { name: 'Главная' })
    // на главной есть и плитка «Грамматика»: переход — по нижней навигации
    const nav = screen.getByRole('navigation', { name: 'Основная навигация' })
    await user.click(within(nav).getByRole('link', { name: 'Грамматика' }))
    expect(await screen.findByRole('heading', { name: 'Грамматика' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Ещё' }))
    await user.click(screen.getByRole('link', { name: 'Прогресс' }))
    expect(await screen.findByRole('heading', { name: 'Прогресс' })).toBeInTheDocument()
  })

  it('onboarding is reachable with a profile too (retake)', async () => {
    await saveProfile(db, profile)
    window.location.hash = '#/onboarding'
    render(<App />)
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Привет!' })).toBeInTheDocument())
  })
})

describe('App start failure', () => {
  it('a failed profile read shows an error with «Перезагрузить» instead of endless loading', async () => {
    const get = vi.spyOn(db.kv, 'get').mockRejectedValue(new Error('IndexedDB unavailable'))
    render(<App />)
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Что-то пошло не так. Твой прогресс сохранён.')
    expect(within(alert).getByRole('button', { name: 'Перезагрузить' })).toBeInTheDocument()
    expect(screen.queryByText('Загрузка…')).not.toBeInTheDocument()
    get.mockRestore()
  })
})
