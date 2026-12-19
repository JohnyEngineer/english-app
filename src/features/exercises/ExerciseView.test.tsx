import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Exercise } from '../../content/schema'
import { db } from '../../db/db'
import { saveSettings } from '../../db/kv'
import type { ExerciseResult } from '../../practice/applyResult'

const speakMock = vi.fn(async (..._args: unknown[]) => {})
vi.mock('../../speech/tts', () => ({
  speak: (...a: unknown[]) => speakMock(...a),
  listEnglishVoices: async () => [],
  currentVoices: () => [],
  cancelSpeech: () => {},
  pickVoice: () => undefined,
}))

const apply = vi.hoisted(() => ({ fail: 0 }))
vi.mock('../../practice/applyResult', async () => {
  const actual = await vi.importActual<typeof import('../../practice/applyResult')>('../../practice/applyResult')
  return {
    ...actual,
    applyExerciseResult: async (...a: Parameters<typeof actual.applyExerciseResult>) => {
      if (apply.fail > 0) {
        apply.fail--
        throw new Error('quota')
      }
      return actual.applyExerciseResult(...a)
    },
  }
})

const asr = vi.hoisted(() => ({ supported: false, recognize: vi.fn() }))
vi.mock('../../speech/asr', async () => {
  const actual = await vi.importActual<typeof import('../../speech/asr')>('../../speech/asr')
  return { ...actual, isAsrSupported: () => asr.supported, recognizeOnce: asr.recognize }
})

import { AsrError } from '../../speech/asr'
import { ExerciseView } from './ExerciseView'

const base = { level: 'A2', skill: 'grammar', ruleKey: 'r', status: 'reviewed' } as const
const ex = (e: Record<string, unknown>) => ({ ...base, ...e }) as unknown as Exercise

const translate = ex({
  id: 'tr', type: 'translate', prompt: 'Переведи на английский.', ru: 'Я живу в маленьком городе.',
  accepted: ['I live in a small town.', "I'm living in a small town."],
})
const gapFill = ex({ id: 'gf', type: 'gapFill', prompt: 'Вставь артикль.', sentence: 'I saw ___ interesting film.', accepted: ['an'] })
const choice = ex({
  id: 'ch', type: 'choice', prompt: 'Выбери.', question: '___ sun is bright.',
  options: ['A', 'The', 'An'], answerIndex: 1,
})
const reorder = ex({
  id: 're', type: 'reorder', prompt: 'Собери.', tokens: ['I', 'need', 'a', 'glass', 'of', 'water.'],
  accepted: ['I need a glass of water.'],
})
const findError = ex({
  id: 'fe', type: 'findError', prompt: 'Найди ошибку.', sentence: 'She is teacher at my school.',
  errorTokenIndex: 2, accepted: ['She is a teacher at my school.'],
})
const transform = ex({
  id: 'tf', type: 'transform', prompt: 'Исправь.', source: 'He bought car.',
  instruction: 'Добавь артикль.', accepted: ['He bought a car.'],
})
const dictation = ex({
  id: 'di', type: 'dictation', prompt: 'Послушай и напиши.', en: 'Can I have a coffee, please?',
  accepted: ['Can I have a coffee, please?'],
})
const minimalPair = ex({
  id: 'mp', type: 'minimalPair', prompt: 'Что ты слышишь?', options: ['ship', 'sheep'], answerIndex: 1,
})
const speakPhrase = ex({
  id: 'sp', type: 'speakPhrase', prompt: 'Скажи вслух.', ru: 'Закрой окно.',
  accepted: ['Close the window, please.'],
})
const shadow = ex({
  id: 'sh', type: 'shadow', prompt: 'Повтори.', en: 'It is a small cafe.', accepted: ['It is a small cafe.'],
})
const paragraphOrder = ex({
  id: 'po', type: 'paragraphOrder', prompt: 'Расставь.',
  sentences: ['The dog is small.', 'I have a dog.', 'But it barks.'], correctOrder: [1, 0, 2],
})
const selfCheck = ex({
  id: 'sc', type: 'selfCheck', prompt: 'Напиши.', task: 'Write about your day.',
  model: 'I got up early.', checklist: ['Past Simple', 'Time words', 'Linking word', 'Punctuation', 'Greeting'],
})

function setup(exercise: Exercise, props: { timed?: boolean; persist?: boolean; onReport?: (t: string) => void } = {}) {
  const onDone = vi.fn<(r: ExerciseResult) => void>()
  const user = userEvent.setup()
  render(<ExerciseView exercise={exercise} onDone={onDone} persist={false} {...props} />)
  return { onDone, user }
}

beforeEach(async () => {
  apply.fail = 0
  asr.supported = false
  asr.recognize.mockReset()
  speakMock.mockClear()
  await db.reports.clear()
  await db.answers.clear()
  await db.mistakes.clear()
  await db.kv.clear()
})

