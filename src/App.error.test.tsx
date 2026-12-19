import { render, screen } from '@testing-library/react'
import { ContentError } from './content/loader'
import { db } from './db/db'
import { saveProfile } from './db/kv'

vi.mock('./features/home/HomeScreen', async (orig) => {
  const actual = await orig<typeof import('./features/home/HomeScreen')>()
  return {
    ...actual,
    HomeScreen: () => {
      throw new ContentError('boom', 'Не удалось загрузить материал. Проверь интернет.')
    },
  }
})

import App from './App'

it('a route that throws ContentError shows its userMessage, navigation stays usable', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  await db.kv.clear()
  await saveProfile(db, {
    goal: 'travel',
    levels: { grammar: 'A1', vocabRecognition: 'A1', vocabProduction: 'A1', collocations: 'A1', reading: 'A1', listening: 'A1' },
    levelChangedAt: { grammar: 0, vocabRecognition: 0, vocabProduction: 0, collocations: 0, reading: 0, listening: 0 },
    weakGrammar: [],
    onboardedAt: 1,
    lastTestAt: 1,
  })
  window.location.hash = '#/'
  render(<App />)
  expect(await screen.findByRole('alert')).toHaveTextContent('Не удалось загрузить материал. Проверь интернет.')
  expect(screen.getByRole('navigation', { name: 'Основная навигация' })).toBeInTheDocument()
})
