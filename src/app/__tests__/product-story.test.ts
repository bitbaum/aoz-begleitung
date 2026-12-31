import { afterEach, expect, it, vi } from 'vitest'

/** The blog, roadmap and changelog name the first organisation on every page. */
afterEach(() => {
  vi.unstubAllEnvs()
  vi.resetModules()
})

async function paths(brand: string): Promise<string[]> {
  vi.stubEnv('NEXT_PUBLIC_BRAND', brand)
  vi.stubEnv('NEXT_PUBLIC_APP_URL', 'https://portal.example.org')
  vi.resetModules()
  const { default: sitemap } = await import('../sitemap')
  return sitemap().map((entry) => new URL(entry.url).pathname)
}

const STORY = /^\/(blog|roadmap|changelog)/

it('another organisation does not publish how the product was made for the first one', async () => {
  expect((await paths('aoz')).some((path) => STORY.test(path))).toBe(true)
  const muster = await paths('muster')
  expect(muster.filter((path) => STORY.test(path))).toEqual([])
  expect(muster).toContain('/impressum')
})
