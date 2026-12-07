import { isOpenForNewPeople } from '../pipeline'

describe('a listing stays on the open board until it is taken', () => {
  it('leaves once every stated seat is held', () => {
    expect(isOpenForNewPeople({ seats: 2, takenAt: null }, ['ACCEPTED', 'INTERESTED'])).toBe(true)
    expect(isOpenForNewPeople({ seats: 2, takenAt: null }, ['ACCEPTED', 'STARTED'])).toBe(false)
  })

  it('leaves once staff mark it taken, whatever the seats say', () => {
    expect(isOpenForNewPeople({ seats: null, takenAt: new Date() }, [])).toBe(false)
    expect(isOpenForNewPeople({ seats: 5, takenAt: new Date() }, [])).toBe(false)
  })

  it('an unstated capacity is never full', () => {
    expect(isOpenForNewPeople({ seats: null, takenAt: null }, ['STARTED', 'STARTED'])).toBe(true)
  })

  it('people who ended or were declined do not hold a seat', () => {
    expect(isOpenForNewPeople({ seats: 1, takenAt: null }, ['ENDED', 'DECLINED'])).toBe(true)
  })
})
