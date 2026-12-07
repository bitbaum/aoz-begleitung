import {
  DRAFT_PLACEHOLDERS,
  FOUND_PHOTO_MAX_BYTES,
  FOUND_TEXT_MAX,
  draftListingColumns,
  extractionInstruction,
  foundInputProblem,
  reviewDeskFor,
} from '../found'

describe('a client’s find — what is accepted', () => {
  const none = { url: '', text: '', photo: null }

  it('needs at least one of link, text or photo', () => {
    expect(foundInputProblem(none)).toBe('EMPTY')
    expect(foundInputProblem({ ...none, text: 'Küchenhilfe gesucht' })).toBeNull()
    expect(foundInputProblem({ ...none, url: 'https://jobs.example/1' })).toBeNull()
    expect(foundInputProblem({ ...none, photo: { size: 1000, type: 'image/jpeg' } })).toBeNull()
  })

  it('takes only web links', () => {
    expect(foundInputProblem({ ...none, url: 'javascript:alert(1)' })).toBe('BAD_URL')
    expect(foundInputProblem({ ...none, url: 'not a link' })).toBe('BAD_URL')
  })

  it('bounds the text and the photo', () => {
    expect(foundInputProblem({ ...none, text: 'x'.repeat(FOUND_TEXT_MAX + 1) })).toBe('TOO_LONG')
    expect(
      foundInputProblem({ ...none, photo: { size: FOUND_PHOTO_MAX_BYTES + 1, type: 'image/png' } }),
    ).toBe('PHOTO_TOO_LARGE')
    expect(foundInputProblem({ ...none, photo: { size: 10, type: 'image/svg+xml' } })).toBe(
      'PHOTO_TYPE',
    )
  })
})

describe('the draft a find (or a partner) produces', () => {
  it('is always a DRAFT and never states the permit route', () => {
    const columns = draftListingColumns({
      title: 'Küchenhilfe',
      status: 'PUBLISHED',
      permitRequirement: 'EMPLOYER_NOTIFIES',
    })
    expect(columns.status).toBe('DRAFT')
    expect(columns.permitRequirement).toBe('NONE')
  })

  it('keeps every valid field and drops an invalid one rather than losing the find', () => {
    const columns = draftListingColumns({
      title: 'Küchenhilfe',
      organisation: 'Restaurant Sonne',
      description: 'Abwaschen und Rüsten.',
      kind: 'EMPLOYMENT',
      hoursPerWeek: 'ca. 20',
      seats: 2,
      germanLevel: 'A2',
      contactEmail: 'not-an-email',
      taskMix_KITCHEN: 'MAIN',
      taskMix_PERSONAL_CARE: 'NOT_INCLUDED',
    })
    expect(columns).toMatchObject({
      title: 'Küchenhilfe',
      organisation: 'Restaurant Sonne',
      kind: 'EMPLOYMENT',
      seats: 2,
      germanLevel: 'A2',
      taskMix: { KITCHEN: 'MAIN', PERSONAL_CARE: 'NOT_INCLUDED' },
    })
    expect(columns).not.toHaveProperty('hoursPerWeek')
    expect(columns).not.toHaveProperty('contactEmail')
    expect(columns).not.toHaveProperty('taskMix_KITCHEN')
  })

  it('fills what nobody stated with staff-side placeholders and the client’s own words', () => {
    const columns = draftListingColumns(
      {},
      { sourceText: 'Aushang: Hilfe im Garten', sourceUrl: null },
    )
    expect(columns.title).toBe(DRAFT_PLACEHOLDERS.title)
    expect(columns.organisation).toBe(DRAFT_PLACEHOLDERS.organisation)
    expect(columns.description).toBe('Aushang: Hilfe im Garten')
    // Unknown kind lands on the job desk, which checks the permit route.
    expect(columns.kind).toBe('EMPLOYMENT')
  })

  it('keeps the reported link as the website when the draft has none', () => {
    expect(draftListingColumns({}, { sourceUrl: 'https://jobs.example/1' }).website).toBe(
      'https://jobs.example/1',
    )
    expect(draftListingColumns({}, { sourceUrl: 'ftp://x' }).website).toBeNull()
  })

  it('tells the assistant the text and the link, nothing about the person', () => {
    const instruction = extractionInstruction({ url: 'https://a.example', text: 'Gärtner gesucht' })
    expect(instruction).toContain('Gärtner gesucht')
    expect(instruction).toContain('https://a.example')
  })
})

describe('which desk reviews it', () => {
  it('job coach for work and occupation programmes, volunteering for the rest', () => {
    expect(reviewDeskFor('EMPLOYMENT')).toBe('job')
    expect(reviewDeskFor('APPRENTICESHIP')).toBe('job')
    expect(reviewDeskFor('OCCUPATION_PROGRAMME')).toBe('job')
    expect(reviewDeskFor('VOLUNTEERING')).toBe('volunteering')
    expect(reviewDeskFor('COMMUNITY_SERVICE')).toBe('volunteering')
  })
})
