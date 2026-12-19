import { useCallback, useEffect, useState } from 'react'
import { db } from '../../db/db'
import { getSettings, saveSettings, type Settings } from '../../db/kv'
import { listEnglishVoices, pickableVoices, pickVoice, speak } from '../../speech/tts'
import { Button } from '../../ui/Button'
import { SegmentedControl } from '../../ui/SegmentedControl'
import { BackupSection } from './BackupSection'
import { ReportsSection } from './ReportsSection'
import { ResetSection } from './ResetSection'
import './settings.css'

const SAMPLE = 'Hello! This is how I sound.'

/** Экран «Настройки»: занятие, озвучка, проверка речи, записи, копия данных, жалобы, сброс. */
export function SettingsScreen() {
  const [settings, setSettings] = useState<Settings>()
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([])
  const [error, setError] = useState<unknown>()

  const load = useCallback(() => {
    getSettings(db).then(setSettings, setError)
  }, [])

  useEffect(() => {
    load()
    let alive = true
    void listEnglishVoices().then((v) => alive && setVoices(v))
    return () => {
      alive = false
    }
  }, [load])

  if (error) throw error
  if (!settings) return <p role="status">Загрузка…</p>

  const change = (patch: Partial<Settings>) => {
    setSettings({ ...settings, ...patch })
    void saveSettings(db, patch)
  }

  const chosen = voices.find((v) => v.voiceURI === settings.voiceURI)
  const preview = () => void speak(SAMPLE, { voice: chosen ?? pickVoice(voices, 'en-US'), rate: settings.ttsRate })

  return (
    <div className="settings">
      <h1>Настройки</h1>

      <section className="settings-group" aria-labelledby="settings-session">
        <h2 id="settings-session">Занятие</h2>
        <SegmentedControl
          label="Длительность занятия"
          options={[
            { value: 10, label: '10 мин' },
            { value: 15, label: '15 мин' },
            { value: 25, label: '25 мин' },
          ]}
          value={settings.sessionMinutes}
          onChange={(v) => change({ sessionMinutes: v })}
        />
        <p className="caption">Применится со следующего занятия.</p>
      </section>

      <section className="settings-group" aria-labelledby="settings-voice">
        <h2 id="settings-voice">Озвучка</h2>
        <SegmentedControl
          label="Скорость озвучки"
          options={[
            { value: 0.75, label: '0.75×' },
            { value: 1, label: '1×' },
            { value: 1.25, label: '1.25×' },
          ]}
          value={settings.ttsRate}
          onChange={(v) => change({ ttsRate: v })}
        />
        <label className="settings-field">
          <span>Голос</span>
          <select
            className="settings-input"
            value={settings.voiceURI ?? ''}
            onChange={(e) => change({ voiceURI: e.target.value || undefined })}
          >
            <option value="">Автоматически</option>
            {pickableVoices(voices, settings.voiceURI).map((v) => (
              <option key={v.voiceURI} value={v.voiceURI}>
                {`${v.name} (${v.lang})`}
              </option>
            ))}
          </select>
        </label>
        <Button block variant="secondary" onClick={preview}>
          Прослушать
        </Button>
        <p className="caption">Улучшенные голоса: Настройки iPhone → Универсальный доступ → Устн. контент → Голоса.</p>
      </section>

      <section className="settings-group" aria-labelledby="settings-speech">
        <h2 id="settings-speech">Говорение</h2>
        {/* видимая подпись; для диктора имя группы задаёт label */}
        <p className="settings-sub" aria-hidden="true">Проверка речи</p>
        <SegmentedControl
          label="Проверка речи"
          options={[
            { value: 'auto', label: 'Автоматически' },
            { value: 'selfCheck', label: 'Вручную' },
          ]}
          value={settings.asrMode}
          onChange={(v) => change({ asrMode: v })}
        />
        <p className="caption">Вручную: ты слушаешь свою запись и оцениваешь её без распознавания речи.</p>
        <p className="settings-sub" aria-hidden="true">Сколько записей хранить</p>
        <SegmentedControl
          label="Сколько записей хранить"
          options={[
            { value: 20, label: '20' },
            { value: 50, label: '50' },
            { value: 100, label: '100' },
          ]}
          value={settings.keepRecordings}
          onChange={(v) => change({ keepRecordings: v })}
        />
        <p className="caption">Старые записи удаляются, когда их становится больше.</p>
      </section>

      <BackupSection onImported={load} />
      <ReportsSection />
      <ResetSection />
    </div>
  )
}
