/**
 * The marketplace's boundaries, which are all quiet failures.
 *
 * Every one of these is invisible in a screenshot: a post claimed by the person
 * who wrote it looks identical to a real match, a contact note leaking to the
 * whole site looks like a normal card, and a category filed under the wrong
 * half of the board sorts into the wrong list forever. None of it throws.
 */

import type { MockedFunction } from 'vitest'
import { marketplacePost } from '@/lib/db'
import { and, eq, inArray } from 'drizzle-orm'
import { getPortalAuth } from '@/lib/portal-auth'
import { getCurrentUser } from '@/lib/auth'
import {
  claimMarketplacePost,
  createMarketplacePost,
  deleteMarketplacePost,
  hideMarketplacePost,
  listMyMarketplacePosts,
  listPortalMarketplacePosts,
  listStaffMarketplacePosts,
  releaseMarketplaceClaim,
  renewMarketplacePost,
  reopenMarketplacePost,
  reportMarketplacePost,
} from '../marketplace'

const brandFeatures = vi.hoisted(() => ({ marketplaceSales: true }))
vi.mock('@/lib/config/brand', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/config/brand')>()
  return {
    ...actual,
    BRAND: {
      ...actual.BRAND,
      features: new Proxy(actual.BRAND.features, {
        get: (target, prop) =>
          prop === 'marketplaceSales' ? brandFeatures.marketplaceSales : Reflect.get(target, prop),
      }),
    },
  }
})

const mockFindFirst = vi.fn()
const mockFindMany = vi.fn()
// Receives the insert payload of db.insert(...).values(payload).
const mockInsert = vi.fn()
// The viewer's own world and building, read by loadMarketplaceViewer.
const mockResidentFindFirst = vi.fn()
const mockUnitFindFirst = vi.fn()
// Receives (set payload, where expression) of a plain awaited update.
const mockUpdate = vi.fn()
// Receives (set payload, where expression) of an update awaited via .returning();
// resolves with the returned rows array.
const mockUpdateReturning = vi.fn()
// Receives the where expression of db.delete(...).where(where).
const mockDelete = vi.fn()

vi.mock('@/lib/db', async () => ({
  ...(await vi.importActual<object>('@/lib/db')),
  db: {
    query: {
      marketplacePost: {
        findFirst: (...a: unknown[]) => mockFindFirst(...a),
        findMany: (...a: unknown[]) => mockFindMany(...a),
      },
      resident: { findFirst: (...a: unknown[]) => mockResidentFindFirst(...a) },
      housingUnit: { findFirst: (...a: unknown[]) => mockUnitFindFirst(...a) },
    },
    insert: vi.fn(() => ({
      values: (v: unknown) => {
        const recorded = Promise.resolve(mockInsert(v))
        return {
          then: (
            resolve: (value: unknown) => unknown,
            reject: (reason: unknown) => unknown,
          ): Promise<unknown> => recorded.then(resolve, reject),
          returning: (): Promise<unknown[]> => recorded.then(() => [{ id: 'new-post' }]),
          onConflictDoNothing: (): Promise<unknown> => recorded,
        }
      },
    })),
    update: vi.fn(() => ({
      set: (v: unknown) => ({
        // The same builder is either awaited directly or via .returning();
        // record only the path the code actually takes.
        where: (w: unknown) => ({
          then: (
            resolve: (value: unknown) => unknown,
            reject: (reason: unknown) => unknown,
          ): Promise<unknown> => Promise.resolve(mockUpdate(v, w)).then(resolve, reject),
          returning: (): Promise<unknown[]> => Promise.resolve(mockUpdateReturning(v, w)),
        }),
      }),
    })),
    delete: vi.fn(() => ({
      where: (w: unknown): Promise<unknown> => Promise.resolve(mockDelete(w)),
    })),
  },
}))

vi.mock('next/cache', async () => ({ revalidatePath: vi.fn() }))
vi.mock('@/lib/portal-auth', async () => ({ getPortalAuth: vi.fn() }))
vi.mock('@/lib/auth', async () => ({ getCurrentUser: vi.fn() }))

const mockAuth = getPortalAuth as MockedFunction<typeof getPortalAuth>
const mockStaff = getCurrentUser as MockedFunction<typeof getCurrentUser>

