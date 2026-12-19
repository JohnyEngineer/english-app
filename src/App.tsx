import { useCallback, useEffect, useMemo, useState } from 'react'
import { HashRouter } from 'react-router-dom'
import { db } from './db/db'
import { getProfile, getSettings, type Profile } from './db/kv'
import { requestPersistence } from './pwa/install'
import { listEnglishVoices } from './speech/tts'
import { ErrorBox } from './ui/ErrorBoundary'
import { ProfileContext } from './profile'
import { AppRoutes } from './routes'

export default function App() {
  // undefined = ещё не загружен, null = профиля нет
  const [profile, setProfile] = useState<Profile | null | undefined>(undefined)
  const [loadFailed, setLoadFailed] = useState(false)

  const reload = useCallback(async () => {
    // настройки в памяти для озвучки (после сброса или восстановления копии — тоже свежие)
    void getSettings(db).catch(() => {})
    setProfile((await getProfile(db)) ?? null)
  }, [])

  useEffect(() => {
    // без профиля приложение не открыть: вместо вечной «Загрузки…» — ошибка с «Перезагрузить»
    reload().catch(() => setLoadFailed(true))
    void requestPersistence()
    // голоса загружаются заранее: озвучка по нажатию не ждёт списка
    void listEnglishVoices()
  }, [reload])

  const value = useMemo(() => ({ profile: profile ?? undefined, reload }), [profile, reload])

  if (loadFailed && profile === undefined) return <ErrorBox />
  if (profile === undefined) return <p role="status">Загрузка…</p>
  return (
    <ProfileContext.Provider value={value}>
      <HashRouter>
        <AppRoutes />
      </HashRouter>
    </ProfileContext.Provider>
  )
}