describe('translate', () => {
  it('correct answer → «Верно», onDone correct', async () => {
    const { onDone, user } = setup(translate)
    await user.type(screen.getByLabelText('Твой ответ'), 'I live in a small town.')
    await user.click(screen.getByRole('button', { name: 'Проверить' }))
    expect(screen.getByRole('status')).toHaveTextContent('Верно')
    await user.click(screen.getByRole('button', { name: 'Дальше' }))
    expect(onDone).toHaveBeenCalledWith(expect.objectContaining({ exerciseId: 'tr', outcome: 'correct' }))
  })

  it('iPhone smart quote and trailing space are accepted', async () => {
    const { onDone, user } = setup(translate)
    await user.type(screen.getByLabelText('Твой ответ'), 'I’m living in a small town.  ')
    await user.click(screen.getByRole('button', { name: 'Проверить' }))
    await user.click(screen.getByRole('button', { name: 'Дальше' }))
    expect(onDone).toHaveBeenCalledWith(expect.objectContaining({ outcome: 'correct' }))
  })

  it('missing article → «Почти» with note and correct answer, override offered', async () => {
    const { user } = setup(translate)
    await user.type(screen.getByLabelText('Твой ответ'), 'I live in small town')
    await user.click(screen.getByRole('button', { name: 'Проверить' }))
    const panel = screen.getByRole('status')
    expect(panel).toHaveTextContent('Почти')
    expect(panel).toHaveTextContent('Пропущен артикль «a»')
    expect(panel).toHaveTextContent('I live in a small town.')
    expect(screen.getByRole('button', { name: 'Мой ответ тоже верный' })).toBeInTheDocument()
  })

  it('«Твой ответ» shows the words as typed (capital I, punctuation), not normalized', async () => {
    const { user } = setup(translate)
    await user.type(screen.getByLabelText('Твой ответ'), 'I live in small town.')
    await user.click(screen.getByRole('button', { name: 'Проверить' }))
    const mine = document.querySelector('.ex-mine .diff') as HTMLElement
    expect(mine.textContent).toContain('I live in')
    expect(mine.textContent).toContain('town.')
    expect(mine.textContent).not.toContain('i live')
  })

  it('wrong answer → override reports outcome override with the typed answer', async () => {
    const { onDone, user } = setup(translate)
    await user.type(screen.getByLabelText('Твой ответ'), 'I stay in a little village')
    await user.click(screen.getByRole('button', { name: 'Проверить' }))
    expect(screen.getByRole('status')).toHaveTextContent('Неверно')
    await user.click(screen.getByRole('button', { name: 'Мой ответ тоже верный' }))
    expect(onDone).toHaveBeenCalledWith(
      expect.objectContaining({ outcome: 'override', answer: 'I stay in a little village' }),
    )
  })

  it('disables Проверить while empty and turns off autocorrect', () => {
    setup(translate)
    expect(screen.getByRole('button', { name: 'Проверить' })).toBeDisabled()
    const input = screen.getByLabelText('Твой ответ')
    expect(input).toHaveAttribute('autocapitalize', 'off')
    expect(input).toHaveAttribute('autocorrect', 'off')
    expect(input).toHaveAttribute('spellcheck', 'false')
  })
})

describe('scroll', () => {
  it('each new exercise starts at the top of the screen', () => {
    const { rerender } = render(<ExerciseView exercise={translate} onDone={vi.fn()} persist={false} />)
    vi.mocked(window.scrollTo).mockClear()
    rerender(<ExerciseView exercise={gapFill} onDone={vi.fn()} persist={false} />)
    expect(window.scrollTo).toHaveBeenCalledWith(0, 0)
  })
})

describe('report', () => {
  it('saves a contentError row in reports', async () => {
    const { user } = setup(translate)
    await user.type(screen.getByLabelText('Твой ответ'), 'x')
    await user.click(screen.getByRole('button', { name: 'Проверить' }))
    await user.click(screen.getByRole('button', { name: 'Сообщить об ошибке в задании' }))
    const sheet = screen.getByRole('dialog')
    await user.type(within(sheet).getByLabelText('Что не так в задании?'), 'Нет варианта with the')
    await user.click(within(sheet).getByRole('button', { name: 'Отправить' }))
    await waitFor(async () => expect(await db.reports.count()).toBe(1))
    const row = (await db.reports.toArray())[0]
    expect(row).toMatchObject({ kind: 'contentError', itemId: 'tr', text: 'Нет варианта with the' })
  })

  it('calls onReport instead of the DB when provided', async () => {
    const onReport = vi.fn()
    const { user } = setup(translate, { onReport })
    await user.click(screen.getByRole('button', { name: 'Сообщить об ошибке в задании' }))
    await user.type(screen.getByLabelText('Что не так в задании?'), 'опечатка')
    await user.click(screen.getByRole('button', { name: 'Отправить' }))
    expect(onReport).toHaveBeenCalledWith('опечатка')
    expect(await db.reports.count()).toBe(0)
  })
})