const ME = 'resident-me'
const OTHER = 'resident-other'
const MY_UNIT = 'unit-mine'

function signedInAsMe() {
  mockAuth.mockResolvedValue({
    resident: { id: ME },
    placement: { housingUnitId: MY_UNIT },
  } as unknown as Awaited<ReturnType<typeof getPortalAuth>>)
}

function form(entries: Record<string, string>): FormData {
  const data = new FormData()
  for (const [key, value] of Object.entries(entries)) data.append(key, value)
  return data
}

function row(overrides: Record<string, unknown> = {}) {
  return {
    id: 'post-1',
    title: 'Wasserkocher',
    description: 'Funktioniert',
    kind: 'GIVE_AWAY',
    category: 'KITCHEN',
    status: 'OPEN',
    createdAt: new Date('2026-08-01T10:00:00Z'),
    contactNote: 'Zimmer 2, abends',
    hiddenByStaff: false,
    hiddenReason: null,
    housingUnit: { id: MY_UNIT, code: 'DEMO-1', buildingCode: 'HAUS-A' },
    postedBy: { code: 'RES-AAA', displayName: 'Yasmin', isSimulated: false },
    claimedBy: null,
    postedById: OTHER,
    claimedById: null,
    reach: 'ORGANISATION',
    expiresAt: new Date(Date.now() + 10 * 24 * 60 * 60 * 1000),
    priceChf: null,
    swapWish: null,
    claimContactNote: null,
    photos: [],
    ...overrides,
  }
}

beforeEach(() => {
  vi.clearAllMocks()
  signedInAsMe()
  brandFeatures.marketplaceSales = true
  mockResidentFindFirst.mockResolvedValue({ isSimulated: false })
  mockUnitFindFirst.mockResolvedValue({ buildingCode: 'HAUS-A' })
})

describe('claiming', () => {
  it('refuses the post you wrote yourself', async () => {
    // Nothing stopped this, and the result was a listing marked "Übernommen
    // von <the person who wrote it>": off the open board, unreachable by
    // anyone who actually wanted it, and indistinguishable from a real match.
    mockFindFirst.mockResolvedValue(row({ postedById: ME }))

    const result = await claimMarketplacePost(form({ id: 'post-1' }))

    expect(result.success).toBe(false)
    expect(mockUpdateReturning).not.toHaveBeenCalled()
  })

  it('claims somebody else’s open post', async () => {
    mockFindFirst.mockResolvedValue(row())
    mockUpdateReturning.mockResolvedValue([{ id: 'post-1' }])

    const result = await claimMarketplacePost(form({ id: 'post-1', claimContactNote: 'Zimmer 7' }))

    expect(result.success).toBe(true)
    // Conditional on still being OPEN, so two people pressing at the same
    // moment produce one winner rather than a silent overwrite.
    expect(mockUpdateReturning).toHaveBeenCalledWith(
      // The claimer's own note travels with the claim, for the poster to read.
      expect.objectContaining({ status: 'CLAIMED', claimedById: ME, claimContactNote: 'Zimmer 7' }),
      and(eq(marketplacePost.id, 'post-1'), eq(marketplacePost.status, 'OPEN')),
    )
  })

  it('loses the race rather than overwriting the winner', async () => {
    mockFindFirst.mockResolvedValue(row())
    mockUpdateReturning.mockResolvedValue([])

    expect((await claimMarketplacePost(form({ id: 'post-1' }))).success).toBe(false)
  })

  it('needs a way to reach one of the two', async () => {
    mockFindFirst.mockResolvedValue(row({ contactNote: null }))

    expect((await claimMarketplacePost(form({ id: 'post-1' }))).code).toBe('CONTACT_NEEDED')
    expect(mockUpdateReturning).not.toHaveBeenCalled()

    mockUpdateReturning.mockResolvedValue([{ id: 'post-1' }])
    const result = await claimMarketplacePost(form({ id: 'post-1', claimContactNote: 'Zimmer 7' }))
    expect(result.success).toBe(true)
  })

  it('refuses a post staff have hidden', async () => {
    mockFindFirst.mockResolvedValue(row({ hiddenByStaff: true }))

    expect((await claimMarketplacePost(form({ id: 'post-1' }))).success).toBe(false)
  })

  it('refuses a post outside the reader’s reach, even by guessing its id', async () => {
    mockFindFirst.mockResolvedValue(
      row({ reach: 'UNIT', housingUnit: { id: 'unit-x', code: 'X', buildingCode: 'HAUS-A' } }),
    )

    expect((await claimMarketplacePost(form({ id: 'post-1' }))).success).toBe(false)
    expect(mockUpdateReturning).not.toHaveBeenCalled()
  })

  it('refuses a post from the other world', async () => {
    mockFindFirst.mockResolvedValue(
      row({ postedBy: { code: 'KL-SIM1', displayName: 'Sim', isSimulated: true } }),
    )

    expect((await claimMarketplacePost(form({ id: 'post-1' }))).success).toBe(false)
    expect(mockUpdateReturning).not.toHaveBeenCalled()
  })
})

