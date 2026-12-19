/**
 * Отдаёт файл пользователю без внешних сервисов. Где есть системное «Поделиться файлом»
 * (iPhone, установленное приложение) — используем его, иначе скачиваем через `<a download>`.
 * Возвращает false, если пользователь закрыл окно «Поделиться».
 */
export async function saveFile(file: File): Promise<boolean> {
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean }
  if (typeof nav.share === 'function' && nav.canShare?.({ files: [file] })) {
    try {
      await nav.share({ files: [file] })
      return true
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return false
      // другая ошибка «Поделиться» — пробуем обычное скачивание
    }
  }
  const url = URL.createObjectURL(file)
  const a = document.createElement('a')
  a.href = url
  a.download = file.name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
  return true
}
