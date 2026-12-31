import { execFileSync } from 'child_process'
import { existsSync, readFileSync } from 'fs'
import { join } from 'path'
import { guideProblems, voiceLines } from '@bitbaum/sitekit/guide'
import { GUIDES, WORK_ROLES, guidePath } from '../guides'
import { DEMO_PERSONAS } from '../personas'
import { isPhoneStep, workPicture, workRoles } from '../work-pages'

/** `data-guide="name"`, or a name on a condition: `guide={late ? 'name' : undefined}`. */
const NAMED = 'guide=("[a-z-]+"|\\{[^}]*\\?\\s*.[a-z-]+. : undefined\\})'

const inPublic = (path: string) => join(process.cwd(), 'public', path)

describe('the walkthroughs of the demo', () => {
  it('has one for every persona, and only for personas', () => {
    expect(Object.keys(GUIDES).sort()).toEqual(DEMO_PERSONAS.map((p) => p.key).sort())
  })

  it('points at what is there and says aloud what it shows', () => {
    const source = execFileSync('git', ['grep', '-hoE', NAMED, '--', 'src/app', 'src/components'], {
      encoding: 'utf8',
    })
    expect(
      guideProblems(GUIDES, {
        // The job coach follows one case from the first wish to the first weeks.
        maxSteps: 9,
        marked: [...source.matchAll(/["']([a-z-]+)["']/g)].map((match) => match[1]),
        sides: DEMO_PERSONAS.map((p) => p.key),
        spoken: JSON.parse(readFileSync(inPublic('demo-voice/index.json'), 'utf8')),
      }),
    ).toEqual([])
    const silent = Object.keys(voiceLines(GUIDES)).filter(
      (file) => !existsSync(inPublic(`demo-voice/${file}.m4a`)),
    )
    expect(silent).toEqual([])
  })

  it('tells every colleague their work, what gets lost, and shows it', () => {
    expect(workRoles().map(({ key }) => key)).toEqual(WORK_ROLES)
    for (const { key, guide } of workRoles()) {
      expect(guide.work).toBeTruthy()
      guide.steps.forEach((step, index) => {
        expect({ key, index, lost: Boolean(step.lost) }).toEqual({ key, index, lost: true })
        const pictures = [workPicture(key, index)]
        if (!isPhoneStep(step)) pictures.push(workPicture(key, index, 'phone'))
        expect(pictures.filter((file) => !existsSync(inPublic(file)))).toEqual([])
      })
    }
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