describe('backing out', () => {
  it('lets the claimer release, putting the post back on the board', async () => {
    // The only way out used to be CLOSE, which takes the item off the board
    // entirely — one person's second thoughts destroyed the offer for everyone.
    mockFindFirst.mockResolvedValue({
      id: 'post-1',
      status: 'CLAIMED',
      postedById: OTHER,
      claimedById: ME,
    })

    const result = await releaseMarketplaceClaim(form({ id: 'post-1' }))

    expect(result.success).toBe(true)
    expect(mockUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        status: 'OPEN',
        claimedById: null,
        claimedAt: null,
        claimContactNote: null,
        expiresAt: expect.any(Date),
      }),
      eq(marketplacePost.id, 'post-1'),
    )
  })

  it('lets the poster release a claimer who never turned up', async () => {
    mockFindFirst.mockResolvedValue({
      id: 'post-1',
      status: 'CLAIMED',
      postedById: ME,
      claimedById: OTHER,
    })

    expect((await releaseMarketplaceClaim(form({ id: 'post-1' }))).success).toBe(true)
  })

  it('refuses a release from a bystander', async () => {
    mockFindFirst.mockResolvedValue({
      id: 'post-1',
      status: 'CLAIMED',
      postedById: OTHER,
      claimedById: 'someone-else',
    })

    expect((await releaseMarketplaceClaim(form({ id: 'post-1' }))).success).toBe(false)
    expect(mockUpdate).not.toHaveBeenCalled()
  })
})

describe('withdrawing', () => {
  it('deletes your own untouched post', async () => {
    mockFindFirst.mockResolvedValue({
      id: 'post-1',
      status: 'OPEN',
      postedById: ME,
      claimedById: null,
    })

    expect((await deleteMarketplacePost(form({ id: 'post-1' }))).success).toBe(true)
    expect(mockDelete).toHaveBeenCalled()
  })

  it('refuses to delete a post somebody has already answered', async () => {
    // Deleting it would erase the other person's side of an arrangement
    // without telling them. A claimed post can only be closed.
    mockFindFirst.mockResolvedValue({
      id: 'post-1',
      status: 'CLAIMED',
      postedById: ME,
      claimedById: OTHER,
    })

    expect((await deleteMarketplacePost(form({ id: 'post-1' }))).success).toBe(false)
    expect(mockDelete).not.toHaveBeenCalled()
  })

  it('refuses to delete somebody else’s post', async () => {
    mockFindFirst.mockResolvedValue({
      id: 'post-1',
      status: 'OPEN',
      postedById: OTHER,
      claimedById: null,
    })

    expect((await deleteMarketplacePost(form({ id: 'post-1' }))).success).toBe(false)
  })

  it('reopens only for the poster', async () => {
    mockFindFirst.mockResolvedValue({
      id: 'post-1',
      status: 'CLOSED',
      postedById: OTHER,
      claimedById: null,
    })

    expect((await reopenMarketplacePost(form({ id: 'post-1' }))).success).toBe(false)
  })
})

