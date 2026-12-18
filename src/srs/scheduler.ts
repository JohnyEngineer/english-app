import { createEmptyCard, fsrs, type Card, type Grade, type State } from 'ts-fsrs'
import type { FsrsState } from './types'

/** 1 Снова, 2 Трудно, 3 Хорошо, 4 Легко */
export type Rating = 1 | 2 | 3 | 4

const scheduler = fsrs({ request_retention: 0.9, enable_fuzz: true })

function toCard(s: FsrsState): Card {
  return {
    due: new Date(s.due),
    stability: s.stability,
    difficulty: s.difficulty,
    scheduled_days: s.scheduled_days,
    learning_steps: s.learning_steps,
    reps: s.reps,
    lapses: s.lapses,
    state: s.state as number as State,
    last_review: s.last_review ? new Date(s.last_review) : undefined,
  }
}

function fromCard(c: Card): FsrsState {
  return {
    due: c.due.getTime(),
    stability: c.stability,
    difficulty: c.difficulty,
    scheduled_days: c.scheduled_days,
    learning_steps: c.learning_steps,
    reps: c.reps,
    lapses: c.lapses,
    state: c.state as number as FsrsState['state'],
    last_review: c.last_review ? c.last_review.getTime() : undefined,
  }
}

export function newState(now: Date): FsrsState {
  return fromCard(createEmptyCard(now))
}

export function review(state: FsrsState, rating: Rating, now: Date): FsrsState {
  return fromCard(scheduler.next(toCard(state), now, rating as Grade).card)
}

export function dueAt(state: FsrsState): number {
  return state.due
}
