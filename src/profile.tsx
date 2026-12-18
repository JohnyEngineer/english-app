import { createContext, useContext } from 'react'
import type { Profile } from './db/kv'

type ProfileState = { profile: Profile | undefined; reload: () => Promise<void> }

export const ProfileContext = createContext<ProfileState>({ profile: undefined, reload: async () => {} })

/** Профиль пользователя; после онбординга экран вызывает reload(). */
export const useProfile = () => useContext(ProfileContext)