describe('posting', () => {
  it('keeps a category that fits the kind', async () => {
    await createMarketplacePost(
      form({ title: 'Sofa', description: 'Rot', kind: 'GIVE_AWAY', category: 'FURNITURE' }),
    )

    expect(mockInsert).toHaveBeenCalledWith(
      expect.objectContaining({ kind: 'GIVE_AWAY', category: 'FURNITURE' }),
    )
  })

  it('falls back rather than filing furniture under an offer to translate', async () => {
    // Not a cosmetic mismatch: the row would sort into the goods half of the
    // board forever, and nothing downstream would ever notice. Falling back
    // beats rejecting — the person wrote a real post, and losing it to a
    // dropdown would be the worse outcome.
    await createMarketplacePost(
      form({
        title: 'Briefe',
        description: 'Ich helfe',
        kind: 'OFFER_HELP',
        category: 'FURNITURE',
      }),
    )

    expect(mockInsert).toHaveBeenCalledWith(
      expect.objectContaining({ kind: 'OFFER_HELP', category: 'OTHER' }),
    )
  })

  it('refuses a kind that is not a kind', async () => {
    const result = await createMarketplacePost(
      form({ title: 'x', description: 'y', kind: 'SELL_FOR_CASH', category: 'OTHER' }),
    )

    expect(result.success).toBe(false)
    expect(mockInsert).not.toHaveBeenCalled()
  })
})

describe('reading the board', () => {
  it('hands the contact note only to the two people the handover is between', async () => {
    // The payload is the leak, not the markup: a note dropped in the JSX still
    // ships to every browser that renders the page.
    mockFindMany.mockResolvedValue([
      row({ id: 'theirs', postedById: OTHER, claimedById: null }),
      row({ id: 'mine', postedById: ME, claimedById: null }),
      row({ id: 'claimed-by-me', postedById: OTHER, claimedById: ME }),
    ])

    const result = await listPortalMarketplacePosts()
    const byId = Object.fromEntries((result?.own ?? []).map((post) => [post.id, post]))

    expect(byId['theirs'].contactNote).toBeNull()
    // That there is one may be known; what it says may not.
    expect(byId['theirs'].hasContact).toBe(true)
    expect(byId['mine'].contactNote).toBe('Zimmer 2, abends')
    expect(byId['claimed-by-me'].contactNote).toBe('Zimmer 2, abends')
  })

  it('shows other units only what is still open', async () => {
    mockFindMany.mockResolvedValue([
      row({ id: 'other-open', housingUnit: { id: 'unit-x', code: 'X' }, status: 'OPEN' }),
      row({ id: 'other-closed', housingUnit: { id: 'unit-x', code: 'X' }, status: 'CLOSED' }),
      row({ id: 'own-closed', status: 'CLOSED' }),
    ])

    const result = await listPortalMarketplacePosts()

    expect(result?.open.map((post) => post.id)).toEqual(['other-open'])
    // Your own household's finished business stays visible — it is your record.
    expect(result?.own.map((post) => post.id)).toEqual(['own-closed'])
  })

  it('filters to one half of the board when asked', async () => {
    mockFindMany.mockResolvedValue([
      row({ id: 'thing', kind: 'GIVE_AWAY' }),
      row({ id: 'help', kind: 'OFFER_HELP' }),
    ])

    const result = await listPortalMarketplacePosts('SERVICE')

    expect(result?.own.map((post) => post.id)).toEqual(['help'])
  })
})

/**
 * The dashboard card exists because the board never told anyone anything.
 *
 * Posting, claiming and releasing all work; not one of them notifies. So a
 * resident could offer a wardrobe, someone could claim it, and the first
 * person would learn about it only by happening to reopen the marketplace —
 * with `contactNote`, the entire mechanism for arranging the handover, sitting
 * on a page nobody was sent to.
 */
describe('your own posts, for the dashboard', () => {
  it('asks only for your own posts that are still live', async () => {
    mockFindMany.mockResolvedValue([])

    await listMyMarketplacePosts()

    const [args] = mockFindMany.mock.calls[0]
    expect(args.where).toEqual(
      and(
        eq(marketplacePost.postedById, ME),
        eq(marketplacePost.hiddenByStaff, false),
        inArray(marketplacePost.status, ['OPEN', 'CLAIMED']),
      ),
    )
  })

  it('carries the contact note, which is the point of the card', async () => {
    mockFindMany.mockResolvedValue([
      row({
        postedById: ME,
        status: 'CLAIMED',
        claimedBy: { code: 'RES-BBB', displayName: 'Hana' },
        claimedById: OTHER,
      }),
    ])

    const [post] = await listMyMarketplacePosts()

    expect(post.status).toBe('CLAIMED')
    expect(post.claimedByName).toBe('Hana')
    // You are the poster, so the handover details are yours to see.
    expect(post.contactNote).toBe('Zimmer 2, abends')
  })

  it('returns nothing rather than throwing when nobody is signed in', async () => {
    mockAuth.mockResolvedValue(null as unknown as Awaited<ReturnType<typeof getPortalAuth>>)

    await expect(listMyMarketplacePosts()).resolves.toEqual([])
    expect(mockFindMany).not.toHaveBeenCalled()
  })
})

