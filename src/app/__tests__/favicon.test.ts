import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { BRAND, BRANDS } from '@/lib/config/brand'
import { GET } from '../brand/[file]/route'

/**
 * Browsers request /favicon.ico whatever the page's <link rel=icon> says, and
 * it was a 404 on every page load until 2026-12-08. The .ico is a
 * file; every other icon is drawn from the operator's preset.
 */
const root = path.resolve(__dirname, '../../..')
const read = (p: string) => readFileSync(path.join(root, p))

function brandPrimary(): [number, number, number] {
  const css = read('src/app/globals.css').toString()
  const m = css.match(/:root \{[\s\S]*?--color-brand-primary:\s*(\d+)\s+(\d+)\s+(\d+);/)
  if (!m) throw new Error('--color-brand-primary not found')
  return [Number(m[1]), Number(m[2]), Number(m[3])]
}

const hex = (rgb: number[]) => '#' + rgb.map((n) => n.toString(16).padStart(2, '0')).join('')

describe('favicon', () => {
  it('ships /favicon.ico as a real icon file with a 32px image', () => {
    const ico = read('public/favicon.ico')
    // ICONDIR: reserved 0, type 1 (icon), count >= 1
    expect(ico.readUInt16LE(0)).toBe(0)
    expect(ico.readUInt16LE(2)).toBe(1)
    const count = ico.readUInt16LE(4)
    const widths = Array.from({ length: count }, (_, i) => ico[6 + i * 16] || 256)
    expect(widths).toContain(32)
  })

  it('draws the app icon in the operator colour, which is the brand token', async () => {
    expect(BRANDS.aoz.colors.mark.toLowerCase()).toBe(hex(brandPrimary()).toLowerCase())
    const response = await GET(new Request('http://localhost/brand/icon.svg'), {
      params: Promise.resolve({ file: 'icon.svg' }),
    })
    const svg = await response.text()
    expect(svg).toContain(`fill="${BRAND.colors.mark}"`)
    expect(svg).toContain(`>${BRAND.shortName.charAt(0)}<`)
  })
})
