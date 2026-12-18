import { useCallback, useEffect, useMemo, useState } from 'react'
import { HashRouter } from 'react-router-dom'
import { db } from './db/db'
import { getProfile, type Profile } from './db/kv'
import { requestPersistence } from './pwa/install'
import { ProfileContext } from './profile'
import { AppRoutes } from './routes'

export default function App() {
  // undefined = ещё не загружен, null = профиля нет
  const [profile, setProfile] = useState<Profile | null | undefined>(undefined)

  const reload = useCallback(async () => {
    setProfile((await getProfile(db)) ?? null)
  }, [])

  useEffect(() => {
    void reload()
    void requestPersistence()
  }, [reload])

  const value = useMemo(() => ({ profile: profile ?? undefined, reload }), [profile, reload])

  if (profile === undefined) return <p role="status">Загрузка…</p>
  return (
    <ProfileContext.Provider value={value}>
      <HashRouter>
        <AppRoutes />
      </HashRouter>
    </ProfileContext.Provider>
  )
}
