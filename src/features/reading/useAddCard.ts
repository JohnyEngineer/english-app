import { useCallback, useState } from 'react'
import { db } from '../../db/db'
import { levelFor } from '../../level/material'
import { useProfile } from '../../profile'
import { introduceItem } from '../../srs/cards'
import type { Phrase, Word } from '../../content/schema'

export type AddState = 'adding' | 'added' | 'failed'

/** «В карточки»: заводит карточки слова или фразы по уровню ученика; состояние — по id элемента. */
export function useAddCard(): { states: Record<string, AddState>; add: (item: Word | Phrase) => Promise<void> } {
  const { profile } = useProfile()
  const [states, setStates] = useState<Record<string, AddState>>({})
  const add = useCallback(
    async (item: Word | Phrase) => {
      const isWord = 'pos' in item
      const level = profile ? levelFor(isWord ? 'newWords' : 'phrases', profile) : 'A1'
      setStates((s) => ({ ...s, [item.id]: 'adding' }))
      try {
        await introduceItem(db, item, isWord ? 'word' : 'phrase', level, new Date())
        setStates((s) => ({ ...s, [item.id]: 'added' }))
      } catch {
        setStates((s) => ({ ...s, [item.id]: 'failed' }))
      }
    },
    [profile],
  )
  return { states, add }
}

/** Подпись кнопки «В карточки» по состоянию. */
export function addLabel(state: AddState | undefined): string {
  return state === 'added' ? 'В карточках' : state === 'failed' ? 'Повторить' : 'В карточки'
}
