import { kindOfTitle, taskMixOfTitle } from '@/lib/config/task-words'
import { zuerich } from '@/lib/config/regions/zuerich'
import { jobsByLink } from '../read-pasted'
import { leadsOfSitemap } from '../sources'

const [city] = zuerich.jobSources
const list = (...paths: string[]) =>
  `<urlset>${paths.map((path) => `<url><loc>${city.jobPrefix}${path}</loc></url>`).join('')}
   <url><loc>https://elsewhere.example/job/Koch/1/</loc></url></urlset>`

describe('a public list of jobs', () => {
  it('gives the title, the number and the link, and nothing from elsewhere', () => {
    expect(leadsOfSitemap(list('G%C3%A4rtnerin-Garten-und-Landschaftsbau/1377738157/'), city)).toEqual(
      [
        {
          externalId: '1377738157',
          title: 'Gärtnerin Garten und Landschaftsbau',
          organisation: city.employer,
          location: city.place,
          url: `${city.jobPrefix}G%C3%A4rtnerin-Garten-und-Landschaftsbau/1377738157/`,
        },
      ],
    )
  })

  it('reads a workload as one, and skips what it cannot read', () => {
    const [lead] = leadsOfSitemap(list('Business-Engineerin-%2880-100-%29/1/'), city)
    expect(lead.title).toBe('Business Engineerin (80–100 %)')
    expect(leadsOfSitemap(list('%E0%A4%A/2/', 'Koch/', 'Koch/3/', 'Koch/3/'), city)).toHaveLength(1)
  })
})

describe('what a title says', () => {
  it.each([
    ['Mitarbeiterin Reinigung 50 %', ['CLEANING']],
    ['Küchenhilfe im Stundenlohn', ['KITCHEN']],
    ['ICT-Supporter', ['IT']],
    ['Juristin Strassenverkehrsrecht', []],
    ['Aide de cuisine', ['KITCHEN']],
  ])('%s', (title, tasks) => {
    expect(Object.keys(taskMixOfTitle(title))).toEqual(tasks)
  })
  it('knows an apprenticeship and an internship', () => {
    expect(kindOfTitle('Lehrstelle 2027 Fachfrau Gesundheit EFZ')).toBe('APPRENTICESHIP')
    expect(kindOfTitle('Hochschulpraktikantin Kommunikation')).toBe('INTERNSHIP')
    expect(kindOfTitle('Gärtnerin')).toBe('EMPLOYMENT')
  })
})

it('reads pasted jobs without an AI: the words above a link are its title', () => {
  expect(
    jobsByLink('Ihre neuen Stellen\n\nLogistiker 80%\nMuster AG\n<https://a.example/1>\nKoch (https://a.example/2)\n'),
  ).toEqual([
    { title: 'Muster AG', url: 'https://a.example/1' },
    { title: 'Koch', url: 'https://a.example/2' },
  ])
})
