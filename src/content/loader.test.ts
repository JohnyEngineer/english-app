import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  ContentError,
  loadAllPhrases,
  loadAllWords,
  loadGrammar,
  loadIndex,
  loadPhrases,
  loadText,
  loadUnit,
  loadWords,
  resetContentCache,
} from './loader'

const OFFLINE_MSG = 'Не удалось загрузить материал. Проверь интернет и открой приложение ещё раз.'

function word(id: string, status: 'draft' | 'reviewed' = 'reviewed', level = 'B1') {
  return {
    id, en: id, pos: 'noun', ipa: '/x/', ru: [{ tr: 'x' }], collocations: [],
    examples: [{ en: 'a', ru: 'б' }], family: [], forms: [], register: 'neutral',
    level, topics: [], status,
  }
}

function gap(id: string, status: 'draft' | 'reviewed') {
  return {
    id, level: 'A1', skill: 'grammar', ruleKey: 'r', prompt: 'p', status,
    type: 'gapFill', sentence: 'a _ b', accepted: ['x'],
  }
}

function topic(status: 'draft' | 'reviewed', exercises: unknown[]) {
  return {
    id: 'g1', title: 'T', level: 'A1', order: 1, explanation: 'e', examples: [],
    pitfalls: [], related: [], russianSpeakerPitfall: false, exercises, status,
  }
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status })
}

let fetchMock: ReturnType<typeof vi.fn>

beforeEach(() => {
  resetContentCache()
  fetchMock = vi.fn()
  vi.stubGlobal('fetch', fetchMock)
})
afterEach(() => vi.unstubAllGlobals())

describe('loader', () => {
  it('отбрасывает черновики', async () => {
    fetchMock.mockResolvedValue(json([word('a'), word('b', 'draft')]))
    const words = await loadWords('B1')
    expect(words.map((w) => w.id)).toEqual(['a'])
  })

  it('отбрасывает черновики внутри вложенных упражнений', async () => {
    fetchMock.mockResolvedValue(json(topic('reviewed', [gap('e1', 'reviewed'), gap('e2', 'draft')])))
    const g = await loadGrammar('g1')
    expect(g.exercises.map((e) => e.id)).toEqual(['e1'])
  })

  it('черновик верхнего уровня (тема) не возвращается', async () => {
    fetchMock.mockResolvedValue(json(topic('draft', [])))
    await expect(loadGrammar('g1')).rejects.toBeInstanceOf(ContentError)
  })

  it('второй вызов не делает второй fetch', async () => {
    fetchMock.mockResolvedValue(json([word('a')]))
    await loadWords('B1')
    await loadWords('B1')
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('параллельные вызовы делают один fetch', async () => {
    fetchMock.mockImplementation(async () => json([word('a')]))
    await Promise.all([loadWords('B1'), loadWords('B1')])
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('использует BASE_URL + content/', async () => {
    fetchMock.mockResolvedValue(json([word('a')]))
    await loadWords('B1')
    expect(fetchMock.mock.calls[0][0]).toBe(`${import.meta.env.BASE_URL}content/words/B1.json`)
  })

  it('офлайн (fetch отклонён) → ContentError с русским сообщением', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'))
    const err = await loadWords('B1').catch((e) => e)
    expect(err).toBeInstanceOf(ContentError)
    expect(err.userMessage).toBe(OFFLINE_MSG)
  })

  it('после ошибки повторный вызов пробует снова', async () => {
    fetchMock.mockRejectedValueOnce(new TypeError('offline'))
    fetchMock.mockResolvedValueOnce(json([word('a')]))
    await expect(loadWords('B1')).rejects.toBeInstanceOf(ContentError)
    expect((await loadWords('B1')).length).toBe(1)
  })

  it('ответ не по схеме → ContentError', async () => {
    fetchMock.mockResolvedValue(json([{ id: 'x' }]))
    await expect(loadWords('B1')).rejects.toBeInstanceOf(ContentError)
  })

  it('невалидный JSON → ContentError', async () => {
    fetchMock.mockResolvedValue(new Response('<html>', { status: 200 }))
    await expect(loadIndex()).rejects.toBeInstanceOf(ContentError)
  })

  it('500 → ContentError', async () => {
    fetchMock.mockResolvedValue(json({}, 500))
    await expect(loadPhrases('A1')).rejects.toBeInstanceOf(ContentError)
  })

  it('404 файла уровня → пустой массив', async () => {
    fetchMock.mockResolvedValue(new Response('nope', { status: 404 }))
    expect(await loadPhrases('C1')).toEqual([])
    expect(await loadWords('C1')).toEqual([])
  })

  it('404 индекса/темы/юнита/текста → ContentError', async () => {
    fetchMock.mockResolvedValue(new Response('nope', { status: 404 }))
    await expect(loadIndex()).rejects.toBeInstanceOf(ContentError)
    await expect(loadUnit('x')).rejects.toBeInstanceOf(ContentError)
    await expect(loadText('x')).rejects.toBeInstanceOf(ContentError)
  })

  it('loadAllWords / loadAllPhrases объединяют все уровни', async () => {
    fetchMock.mockImplementation(async (url: string) => {
      if (url.includes('/words/A1')) return json([word('a', 'reviewed', 'A1')])
      if (url.includes('/words/B2')) return json([word('b', 'reviewed', 'B2')])
      return new Response('nope', { status: 404 })
    })
    expect((await loadAllWords()).map((w) => w.id)).toEqual(['a', 'b'])
    expect(await loadAllPhrases()).toEqual([])
  })
})
