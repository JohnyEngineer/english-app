/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

// jsdom не применяет CSS, поэтому зоны нажатия проверяем по самому файлу стилей:
// у правил для нажимаемых элементов высота не меньше 44 px (или токен --tap / --tap-lg / --nav-h).
const css = readFileSync(resolve(process.cwd(), 'src/ui/components.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
const INTERACTIVE = /(^|[\s>+~,(])(button|a)(?=$|[\s.:[,>+~)])|\.(btn|icon-btn|row|tile|rate)\b/
const OK_VARS = new Set(['--tap', '--tap-lg', '--nav-h'])

function tooSmall(value: string): boolean {
  const px = /^(\d+(?:\.\d+)?)px$/.exec(value)
  if (px) return Number(px[1]) < 44
  const v = /^var\((--[\w-]+)\)$/.exec(value)
  return v ? !OK_VARS.has(v[1]) : false
}

describe('tap targets in components.css', () => {
  it('interactive elements are at least 44px tall', () => {
    expect(css.length).toBeGreaterThan(1000)
    const offenders: string[] = []
    for (const [, selector, body] of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
      const sel = selector.trim()
      if (sel.startsWith('@') || sel.includes('::') || !INTERACTIVE.test(sel)) continue
      for (const [, prop, value] of body.matchAll(/(?:^|;)\s*(min-height|height)\s*:\s*([^;]+)/g)) {
        if (tooSmall(value.trim())) offenders.push(`${sel} { ${prop}: ${value.trim()} }`)
      }
    }
    expect(offenders).toEqual([])
  })

  it('the segmented control buttons use the tap token', () => {
    expect(css).toMatch(/\.segmented button\s*\{[^}]*min-height:\s*var\(--tap\)/)
  })
})
