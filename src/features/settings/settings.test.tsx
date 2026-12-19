import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { SKILLS } from '../../content/levels'
import { db } from '../../db/db'
import { getProfile, getSettings, saveProfile, saveSettings, type Profile } from '../../db/kv'
import { exportAll } from '../../backup/backup'
import { ProfileContext } from '../../profile'

const tts = vi.hoisted(() => ({
  speak: vi.fn(async () => {}),
  voices: [] as unknown[],
}))
vi.mock('../../speech/tts', async () => {
  const actual = await vi.importActual<typeof import('../../speech/tts')>('../../speech/tts')
  return { ...actual, speak: tts.speak, listEnglishVoices: async () => tts.voices, pickVoice: () => undefined }
})

import { SettingsScreen } from './SettingsScreen'

const BAD = 'Это не файл копии приложения или он от другой версии.'

const profile = (over: Partial<Profile> = {}): Profile => ({
  goal: 'travel',
  levels: Object.fromEntries(SKILLS.map((s) => [s, 'B1'])) as Profile['levels'],
  levelChangedAt: Object.fromEntries(SKILLS.map((s) => [s, 0])) as Profile['levelChangedAt'],
  weakGrammar: [],
  onboardedAt: 1,
  lastTestAt: 1,
  ...over,
})

const reload = vi.fn(async () => {})

function renderSettings() {
  return render(
    <MemoryRouter>
      <ProfileContext.Provider value={{ profile: profile(), reload }}>
        <SettingsScreen />
      </ProfileContext.Provider>
    </MemoryRouter>,
  )
}

const answer = { exerciseId: 'e1', skill: 'grammar' as const, level: 'A1' as const, ruleKey: 'r', correct: true, at: 5 }

const fileOf = (text: string, name = 'backup.json') => new File([text], name, { type: 'application/json' })

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()))
  await saveProfile(db, profile())
  await db.answers.add(answer)
  tts.speak.mockClear()
  tts.voices = []
  reload.mockClear()
})

const upload = async (user: ReturnType<typeof userEvent.setup>, file: File) => {
  await user.upload(screen.getByLabelText('Файл копии'), file)
}