describe('gapFill', () => {
  it('correct gap fills the sentence', async () => {
    const { onDone, user } = setup(gapFill)
    await user.type(screen.getByLabelText('Пропуск'), 'an')
    await user.click(screen.getByRole('button', { name: 'Проверить' }))
    await user.click(screen.getByRole('button', { name: 'Дальше' }))
    expect(onDone).toHaveBeenCalledWith(expect.objectContaining({ outcome: 'correct' }))
  })

  it('wrong gap shows the sentence with the right word', async () => {
    const { user } = setup(gapFill)
    await user.type(screen.getByLabelText('Пропуск'), 'a')
    await user.click(screen.getByRole('button', { name: 'Проверить' }))
    const panel = screen.getByRole('status')
    expect(panel).toHaveTextContent('Неверно')
    expect(panel).toHaveTextContent('I saw an interesting film.')
    expect(screen.getByRole('button', { name: 'Мой ответ тоже верный' })).toBeInTheDocument()
  })
})

describe('choice', () => {
  it('right option → correct', async () => {
    const { onDone, user } = setup(choice)
    await user.click(screen.getByRole('button', { name: 'The' }))
    await user.click(screen.getByRole('button', { name: 'Проверить' }))
    // выбранный вариант уже отмечен галочкой — «Правильный ответ» не повторяем
    expect(screen.getByRole('status')).not.toHaveTextContent('Правильный ответ')
    await user.click(screen.getByRole('button', { name: 'Дальше' }))
    expect(onDone).toHaveBeenCalledWith(expect.objectContaining({ outcome: 'correct', answer: 'The' }))
  })

  it('a Russian option («без артикля») is set in the UI font, English ones in serif', () => {
    setup(ex({ id: 'ch2', type: 'choice', prompt: 'Выбери.', question: '___ sun.', options: ['The', '(без артикля)'], answerIndex: 0 }))
    expect(screen.getByText('The')).toHaveAttribute('lang', 'en')
    expect(screen.getByText('(без артикля)')).not.toHaveAttribute('lang')
  })

  it('wrong option → wrong, no override button', async () => {
    const { onDone, user } = setup(choice)
    await user.click(screen.getByRole('button', { name: 'An' }))
    await user.click(screen.getByRole('button', { name: 'Проверить' }))
    expect(screen.getByRole('status')).toHaveTextContent('Неверно')
    expect(screen.getByRole('status')).toHaveTextContent('Правильный ответ')
    expect(screen.queryByRole('button', { name: 'Мой ответ тоже верный' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Дальше' }))
    expect(onDone).toHaveBeenCalledWith(expect.objectContaining({ outcome: 'wrong' }))
  })
})

async function tapTiles(user: ReturnType<typeof userEvent.setup>, words: string[]) {
  for (const w of words) {
    const pool = within(screen.getByRole('group', { name: 'Слова' }))
    await user.click(pool.getAllByRole('button', { name: w })[0])
  }
}

describe('reorder', () => {
  it('tiles in the right order → «Верно»', async () => {
    const { onDone, user } = setup(reorder)
    await tapTiles(user, ['I', 'need', 'a', 'glass', 'of', 'water.'])
    await user.click(screen.getByRole('button', { name: 'Проверить' }))
    expect(screen.getByRole('status')).toHaveTextContent('Верно')
    await user.click(screen.getByRole('button', { name: 'Дальше' }))
    expect(onDone).toHaveBeenCalledWith(expect.objectContaining({ outcome: 'correct' }))
  })

  it('wrong order → wrong; a placed tile can be returned', async () => {
    const { onDone, user } = setup(reorder)
    await tapTiles(user, ['need', 'I'])
    const line = within(screen.getByRole('group', { name: 'Твой ответ' }))
    await user.click(line.getByRole('button', { name: 'need' }))
    expect(line.queryByRole('button', { name: 'need' })).not.toBeInTheDocument()
    await tapTiles(user, ['water.', 'of', 'a', 'glass', 'need'])
    await user.click(screen.getByRole('button', { name: 'Проверить' }))
    expect(screen.getByRole('status')).toHaveTextContent('Неверно')
    await user.click(screen.getByRole('button', { name: 'Дальше' }))
    expect(onDone).toHaveBeenCalledWith(expect.objectContaining({ outcome: 'wrong' }))
  })

  it('Проверить stays disabled until every tile is placed', async () => {
    const { user } = setup(reorder)
    await tapTiles(user, ['I'])
    expect(screen.getByRole('button', { name: 'Проверить' })).toBeDisabled()
  })
})

describe('findError', () => {
  it('tapping the faulty token → correct and shows the fixed sentence', async () => {
    const { onDone, user } = setup(findError)
    await user.click(screen.getByRole('button', { name: 'teacher' }))
    await user.click(screen.getByRole('button', { name: 'Проверить' }))
    expect(screen.getByRole('status')).toHaveTextContent('She is a teacher at my school.')
    await user.click(screen.getByRole('button', { name: 'Дальше' }))
    expect(onDone).toHaveBeenCalledWith(expect.objectContaining({ outcome: 'correct' }))
  })

  it('another token → wrong, override offered', async () => {
    const { onDone, user } = setup(findError)
    await user.click(screen.getByRole('button', { name: 'school.' }))
    await user.click(screen.getByRole('button', { name: 'Проверить' }))
    expect(screen.getByRole('status')).toHaveTextContent('Неверно')
    await user.click(screen.getByRole('button', { name: 'Мой ответ тоже верный' }))
    expect(onDone).toHaveBeenCalledWith(expect.objectContaining({ outcome: 'override' }))
  })
})

describe('transform', () => {
  it('shows source and instruction; correct and wrong paths', async () => {
    const { user } = setup(transform)
    expect(screen.getByText('He bought car.')).toBeInTheDocument()
    expect(screen.getByText('Добавь артикль.')).toBeInTheDocument()
    await user.type(screen.getByLabelText('Твой ответ'), 'He bought a car.')
    await user.click(screen.getByRole('button', { name: 'Проверить' }))
    expect(screen.getByRole('status')).toHaveTextContent('Верно')
  })

  it('wrong rewrite → wrong', async () => {
    const { user } = setup(transform)
    await user.type(screen.getByLabelText('Твой ответ'), 'He bought cars.')
    await user.click(screen.getByRole('button', { name: 'Проверить' }))
    expect(screen.getByRole('status')).toHaveTextContent('Неверно')
  })
})

describe('dictation', () => {
  it('hides the text, plays with the settings rate, accepts the typed text', async () => {
    await saveSettings(db, { ttsRate: 0.75 })
    const { onDone, user } = setup(dictation)
    expect(screen.queryByText('Can I have a coffee, please?')).not.toBeInTheDocument()
    expect(screen.getByText(/Не слышно\?/)).toBeInTheDocument()
    await waitFor(() => expect(screen.getByRole('button', { name: 'Послушать' })).toBeEnabled())
    await user.click(screen.getByRole('button', { name: 'Послушать' }))
    await waitFor(() =>
      expect(speakMock).toHaveBeenCalledWith('Can I have a coffee, please?', expect.objectContaining({ rate: 0.75 })),
    )
    await user.type(screen.getByLabelText('Твой ответ'), 'can i have a coffee please')
    await user.click(screen.getByRole('button', { name: 'Проверить' }))
    await user.click(screen.getByRole('button', { name: 'Дальше' }))
    expect(onDone).toHaveBeenCalledWith(expect.objectContaining({ outcome: 'correct' }))
  })

  it('misspelling is wrong (spelling is the point of dictation)', async () => {
    const { user } = setup(dictation)
    await user.type(screen.getByLabelText('Твой ответ'), 'Can I have a cofee, please?')
    await user.click(screen.getByRole('button', { name: 'Проверить' }))
    expect(screen.getByRole('status')).toHaveTextContent('Неверно')
  })
})

describe('minimalPair', () => {
  it('plays the target word repeatedly; choosing the heard word', async () => {
    const { onDone, user } = setup(minimalPair)
    await user.click(screen.getByRole('button', { name: 'Послушать' }))
    await user.click(screen.getByRole('button', { name: 'Послушать' }))
    await waitFor(() => expect(speakMock).toHaveBeenCalledTimes(2))
    expect(speakMock.mock.calls[0][0]).toBe('sheep')
    await user.click(screen.getByRole('button', { name: 'sheep' }))
    await user.click(screen.getByRole('button', { name: 'Проверить' }))
    await user.click(screen.getByRole('button', { name: 'Дальше' }))
    expect(onDone).toHaveBeenCalledWith(expect.objectContaining({ outcome: 'correct' }))
  })

  it('other word → wrong', async () => {
    const { onDone, user } = setup(minimalPair)
    await user.click(screen.getByRole('button', { name: 'ship' }))
    await user.click(screen.getByRole('button', { name: 'Проверить' }))
    await user.click(screen.getByRole('button', { name: 'Дальше' }))
    expect(onDone).toHaveBeenCalledWith(expect.objectContaining({ outcome: 'wrong' }))
  })
})

describe('speakPhrase without ASR (jsdom)', () => {
  it('falls back to self-rating: «Не получилось» → wrong', async () => {
    const { onDone, user } = setup(speakPhrase)
    expect(await screen.findByText('Закрой окно.')).toBeInTheDocument()
    await user.click(await screen.findByRole('button', { name: 'Показать ответ' }))
    expect(screen.queryByRole('button', { name: 'Говорить' })).not.toBeInTheDocument()
    expect(screen.getByText('Close the window, please.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Не получилось' }))
    await user.click(screen.getByRole('button', { name: 'Дальше' }))
    expect(onDone).toHaveBeenCalledWith(expect.objectContaining({ outcome: 'wrong' }))
  })

  it('«Получилось так же» → correct, «Почти» → almost', async () => {
    const a = setup(speakPhrase)
    await screen.findByRole('button', { name: 'Показать ответ' })
    await a.user.click(screen.getByRole('button', { name: 'Показать ответ' }))
    await a.user.click(screen.getByRole('button', { name: 'Получилось так же' }))
    await a.user.click(screen.getByRole('button', { name: 'Дальше' }))
    expect(a.onDone).toHaveBeenCalledWith(expect.objectContaining({ outcome: 'correct' }))
  })

  it('«Почти» maps to almost', async () => {
    const { onDone, user } = setup(speakPhrase)
    await user.click(await screen.findByRole('button', { name: 'Показать ответ' }))
    await user.click(screen.getByRole('button', { name: 'Почти' }))
    await user.click(screen.getByRole('button', { name: 'Дальше' }))
    expect(onDone).toHaveBeenCalledWith(expect.objectContaining({ outcome: 'almost' }))
  })

  it('asrMode selfCheck keeps self-rating even if ASR is supported', async () => {
    asr.supported = true
    await saveSettings(db, { asrMode: 'selfCheck' })
    setup(speakPhrase)
    expect(await screen.findByRole('button', { name: 'Показать ответ' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Говорить' })).not.toBeInTheDocument()
  })
})

describe('speakPhrase with ASR', () => {
  beforeEach(() => {
    asr.supported = true
  })

  it('grades only the first alternative, always shows the recognized text and the others', async () => {
    asr.recognize.mockResolvedValue(['close window please', 'Close the window, please.'])
    const { onDone, user } = setup(speakPhrase)
    await user.click(await screen.findByRole('button', { name: 'Говорить' }))
    const panel = await screen.findByRole('status')
    expect(panel).not.toHaveTextContent(/^Верно/)
    expect(screen.getByText(/Распознано:/)).toHaveTextContent('close window please')
    expect(screen.getByText(/Ещё варианты распознавания:/)).toHaveTextContent('Close the window, please.')
    await user.click(screen.getByRole('button', { name: 'Дальше' }))
    expect(onDone).toHaveBeenCalledWith(
      expect.objectContaining({ outcome: expect.stringMatching(/wrong|almost/), answer: 'close window please' }),
    )
  })

  it('correct recognition → correct', async () => {
    asr.recognize.mockResolvedValue(['close the window please'])
    const { onDone, user } = setup(speakPhrase)
    await user.click(await screen.findByRole('button', { name: 'Говорить' }))
    await screen.findByRole('status')
    await user.click(screen.getByRole('button', { name: 'Дальше' }))
    expect(onDone).toHaveBeenCalledWith(expect.objectContaining({ outcome: 'correct' }))
  })

  it('AsrError → userMessage, retry works', async () => {
    asr.recognize
      .mockRejectedValueOnce(new AsrError('no-speech'))
      .mockResolvedValueOnce(['close the window please'])
    const { user } = setup(speakPhrase)
    await user.click(await screen.findByRole('button', { name: 'Говорить' }))
    expect(await screen.findByText('Ничего не слышно — попробуй ещё раз.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Попробовать ещё раз' }))
    expect(await screen.findByRole('status')).toHaveTextContent('Верно')
  })

  it('AsrError → «Напечатать вместо этого» checks the typed answer', async () => {
    asr.recognize.mockRejectedValue(new AsrError('network'))
    const { onDone, user } = setup(speakPhrase)
    await user.click(await screen.findByRole('button', { name: 'Говорить' }))
    expect(await screen.findByText('Для распознавания речи нужен интернет. Проверь подключение.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Напечатать вместо этого' }))
    await user.type(screen.getByLabelText('Твой ответ'), 'Close the window, please.')
    await user.click(screen.getByRole('button', { name: 'Проверить' }))
    await user.click(screen.getByRole('button', { name: 'Дальше' }))
    expect(onDone).toHaveBeenCalledWith(expect.objectContaining({ outcome: 'correct' }))
  })

  it('self-rating is available after recognition and replaces the verdict', async () => {
    asr.recognize.mockResolvedValue(['close window'])
    const { onDone, user } = setup(speakPhrase)
    await user.click(await screen.findByRole('button', { name: 'Говорить' }))
    await screen.findByRole('status')
    await user.click(screen.getByRole('button', { name: 'Оценить самостоятельно' }))
    await user.click(screen.getByRole('button', { name: 'Получилось так же' }))
    await user.click(screen.getByRole('button', { name: 'Дальше' }))
    expect(onDone).toHaveBeenCalledWith(expect.objectContaining({ outcome: 'correct' }))
  })

  it('override on a wrong recognition', async () => {
    asr.recognize.mockResolvedValue(['open the door'])
    const { onDone, user } = setup(speakPhrase)
    await user.click(await screen.findByRole('button', { name: 'Говорить' }))
    await screen.findByRole('status')
    await user.click(screen.getByRole('button', { name: 'Мой ответ тоже верный' }))
    expect(onDone).toHaveBeenCalledWith(expect.objectContaining({ outcome: 'override', answer: 'open the door' }))
  })
})

describe('shadow', () => {
  it('shows the text and plays it; self-rating in jsdom', async () => {
    const { onDone, user } = setup(shadow)
    expect(screen.getByText('It is a small cafe.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Послушать' }))
    await waitFor(() => expect(speakMock).toHaveBeenCalled())
    await user.click(await screen.findByRole('button', { name: 'Показать ответ' }))
    await user.click(screen.getByRole('button', { name: 'Получилось так же' }))
    await user.click(screen.getByRole('button', { name: 'Дальше' }))
    expect(onDone).toHaveBeenCalledWith(expect.objectContaining({ outcome: 'correct' }))
  })

  it('ASR recognition of the repeated sentence', async () => {
    asr.supported = true
    asr.recognize.mockResolvedValue(['it is a small cafe'])
    const { onDone, user } = setup(shadow)
    await user.click(await screen.findByRole('button', { name: 'Говорить' }))
    await screen.findByRole('status')
    await user.click(screen.getByRole('button', { name: 'Дальше' }))
    expect(onDone).toHaveBeenCalledWith(expect.objectContaining({ outcome: 'correct' }))
  })
})

describe('paragraphOrder', () => {
  const tap = async (user: ReturnType<typeof userEvent.setup>, texts: string[]) => {
    for (const t of texts) {
      await user.click(within(screen.getByRole('group', { name: 'Предложения' })).getByRole('button', { name: t }))
    }
  }

  it('right order → correct', async () => {
    const { onDone, user } = setup(paragraphOrder)
    await tap(user, ['I have a dog.', 'The dog is small.', 'But it barks.'])
    await user.click(screen.getByRole('button', { name: 'Проверить' }))
    await user.click(screen.getByRole('button', { name: 'Дальше' }))
    expect(onDone).toHaveBeenCalledWith(expect.objectContaining({ outcome: 'correct' }))
  })

  it('wrong order → wrong and shows the right sequence', async () => {
    const { user } = setup(paragraphOrder)
    await tap(user, ['The dog is small.', 'I have a dog.', 'But it barks.'])
    await user.click(screen.getByRole('button', { name: 'Проверить' }))
    expect(screen.getByRole('status')).toHaveTextContent('Неверно')
    expect(screen.getByRole('status')).toHaveTextContent('I have a dog.')
  })
})

describe('selfCheck', () => {
  async function write(user: ReturnType<typeof userEvent.setup>) {
    await user.type(screen.getByLabelText('Твой ответ'), 'I woke up.')
    await user.click(screen.getByRole('button', { name: 'Показать образец' }))
  }

  it('≥80% of the checklist → correct', async () => {
    const { onDone, user } = setup(selfCheck)
    await write(user)
    expect(screen.getByText('I got up early.')).toBeInTheDocument()
    for (const item of ['Past Simple', 'Time words', 'Linking word', 'Punctuation']) {
      await user.click(screen.getByRole('checkbox', { name: item }))
    }
    await user.click(screen.getByRole('button', { name: 'Готово' }))
    expect(screen.getByRole('status')).toHaveTextContent('Верно')
    await user.click(screen.getByRole('button', { name: 'Дальше' }))
    expect(onDone).toHaveBeenCalledWith(expect.objectContaining({ outcome: 'correct' }))
  })

  it('<80% → wrong', async () => {
    const { onDone, user } = setup(selfCheck)
    await write(user)
    await user.click(screen.getByRole('checkbox', { name: 'Past Simple' }))
    await user.click(screen.getByRole('button', { name: 'Готово' }))
    await user.click(screen.getByRole('button', { name: 'Дальше' }))
    expect(onDone).toHaveBeenCalledWith(expect.objectContaining({ outcome: 'wrong' }))
    expect(screen.queryByRole('button', { name: 'Мой ответ тоже верный' })).not.toBeInTheDocument()
  })
})

describe('timed mode', () => {
  it('shows a 3 s timer and flags a slow answer', async () => {
    const now = vi.spyOn(Date, 'now')
    now.mockReturnValue(1_000)
    const { onDone, user } = setup(choice, { timed: true })
    expect(screen.getByRole('timer')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'The' }))
    now.mockReturnValue(5_000)
    await user.click(screen.getByRole('button', { name: 'Проверить' }))
    expect(screen.getByText('Медленно')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Дальше' }))
    expect(onDone).toHaveBeenCalledWith(expect.objectContaining({ outcome: 'correct', slow: true, elapsedMs: 4_000 }))
    now.mockRestore()
  })

  it('a fast answer is not slow; untimed shows no timer', async () => {
    const { onDone, user } = setup(choice, { timed: true })
    await user.click(screen.getByRole('button', { name: 'The' }))
    await user.click(screen.getByRole('button', { name: 'Проверить' }))
    expect(screen.queryByText('Медленно')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Дальше' }))
    expect(onDone).toHaveBeenCalledWith(expect.objectContaining({ slow: false }))
  })

  it('no timer by default', () => {
    setup(choice)
    expect(screen.queryByRole('timer')).not.toBeInTheDocument()
  })
})

describe('persistence and double tap', () => {
  it('correct → an answers row is written before onDone', async () => {
    const { onDone, user } = setup(choice, { persist: true })
    await user.click(screen.getByRole('button', { name: 'The' }))
    await user.click(screen.getByRole('button', { name: 'Проверить' }))
    await user.click(screen.getByRole('button', { name: 'Дальше' }))
    await waitFor(() => expect(onDone).toHaveBeenCalledTimes(1))
    const rows = await db.answers.toArray()
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ exerciseId: 'ch', correct: true })
  })

  it('wrong → a mistakes row', async () => {
    const { onDone, user } = setup(choice, { persist: true })
    await user.click(screen.getByRole('button', { name: 'An' }))
    await user.click(screen.getByRole('button', { name: 'Проверить' }))
    await user.click(screen.getByRole('button', { name: 'Дальше' }))
    await waitFor(() => expect(onDone).toHaveBeenCalled())
    expect(await db.mistakes.count()).toBe(1)
  })

  it('override → acceptedCandidate report with the typed answer', async () => {
    const { onDone, user } = setup(translate, { persist: true })
    await user.type(screen.getByLabelText('Твой ответ'), 'I stay in a little village')
    await user.click(screen.getByRole('button', { name: 'Проверить' }))
    await user.click(screen.getByRole('button', { name: 'Мой ответ тоже верный' }))
    await waitFor(() => expect(onDone).toHaveBeenCalledWith(expect.objectContaining({ outcome: 'override' })))
    expect(await db.reports.toArray()).toEqual([
      expect.objectContaining({ kind: 'acceptedCandidate', itemId: 'tr', text: 'I stay in a little village' }),
    ])
  })

  it('persist=false writes nothing', async () => {
    const { onDone, user } = setup(choice)
    await user.click(screen.getByRole('button', { name: 'The' }))
    await user.click(screen.getByRole('button', { name: 'Проверить' }))
    await user.click(screen.getByRole('button', { name: 'Дальше' }))
    expect(onDone).toHaveBeenCalledTimes(1)
    expect(await db.answers.count()).toBe(0)
  })

  it('double tap and Дальше + override → exactly one onDone and one row', async () => {
    const { onDone, user } = setup(translate, { persist: true })
    await user.type(screen.getByLabelText('Твой ответ'), 'wrong answer')
    await user.click(screen.getByRole('button', { name: 'Проверить' }))
    const next = screen.getByRole('button', { name: 'Дальше' })
    const override = screen.getByRole('button', { name: 'Мой ответ тоже верный' })
    await user.dblClick(next)
    await user.click(override)
    await waitFor(() => expect(onDone).toHaveBeenCalled())
    await new Promise((r) => setTimeout(r, 50))
    expect(onDone).toHaveBeenCalledTimes(1)
    expect(await db.answers.count()).toBe(1)
  })
})

