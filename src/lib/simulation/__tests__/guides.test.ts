import { execFileSync } from 'child_process'
import { existsSync, readFileSync } from 'fs'
import { join } from 'path'
import { GUIDES, guidePath, voiceOf } from '../guides'
import { DEMO_PERSONAS } from '../personas'

const steps = Object.entries(GUIDES).flatMap(([role, guide]) =>
  guide.steps.map((step, index) => ({ ...step, role, index, file: voiceOf(role, index) })),
)

describe('the walkthroughs of the demo', () => {
  it('has one for every persona, and only for personas', () => {
    expect(Object.keys(GUIDES).sort()).toEqual(DEMO_PERSONAS.map((p) => p.key).sort())
    const keys = DEMO_PERSONAS.map((p) => p.key)
    expect(steps.filter((step) => !keys.includes(step.as))).toEqual([])
  })

  it('stays short enough to be finished', () => {
    for (const { steps: list } of Object.values(GUIDES)) {
      expect(list.length).toBeGreaterThanOrEqual(3)
      expect(list.length).toBeLessThanOrEqual(5)
    }
    expect(steps.filter((step) => step.text.length > 170)).toEqual([])
  })

  it('points only at parts of the product that are marked', () => {
    const source = execFileSync('git', ['grep', '-hoE', 'data-guide="[a-z]+"', '--', 'src'], {
      encoding: 'utf8',
    })
    const marked = new Set([...source.matchAll(/data-guide="([a-z]+)"/g)].map((m) => m[1]))
    const used = new Set(steps.map((step) => step.spot))
    expect([...used].filter((spot) => !marked.has(spot))).toEqual([])
    expect([...marked].filter((spot) => !used.has(spot))).toEqual([])
  })

  it('says aloud exactly what it shows', () => {
    const dir = join(process.cwd(), 'public', 'demo-voice')
    const spoken = JSON.parse(readFileSync(join(dir, 'index.json'), 'utf8'))
    // Changed a sentence? Record it again: scripts/media/demo-voice.mjs
    expect(spoken).toEqual(Object.fromEntries(steps.map((step) => [step.file, step.text])))
    expect(steps.filter((step) => !existsSync(join(dir, `${step.file}.m4a`)))).toEqual([])
  })

  it('names the client by the name the demo gives them', () => {
    expect(DEMO_PERSONAS.find((p) => p.key === 'klient')?.name).toMatch(/^Selam /)
  })

  it('lets the sign-in land only on a page of a walkthrough, as the right persona', () => {
    expect(guidePath('klient', '/portal/opportunities')).toBe('/portal/opportunities')
    expect(guidePath('jobcoach', '/portal/opportunities')).toBeNull()
    expect(guidePath('admin', 'https://example.com')).toBeNull()
    expect(guidePath('admin', null)).toBeNull()
  })
})
