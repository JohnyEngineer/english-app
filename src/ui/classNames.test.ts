/// <reference types="node" />
import { readdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

// Классы компонентов из components.css (.progress, .badge, .card …) — общие. Если экран возьмёт такое же
// имя для своего корня, на него молча лягут стили компонента (так экран «Прогресс» схлопывался в полоску 6 px).
const strip = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '')
const ui = strip(readFileSync(resolve(process.cwd(), 'src/ui/components.css'), 'utf8'))
const uiClasses = new Set([...ui.matchAll(/(?:^|[}\s,])\.([a-z][\w-]*)\s*[{,]/gm)].map((m) => m[1]))

function files(dir: string, ext: RegExp): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((d) =>
    d.isDirectory() ? files(join(dir, d.name), ext) : ext.test(d.name) ? [join(dir, d.name)] : [],
  )
}

describe('class names of screens', () => {
  it('screens do not reuse a component class as their own block name', () => {
    expect(uiClasses.has('progress')).toBe(true)
    const offenders: string[] = []
    for (const f of files(resolve(process.cwd(), 'src/features'), /\.css$/)) {
      // правило ровно для класса компонента (без родителя) — переопределение компонента на уровне экрана
      for (const m of strip(readFileSync(f, 'utf8')).matchAll(/(?:^|})\s*\.([a-z][\w-]*)\s*\{/g)) {
        if (uiClasses.has(m[1])) offenders.push(`${f.split('/src/')[1]}: .${m[1]}`)
      }
    }
    expect(offenders).toEqual([])
  })
})