describe('timed speech', () => {
  const rateSelf = async (user: ReturnType<typeof userEvent.setup>, now: ReturnType<typeof vi.spyOn>, rateAt: number) => {
    await user.click(await screen.findByRole('button', { name: 'Показать ответ' }))
    now.mockReturnValue(rateAt)
    await user.click(screen.getByRole('button', { name: 'Получилось так же' }))
  }

  it('self-rating: the clock stops at «Показать ответ», not at the rating tap', async () => {
    const now = vi.spyOn(Date, 'now')
    now.mockReturnValue(1_000)
    const { onDone, user } = setup(speakPhrase, { timed: true })
    await screen.findByRole('button', { name: 'Показать ответ' })
    now.mockReturnValue(2_000)
    await user.click(screen.getByRole('button', { name: 'Показать ответ' }))
    now.mockReturnValue(9_000)
    await user.click(screen.getByRole('button', { name: 'Получилось так же' }))
    await user.click(screen.getByRole('button', { name: 'Дальше' }))
    expect(onDone).toHaveBeenCalledWith(expect.objectContaining({ slow: false, elapsedMs: 1_000 }))
    now.mockRestore()
  })

  it('self-rating after 5 s is slow', async () => {
    const now = vi.spyOn(Date, 'now')
    now.mockReturnValue(1_000)
    const { onDone, user } = setup(speakPhrase, { timed: true })
    await screen.findByRole('button', { name: 'Показать ответ' })
    now.mockReturnValue(6_000)
    await rateSelf(user, now, 6_500)
    await user.click(screen.getByRole('button', { name: 'Дальше' }))
    expect(onDone).toHaveBeenCalledWith(expect.objectContaining({ slow: true }))
    now.mockRestore()
  })

  it('ASR: the clock stops when recognition starts', async () => {
    asr.supported = true
    const now = vi.spyOn(Date, 'now')
    now.mockReturnValue(1_000)
    asr.recognize.mockImplementation(async () => {
      now.mockReturnValue(20_000)
      return ['close the window please']
    })
    const { onDone, user } = setup(speakPhrase, { timed: true })
    await screen.findByRole('button', { name: 'Говорить' })
    now.mockReturnValue(2_000)
    await user.click(screen.getByRole('button', { name: 'Говорить' }))
    await screen.findByRole('status')
    await user.click(screen.getByRole('button', { name: 'Дальше' }))
    expect(onDone).toHaveBeenCalledWith(expect.objectContaining({ slow: false, elapsedMs: 1_000 }))
    now.mockRestore()
  })
})