/**
 * The money rule (owner decision 2026-12-08): own goods may be sold, services
 * never carry a price. Refused — not dropped — so the person learns why.
 */
describe('selling and the money rule', () => {
  it('keeps a whole-franc price on a sale, with a fresh 30-day lifetime', async () => {
    const result = await createMarketplacePost(
      form({ title: 'Velo', description: 'Gut', kind: 'SELL', category: 'BIKES', priceChf: '60' }),
    )

    expect(result).toMatchObject({ success: true, id: 'new-post' })
    const [payload] = mockInsert.mock.calls[0]
    expect(payload).toMatchObject({ kind: 'SELL', priceChf: 60, reach: 'ORGANISATION' })
    const days = (payload.expiresAt.getTime() - Date.now()) / (24 * 60 * 60 * 1000)
    expect(Math.round(days)).toBe(30)
  })

  it('refuses a price on a service', async () => {
    const result = await createMarketplacePost(
      form({ title: 'Putzen', description: 'x', kind: 'OFFER_HELP', priceChf: '20' }),
    )

    expect(result).toMatchObject({ success: false, code: 'PRICE_NOT_ALLOWED' })
    expect(mockInsert).not.toHaveBeenCalled()
  })

  it('refuses a price above the cap', async () => {
    const result = await createMarketplacePost(
      form({ title: 'Sofa', description: 'x', kind: 'SELL', priceChf: '900' }),
    )

    expect(result).toMatchObject({ success: false, code: 'PRICE_INVALID' })
    expect(mockInsert).not.toHaveBeenCalled()
  })

  it('refuses any sale while the operator has switched sales off', async () => {
    brandFeatures.marketplaceSales = false

    const result = await createMarketplacePost(
      form({ title: 'Sofa', description: 'x', kind: 'SELL' }),
    )

    expect(result).toMatchObject({ success: false, code: 'SALES_OFF' })
    expect(mockInsert).not.toHaveBeenCalled()
  })

  it('keeps a swap wish only on a swap, and the chosen reach', async () => {
    await createMarketplacePost(
      form({
        title: 'Pfanne',
        description: 'x',
        kind: 'SWAP',
        swapWish: 'Topf',
        reach: 'BUILDING',
      }),
    )
    await createMarketplacePost(
      form({
        title: 'Pfanne',
        description: 'x',
        kind: 'GIVE_AWAY',
        swapWish: 'Topf',
        reach: 'MARS',
      }),
    )

    expect(mockInsert.mock.calls[0][0]).toMatchObject({ swapWish: 'Topf', reach: 'BUILDING' })
    expect(mockInsert.mock.calls[1][0]).toMatchObject({ swapWish: null, reach: 'ORGANISATION' })
  })
})

describe('reach and worlds on the board', () => {
  it('never shows a real resident a simulated post, nor a persona a real one', async () => {
    const simulated = { code: 'KL-SIM1', displayName: 'Sim', isSimulated: true }
    const elsewhere = { id: 'unit-x', code: 'X', buildingCode: 'HAUS-X' }
    mockFindMany.mockResolvedValue([
      row({ id: 'real', housingUnit: elsewhere }),
      row({ id: 'sim', housingUnit: elsewhere, postedBy: simulated }),
    ])

    const real = await listPortalMarketplacePosts()
    expect(real?.open.map((post) => post.id)).toEqual(['real'])

    mockResidentFindFirst.mockResolvedValue({ isSimulated: true })
    const persona = await listPortalMarketplacePosts()
    expect(persona?.open.map((post) => post.id)).toEqual(['sim'])
  })

  it('shows a building post to the same building only, and hides expired ones', async () => {
    mockFindMany.mockResolvedValue([
      row({
        id: 'same-building',
        reach: 'BUILDING',
        housingUnit: { id: 'u2', code: 'U2', buildingCode: 'HAUS-A' },
      }),
      row({
        id: 'other-building',
        reach: 'BUILDING',
        housingUnit: { id: 'u3', code: 'U3', buildingCode: 'HAUS-B' },
      }),
      row({
        id: 'expired',
        housingUnit: { id: 'u4', code: 'U4', buildingCode: null },
        expiresAt: new Date(Date.now() - 1000),
      }),
    ])

    const result = await listPortalMarketplacePosts()

    expect(result?.open.map((post) => post.id)).toEqual(['same-building'])
  })

  it('gives the poster the claimer’s note, and nobody else', async () => {
    mockFindMany.mockResolvedValue([
      row({
        id: 'mine',
        postedById: ME,
        status: 'CLAIMED',
        claimedById: OTHER,
        claimContactNote: 'Zi 9',
      }),
      row({ id: 'theirs', status: 'OPEN', claimContactNote: 'Zi 9' }),
    ])

    const result = await listPortalMarketplacePosts()
    const byId = Object.fromEntries((result?.own ?? []).map((post) => [post.id, post]))

    expect(byId['mine'].claimContactNote).toBe('Zi 9')
    expect(byId['theirs'].claimContactNote).toBeNull()
  })
})

