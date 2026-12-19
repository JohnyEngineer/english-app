import { describe, expect, it } from 'vitest'
import { pruneContentCaches } from './contentCache'

function fakeCaches(names: string[]) {
  const left = new Set(names)
  return {
    left,
    storage: {
      keys: async () => [...left],
      delete: async (n: string) => left.delete(n),
    },
  }
}

describe('pruneContentCaches', () => {
  it('deletes content caches of other builds (and the old unversioned one), keeps the current and others', async () => {
    const c = fakeCaches(['content', 'content-old1', 'content-new2', 'workbox-precache-v2-x', 'other'])
    await pruneContentCaches('content-new2', c.storage)
    expect([...c.left].sort()).toEqual(['content-new2', 'other', 'workbox-precache-v2-x'])
  })
  it('does nothing without Cache Storage', async () => {
    await expect(pruneContentCaches('content-x', undefined)).resolves.toBeUndefined()
  })
})
