import { describe, expect, it } from 'vitest'
import {
  tandemAttention,
  type AttentionTandem,
  type AttentionVolunteer,
} from '@/lib/tandem/attention'

const now = new Date('2026-06-30T10:00:00.000Z')
const daysAgo = (days: number) => new Date(now.getTime() - days * 86_400_000)
const day = (days: number) => daysAgo(days).toISOString().slice(0, 10)

const volunteer = (over: Partial<AttentionVolunteer> = {}): AttentionVolunteer => ({
  id: 'v',
  name: 'Anna Beispiel',
  status: 'ACTIVE',
  createdAt: daysAgo(40),
  introTalkOn: null,
  vettedAt: null,
  accountSince: daysAgo(30),
  signedIn: true,
  ...over,
})
const pair = (over: Partial<AttentionTandem> = {}): AttentionTandem => ({
  id: 't',
  name: 'Selam und Anna',
  status: 'ACTIVE',
  createdAt: daysAgo(60),
  startsOn: day(50),
  lastMetOn: day(5),
  hasUpcoming: false,
  talkSince: null,
  ...over,
})
const kinds = (input: Partial<Parameters<typeof tandemAttention>[0]>) =>
  tandemAttention({ volunteers: [], requests: [], tandems: [], ...input }, now).map((i) => i.kind)

describe('what the tandem coordination has to do', () => {
  it('stays silent about a pair that meets', () => {
    expect(kinds({ volunteers: [volunteer()], tandems: [pair()] })).toEqual([])
  })
  it('leads a new volunteer from the first talk to the open door', () => {
    const applied = { status: 'APPLIED', accountSince: null } as const
    expect(kinds({ volunteers: [volunteer(applied)] })).toEqual(['INVITE_TO_TALK'])
    expect(kinds({ volunteers: [volunteer({ ...applied, introTalkOn: day(-3) })] })).toEqual([])
    expect(kinds({ volunteers: [volunteer({ ...applied, introTalkOn: day(1) })] })).toEqual([
      'CHECK_VOLUNTEER',
    ])
    expect(kinds({ volunteers: [volunteer({ status: 'VETTED' })] })).toEqual(['ACTIVATE_VOLUNTEER'])
    expect(kinds({ volunteers: [volunteer({ signedIn: false })] })).toEqual(['NOT_SIGNED_IN'])
  })
  it('notices a pair that never met, one gone quiet, and an old proposal', () => {
    expect(kinds({ tandems: [pair({ lastMetOn: null })] })).toEqual(['NO_FIRST_MEETING'])
    expect(kinds({ tandems: [pair({ lastMetOn: day(29) })] })).toEqual(['QUIET'])
    expect(kinds({ tandems: [pair({ lastMetOn: day(29), hasUpcoming: true })] })).toEqual([])
    expect(kinds({ tandems: [pair({ status: 'PROPOSED' })] })).toEqual(['PROPOSAL_STALE'])
  })
  it('puts whoever asked for a talk first, then the client without a partner', () => {
    expect(
      kinds({
        volunteers: [volunteer({ status: 'VETTED' })],
        requests: [
          { id: 'r', name: 'Selam', createdAt: daysAgo(1), proposed: false },
          { id: 'r2', name: 'Amal', createdAt: daysAgo(1), proposed: true },
        ],
        tandems: [pair({ talkSince: daysAgo(1), lastMetOn: null })],
      }),
    ).toEqual(['TALK', 'FIND_PARTNER', 'ACTIVATE_VOLUNTEER'])
  })
})