describe('staff moderation', () => {
  it('lists only the staff member’s own world, reported posts first', async () => {
    mockStaff.mockResolvedValue({ id: 'staff-1', role: 'ADMIN', isSimulated: false } as never)
    mockFindMany.mockResolvedValue([
      row({ id: 'quiet' }),
      row({
        id: 'reported',
        reports: [{ reason: 'PAID_WORK', note: null, createdAt: new Date(), resolvedAt: null }],
      }),
      row({ id: 'sim', postedBy: { code: 'KL-SIM1', displayName: 'Sim', isSimulated: true } }),
    ])

    const posts = await listStaffMarketplacePosts()

    expect(posts.map((post) => post.id)).toEqual(['reported', 'quiet'])
    expect(posts[0].openReportCount).toBe(1)
  })

  it('hiding a post answers its open reports', async () => {
    mockStaff.mockResolvedValue({ id: 'staff-1', role: 'ADMIN', isSimulated: false } as never)
    mockUpdateReturning.mockResolvedValue([{ id: 'post-1' }])

    await hideMarketplacePost(form({ id: 'post-1', reason: 'Bezahlte Arbeit' }))

    expect(mockUpdateReturning).toHaveBeenCalledWith(
      { hiddenByStaff: true, hiddenReason: 'Bezahlte Arbeit' },
      eq(marketplacePost.id, 'post-1'),
    )
    expect(mockUpdate).toHaveBeenCalledWith(
      expect.objectContaining({ resolvedAt: expect.any(Date), resolvedById: 'staff-1' }),
      expect.anything(),
    )
  })
})

describe('reporting and renewing', () => {
  it('files a report on a post the reader can see', async () => {
    mockFindFirst.mockResolvedValue(row())

    const result = await reportMarketplacePost(form({ id: 'post-1', reason: 'PAID_WORK' }))

    expect(result.success).toBe(true)
    expect(mockInsert).toHaveBeenCalledWith(
      expect.objectContaining({ postId: 'post-1', reporterId: ME, reason: 'PAID_WORK' }),
    )
  })

  it('refuses a report on one’s own post, or with no real reason', async () => {
    mockFindFirst.mockResolvedValue(row({ postedById: ME }))
    expect((await reportMarketplacePost(form({ id: 'post-1', reason: 'SPAM' }))).success).toBe(
      false,
    )
    expect((await reportMarketplacePost(form({ id: 'post-1', reason: 'BORED' }))).success).toBe(
      false,
    )
    expect(mockInsert).not.toHaveBeenCalled()
  })

  it('renews only the poster’s own open post', async () => {
    mockFindFirst.mockResolvedValue({ id: 'post-1', status: 'OPEN', postedById: OTHER })
    expect((await renewMarketplacePost(form({ id: 'post-1' }))).success).toBe(false)

    mockFindFirst.mockResolvedValue({ id: 'post-1', status: 'OPEN', postedById: ME })
    expect((await renewMarketplacePost(form({ id: 'post-1' }))).success).toBe(true)
    expect(mockUpdate).toHaveBeenCalledWith(
      { expiresAt: expect.any(Date) },
      eq(marketplacePost.id, 'post-1'),
    )
  })
})