describe('recognition lifecycle', () => {
  beforeEach(() => {
    asr.supported = true
  })

  it('mode-switch buttons are disabled while listening', async () => {
    asr.recognize.mockReturnValue(new Promise(() => {}))
    const { user } = setup(speakPhrase)
    await user.click(await screen.findByRole('button', { name: 'Говорить' }))
    expect(screen.getByRole('button', { name: 'Оценить самостоятельно' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Слушаю…' })).toBeDisabled()
  })

  it('a result arriving after unmount does nothing', async () => {
    let resolve!: (v: string[]) => void
    asr.recognize.mockReturnValue(new Promise<string[]>((r) => (resolve = r)))
    const err = vi.spyOn(console, 'error').mockImplementation(() => {})
    const onDone = vi.fn()
    const user = userEvent.setup()
    const { unmount } = render(<ExerciseView exercise={speakPhrase} onDone={onDone} persist={false} />)
    await user.click(await screen.findByRole('button', { name: 'Говорить' }))
    unmount()
    resolve(['close the window please'])
    await new Promise((r) => setTimeout(r, 20))
    expect(onDone).not.toHaveBeenCalled()
    expect(err).not.toHaveBeenCalled()
    err.mockRestore()
  })

  it('«Напечатать вместо этого» moves focus to the field', async () => {
    asr.recognize.mockRejectedValue(new AsrError('network'))
    const { user } = setup(speakPhrase)
    await user.click(await screen.findByRole('button', { name: 'Говорить' }))
    await user.click(await screen.findByRole('button', { name: 'Напечатать вместо этого' }))
    expect(screen.getByLabelText('Твой ответ')).toHaveFocus()
  })
})

describe('save failure', () => {
  async function failFirst() {
    apply.fail = 1
    const r = setup(choice, { persist: true })
    await r.user.click(screen.getByRole('button', { name: 'The' }))
    await r.user.click(screen.getByRole('button', { name: 'Проверить' }))
    await r.user.click(screen.getByRole('button', { name: 'Дальше' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Не удалось сохранить ответ')
    expect(r.onDone).not.toHaveBeenCalled()
    return r
  }

  it('retry saves and calls onDone once', async () => {
    const { onDone, user } = await failFirst()
    await user.click(screen.getByRole('button', { name: 'Повторить' }))
    await waitFor(() => expect(onDone).toHaveBeenCalledTimes(1))
    expect(await db.answers.count()).toBe(1)
  })

  it('continue without saving calls onDone once and writes nothing', async () => {
    const { onDone, user } = await failFirst()
    await user.click(screen.getByRole('button', { name: 'Дальше без сохранения' }))
    await waitFor(() => expect(onDone).toHaveBeenCalledTimes(1))
    expect(await db.answers.count()).toBe(0)
  })
})