describe('SettingsScreen', () => {
  it('смена длительности занятия сохраняется и объясняет, когда применится', async () => {
    const user = userEvent.setup()
    renderSettings()
    const group = await screen.findByRole('group', { name: 'Длительность занятия' })
    await user.click(within(group).getByRole('button', { name: '25 мин' }))
    await waitFor(async () => expect((await getSettings(db)).sessionMinutes).toBe(25))
    expect(within(group).getByRole('button', { name: '25 мин' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByText('Применится со следующего занятия.')).toBeInTheDocument()
  })

  it('скорость озвучки и режим проверки речи сохраняются', async () => {
    const user = userEvent.setup()
    renderSettings()
    await user.click(await screen.findByRole('button', { name: '0.75×' }))
    await user.click(screen.getByRole('button', { name: 'Вручную' }))
    await waitFor(async () => {
      const s = await getSettings(db)
      expect(s.ttsRate).toBe(0.75)
      expect(s.asrMode).toBe('selfCheck')
    })
  })

  it('у переключателей говорения видны подписи', async () => {
    renderSettings()
    expect(await screen.findByText('Проверка речи')).toBeVisible()
    expect(screen.getByText('Сколько записей хранить')).toBeVisible()
  })

  it('в списке голосов нет «шуточных» голосов iOS', async () => {
    tts.voices = [
      { name: 'Samantha', lang: 'en-US', voiceURI: 'com.apple.voice.compact.en-US.Samantha' },
      { name: 'Zarvox', lang: 'en-US', voiceURI: 'com.apple.speech.synthesis.voice.Zarvox' },
      { name: 'Пузырьки', lang: 'en-US', voiceURI: 'com.apple.speech.synthesis.voice.Bubbles' },
      { name: 'Grandma', lang: 'en-GB', voiceURI: 'com.apple.eloquence.en-GB.Grandma' },
    ]
    renderSettings()
    await screen.findByRole('option', { name: 'Samantha (en-US)' })
    expect(screen.queryByRole('option', { name: /Zarvox|Пузырьки|Grandma/ })).not.toBeInTheDocument()
  })

  it('голос выбирается и прослушивается с текущей скоростью', async () => {
    const voice = { name: 'Daniel', lang: 'en-GB', voiceURI: 'daniel-uri' }
    tts.voices = [{ name: 'Samantha', lang: 'en-US', voiceURI: 'sam-uri' }, voice]
    const user = userEvent.setup()
    await saveSettings(db, { ttsRate: 1.25 })
    renderSettings()
    const select = await screen.findByLabelText('Голос')
    await screen.findByRole('option', { name: 'Daniel (en-GB)' })
    await user.selectOptions(select, 'daniel-uri')
    await waitFor(async () => expect((await getSettings(db)).voiceURI).toBe('daniel-uri'))
    await user.click(screen.getByRole('button', { name: 'Прослушать' }))
    expect(tts.speak).toHaveBeenCalledWith(expect.any(String), { voice, rate: 1.25 })
    expect(screen.getByText(/Улучшенные голоса: Настройки iPhone → Универсальный доступ → Устн\. контент → Голоса/)).toBeInTheDocument()
  })

  describe('восстановление из копии (Review Focus 5)', () => {
    it.each([
      ['чужой JSON', '{"hello":1}'],
      ['не JSON', 'не json вообще'],
      ['другая версия', JSON.stringify({ format: 'english-app-backup', version: 2, exportedAt: 1, tables: {} })],
      ['неизвестная таблица', JSON.stringify({ format: 'english-app-backup', version: 1, exportedAt: 1, tables: { evil: [{}] } })],
    ])('%s: сообщение, данные не тронуты', async (_n, text) => {
      const user = userEvent.setup()
      renderSettings()
      await screen.findByRole('group', { name: 'Длительность занятия' })
      await upload(user, fileOf(text))
      expect(await screen.findByText(BAD)).toBeInTheDocument()
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
      expect(await db.answers.count()).toBe(1)
      expect(await getProfile(db)).toEqual(profile())
      expect(reload).not.toHaveBeenCalled()
    })

    it('верный файл: подтверждение, предупреждение о записях, импорт и перезагрузка профиля', async () => {
      const user = userEvent.setup()
      const other = { ...profile(), goal: 'work' as const }
      const file = {
        format: 'english-app-backup', version: 1, exportedAt: 9,
        tables: { kv: [{ key: 'profile', value: other }], answers: [{ ...answer, id: 7, exerciseId: 'from-file' }] },
      }
      await db.recordings.add({ kind: 'phrase', refId: 'p', blob: new Blob(['x']), mimeType: 'audio/webm', createdAt: 1 })
      renderSettings()
      await screen.findByRole('group', { name: 'Длительность занятия' })
      await upload(user, fileOf(JSON.stringify(file)))
      const dialog = await screen.findByRole('dialog')
      expect(within(dialog).getByText(/записи голоса на этом устройстве тоже удалятся/i)).toBeInTheDocument()
      // до подтверждения ничего не изменилось
      expect((await db.answers.toArray()).map((a) => a.exerciseId)).toEqual(['e1'])
      await user.click(within(dialog).getByRole('button', { name: 'Заменить данные' }))
      expect(await screen.findByText('Копия восстановлена.')).toBeInTheDocument()
      expect((await db.answers.toArray()).map((a) => a.exerciseId)).toEqual(['from-file'])
      expect(await db.recordings.count()).toBe(0)
      expect((await getProfile(db))?.goal).toBe('work')
      expect(reload).toHaveBeenCalled()
    })

    it('отмена подтверждения ничего не меняет', async () => {
      const user = userEvent.setup()
      const file = { format: 'english-app-backup', version: 1, exportedAt: 9, tables: { answers: [] } }
      renderSettings()
      await screen.findByRole('group', { name: 'Длительность занятия' })
      await upload(user, fileOf(JSON.stringify(file)))
      const dialog = await screen.findByRole('dialog')
      await user.click(within(dialog).getByRole('button', { name: 'Не заменять' }))
      expect(await db.answers.count()).toBe(1)
      expect(reload).not.toHaveBeenCalled()
    })
  })

  describe('сохранение копии', () => {
    beforeEach(() => {
      URL.createObjectURL = vi.fn(() => 'blob:x')
      URL.revokeObjectURL = vi.fn()
    })

    it('скачивает english-backup-<день>.json и обновляет lastBackupAt', async () => {
      const user = userEvent.setup()
      const names: string[] = []
      const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
        names.push(this.download)
      })
      renderSettings()
      await user.click(await screen.findByRole('button', { name: 'Сохранить копию' }))
      await screen.findByText('Копия сохранена.')
      expect(names).toHaveLength(1)
      expect(names[0]).toMatch(/^english-backup-\d{4}-\d{2}-\d{2}\.json$/)
      const p = await getProfile(db)
      expect(p?.lastBackupAt).toBeGreaterThan(Date.now() - 5000)
      expect(reload).toHaveBeenCalled()
      click.mockRestore()
    })

    it('записи голоса попадают в файл только по галочке', async () => {
      const user = userEvent.setup()
      // fake-indexeddb под jsdom не хранит Blob (в Safari хранит), поэтому строка подставляется на границе таблицы
      vi.spyOn(db.tables.find((t) => t.name === 'recordings')!, 'toArray').mockResolvedValue([
        { id: 1, kind: 'phrase', refId: 'p', blob: new Blob(['x']), mimeType: 'audio/webm', createdAt: 1 },
      ])
      const blobs: Blob[] = []
      URL.createObjectURL = vi.fn((b: Blob | MediaSource) => {
        blobs.push(b as Blob)
        return 'blob:x'
      })
      const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
      renderSettings()
      await user.click(await screen.findByRole('checkbox', { name: 'С записями голоса' }))
      await user.click(screen.getByRole('button', { name: 'Сохранить копию' }))
      await screen.findByText('Копия сохранена.')
      const text = await blobs[0].text()
      expect(JSON.parse(text).tables.recordings).toHaveLength(1)
      click.mockRestore()
      vi.restoreAllMocks()
    })

    it('если доступно системное «Поделиться файлом», используется оно', async () => {
      const user = userEvent.setup()
      const share = vi.fn(async () => {})
      Object.assign(navigator, { canShare: () => true, share })
      renderSettings()
      await user.click(await screen.findByRole('button', { name: 'Сохранить копию' }))
      await screen.findByText('Копия сохранена.')
      expect(share).toHaveBeenCalledTimes(1)
      expect((await getProfile(db))?.lastBackupAt).toBeGreaterThan(0)
      Object.assign(navigator, { canShare: undefined, share: undefined })
    })

    it('если пользователь закрыл окно «Поделиться», lastBackupAt не меняется', async () => {
      const user = userEvent.setup()
      const share = vi.fn(async () => {
        throw new DOMException('cancel', 'AbortError')
      })
      Object.assign(navigator, { canShare: () => true, share })
      renderSettings()
      await user.click(await screen.findByRole('button', { name: 'Сохранить копию' }))
      await waitFor(() => expect(share).toHaveBeenCalled())
      expect((await getProfile(db))?.lastBackupAt).toBeUndefined()
      expect(screen.queryByText('Копия сохранена.')).not.toBeInTheDocument()
      Object.assign(navigator, { canShare: undefined, share: undefined })
    })
  })

  describe('жалобы и варианты ответов', () => {
    it('копируются в буфер', async () => {
      const user = userEvent.setup()
      await db.reports.bulkAdd([
        { kind: 'contentError', itemId: 'ex-1', text: 'опечатка', at: 1 },
        { kind: 'acceptedCandidate', itemId: 'ex-2', text: 'I am going', at: 2 },
      ])
      const writeText = vi.fn(async (_t: string) => {})
      Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
      renderSettings()
      await user.click(await screen.findByRole('button', { name: 'Скопировать жалобы и варианты ответов' }))
      await screen.findByText('Скопировано.')
      const text = writeText.mock.calls[0][0] as string
      expect(text).toContain('ex-1')
      expect(text).toContain('опечатка')
      expect(text).toContain('I am going')
    })

    it('без записей пишет, что копировать нечего', async () => {
      const user = userEvent.setup()
      renderSettings()
      await user.click(await screen.findByRole('button', { name: 'Скопировать жалобы и варианты ответов' }))
      expect(await screen.findByText('Пока нет жалоб и вариантов ответов.')).toBeInTheDocument()
    })
  })

  describe('сброс', () => {
    const open = async (user: ReturnType<typeof userEvent.setup>) => {
      renderSettings()
      await user.click(await screen.findByRole('button', { name: 'Сбросить всё' }))
      return screen.findByRole('dialog')
    }

    it('без слова «удалить» ничего не стирается', async () => {
      const user = userEvent.setup()
      const dialog = await open(user)
      const confirm = within(dialog).getByRole('button', { name: 'Удалить всё' })
      expect(confirm).toBeDisabled()
      await user.click(confirm)
      await user.type(within(dialog).getByLabelText('Слово для подтверждения'), 'удал')
      expect(confirm).toBeDisabled()
      await user.click(confirm)
      expect(await db.answers.count()).toBe(1)
      expect(await getProfile(db)).toBeDefined()
      expect(reload).not.toHaveBeenCalled()
    })

    it('«Не удалять» закрывает окно, данные на месте', async () => {
      const user = userEvent.setup()
      const dialog = await open(user)
      await user.click(within(dialog).getByRole('button', { name: 'Не удалять' }))
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
      expect(await db.answers.count()).toBe(1)
    })

    it('со словом «удалить» база очищается, профиль перечитывается', async () => {
      const user = userEvent.setup()
      const dialog = await open(user)
      await user.type(within(dialog).getByLabelText('Слово для подтверждения'), 'Удалить')
      await user.click(within(dialog).getByRole('button', { name: 'Удалить всё' }))
      await waitFor(async () => expect(await db.answers.count()).toBe(0))
      expect(await getProfile(db)).toBeUndefined()
      expect(reload).toHaveBeenCalled()
    })
  })

  it('экспорт целиком round-trip: файл из exportAll проходит проверку', async () => {
    const user = userEvent.setup()
    const text = JSON.stringify(await exportAll(db, { includeRecordings: false }))
    renderSettings()
    await screen.findByRole('group', { name: 'Длительность занятия' })
    await upload(user, fileOf(text))
    expect(await screen.findByRole('dialog')).toBeInTheDocument()
  })
})
