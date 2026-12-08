/**
 * The marketplace money rule (owner decision 2026-12-08): own goods may be
 * sold for a small whole-franc price; services NEVER carry a price. Plus the
 * lifetime rule that keeps the board believable.
 */
import {
  MARKETPLACE_KINDS,
  MARKETPLACE_KIND_VALUES,
  MARKETPLACE_PRICE_MAX_CHF,
  MARKETPLACE_CATEGORIES,
  MARKETPLACE_CATEGORY_LABEL_KEYS,
  availableKinds,
  checkPrice,
  expiryFrom,
  isExpired,
  isFreePost,
  natureOfKind,
  needsRenewal,
} from '../marketplace'

describe('services never carry a price', () => {
  it('only goods kinds may be priced, and SELL is one of them', () => {
    for (const kind of MARKETPLACE_KIND_VALUES) {
      if (MARKETPLACE_KINDS[kind].priced) expect(natureOfKind(kind)).toBe('GOODS')
    }
    expect(MARKETPLACE_KINDS.SELL.priced).toBe(true)
  })

  it.each(['OFFER_HELP', 'NEED_HELP', 'GIVE_AWAY', 'SWAP'] as const)(
    'refuses any price on %s',
    (kind) => {
      expect(checkPrice(kind, '20', true)).toEqual({ ok: false, reason: 'NOT_FOR_SALE' })
      expect(checkPrice(kind, '0', true)).toEqual({ ok: false, reason: 'NOT_FOR_SALE' })
    },
  )

  it('accepts no price on a service', () => {
    expect(checkPrice('OFFER_HELP', '', true)).toEqual({ ok: true, priceChf: null })
  })
})

describe('selling own goods', () => {
  it('keeps a whole-franc price within the cap', () => {
    expect(checkPrice('SELL', '60', true)).toEqual({ ok: true, priceChf: 60 })
    expect(checkPrice('SELL', '0', true)).toEqual({ ok: true, priceChf: 0 })
    expect(checkPrice('SELL', String(MARKETPLACE_PRICE_MAX_CHF), true)).toEqual({
      ok: true,
      priceChf: MARKETPLACE_PRICE_MAX_CHF,
    })
  })

  it('treats a missing price as "on request"', () => {
    expect(checkPrice('SELL', '  ', true)).toEqual({ ok: true, priceChf: null })
  })

  it.each(['501', '-5', '12.50', 'zwanzig', '1e3'])('refuses %s', (raw) => {
    expect(checkPrice('SELL', raw, true)).toEqual({ ok: false, reason: 'INVALID' })
  })

  it('refuses a sale while the operator has sales off, and hides the kind', () => {
    expect(checkPrice('SELL', '', false)).toEqual({ ok: false, reason: 'NOT_FOR_SALE' })
    expect(availableKinds(false)).not.toContain('SELL')
    expect(availableKinds(true)).toContain('SELL')
    expect(availableKinds(false)).toContain('SWAP')
  })
})

describe('free only', () => {
  it('counts giveaways and help as free, sales and swaps not', () => {
    expect(isFreePost({ kind: 'GIVE_AWAY', priceChf: null })).toBe(true)
    expect(isFreePost({ kind: 'NEED_HELP', priceChf: null })).toBe(true)
    expect(isFreePost({ kind: 'SWAP', priceChf: null })).toBe(false)
    expect(isFreePost({ kind: 'SELL', priceChf: 20 })).toBe(false)
    expect(isFreePost({ kind: 'SELL', priceChf: null })).toBe(false)
    expect(isFreePost({ kind: 'SELL', priceChf: 0 })).toBe(true)
  })
})

describe('lifetime', () => {
  const now = new Date('2026-12-08T10:00:00Z')

  it('expires an OPEN post after 30 days, never a claimed or closed one', () => {
    const expiresAt = expiryFrom(new Date('2026-11-01T10:00:00Z'))
    expect(isExpired({ status: 'OPEN', expiresAt }, now)).toBe(true)
    expect(isExpired({ status: 'CLAIMED', expiresAt }, now)).toBe(false)
    expect(isExpired({ status: 'CLOSED', expiresAt }, now)).toBe(false)
    expect(isExpired({ status: 'OPEN', expiresAt: expiryFrom(now) }, now)).toBe(false)
  })

  it('asks "still available?" in the last days only', () => {
    expect(needsRenewal({ status: 'OPEN', expiresAt: expiryFrom(now) }, now)).toBe(false)
    const soon = new Date(now.getTime() + 2 * 24 * 60 * 60 * 1000)
    expect(needsRenewal({ status: 'OPEN', expiresAt: soon }, now)).toBe(true)
  })
})

describe('categories', () => {
  it('have a label for every value in both halves', () => {
    for (const values of Object.values(MARKETPLACE_CATEGORIES)) {
      for (const value of values) expect(MARKETPLACE_CATEGORY_LABEL_KEYS[value]).toBeTruthy()
    }
  })
})
