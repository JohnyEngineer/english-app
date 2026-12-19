type CacheNames = Pick<CacheStorage, 'keys' | 'delete'>

/**
 * Удаляет кэши контента прошлых сборок (`content-<сборка>` и старый `content`). Имя кэша меняется
 * с каждой сборкой, поэтому новый код никогда не получает JSON, закэшированный для старого кода.
 */
export async function pruneContentCaches(
  current: string,
  storage: CacheNames | undefined = globalThis.caches,
): Promise<void> {
  if (!storage) return
  const names = await storage.keys()
  await Promise.all(
    names.filter((n) => (n === 'content' || n.startsWith('content-')) && n !== current).map((n) => storage.delete(n)),
  )
}
