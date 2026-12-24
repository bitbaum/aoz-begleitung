/**
 * S6 — the simulated world's marketplace: invented posts of every kind, some
 * with photos, some claimed or handed over, a few sales with prices, a couple
 * past their expiry. Written ONLY for simulated residents in simulated flats
 * (the ids in the SimulationContext), with deterministic ids and
 * `onConflictDoNothing`, so a re-run changes nothing.
 *
 * `buildMarketplaceRows` is pure (rng + now + units in, rows out) and tested;
 * `simulateMarketplace` only writes what it returns.
 */
import { readFileSync } from 'fs'
import { join } from 'path'
import { eq, inArray, like, notInArray, and } from 'drizzle-orm'
import {
  marketplacePhoto,
  marketplacePost,
  marketplaceReport,
  resident,
  type MarketplacePostKind,
  type MarketplaceReach,
  type NewMarketplacePost,
} from '@/lib/db'
import {
  MARKETPLACE_LIFETIME_DAYS,
  MARKETPLACE_KINDS,
  categoryFitsKind,
} from '@/lib/config/marketplace'
import {
  daysFrom,
  simId,
  type Rng,
  type SimulatedUnitRef,
  type SimulationContext,
  type SimulationDb,
} from './context'

export function drawing(name: string): Buffer {
  return readFileSync(join(process.cwd(), 'scripts/db/simulation/photos', `${name}.png`))
}

interface PostTemplate {
  kind: MarketplacePostKind
  category: string
  title: string
  description: string
  priceChf?: number
  swapWish?: string
  /** Goods worth a picture get one: a drawing in `photos/`, plainly not a real photo. */
  photo?: string
}

/** Invented, but the kind of thing a shared house actually passes around. */
export const MARKETPLACE_TEMPLATES: readonly PostTemplate[] = [
  {
    kind: 'GIVE_AWAY',
    category: 'KITCHEN',
    title: 'Wasserkocher',
    description: 'Funktioniert, wir haben jetzt zwei.',
    photo: 'kettle',
  },
  {
    kind: 'GIVE_AWAY',
    category: 'CLOTHING',
    title: 'Winterjacke Grösse M',
    description: 'Warm, fast neu. Passt mir nicht mehr.',
    photo: 'jacket',
  },
  {
    kind: 'GIVE_AWAY',
    category: 'KIDS',
    title: 'Babykleider 0–6 Monate',
    description: 'Eine ganze Tasche, gewaschen.',
  },
  {
    kind: 'GIVE_AWAY',
    category: 'BOOKS',
    title: 'Deutschbuch A1 mit CD',
    description: 'Kurs fertig, gerne weitergeben.',
    photo: 'book',
  },
  {
    kind: 'LEND',
    category: 'OTHER',
    title: 'Bohrmaschine',
    description: 'Leihe ich gerne für ein Wochenende aus.',
  },
  {
    kind: 'LEND',
    category: 'KIDS',
    title: 'Kinderwagen',
    description: 'Für Ausflüge, bitte sauber zurückbringen.',
    photo: 'stroller',
  },
  {
    kind: 'LEND',
    category: 'SPORTS',
    title: 'Fussball und Leibchen',
    description: 'Für das Spiel am Sonntag.',
  },
  {
    kind: 'WANTED',
    category: 'FURNITURE',
    title: 'Suche kleinen Tisch',
    description: 'Für mein Zimmer, zum Lernen.',
  },
  {
    kind: 'WANTED',
    category: 'BIKES',
    title: 'Velo gesucht',
    description: 'Für den Weg zum Deutschkurs. Gerne auch alt.',
  },
  {
    kind: 'WANTED',
    category: 'ELECTRONICS',
    title: 'Handy-Ladekabel USB-C',
    description: 'Meines ist kaputt.',
  },
  {
    kind: 'SELL',
    category: 'BIKES',
    title: 'Velo für Damen',
    description: '3 Gänge, neue Bremsen. Abholung im Hof.',
    priceChf: 60,
    photo: 'bike',
  },
  {
    kind: 'SELL',
    category: 'ELECTRONICS',
    title: 'Laptop, älter',
    description: 'Läuft gut für Bewerbungen und Kurse. Ladegerät dabei.',
    priceChf: 120,
    photo: 'laptop',
  },
  {
    kind: 'SELL',
    category: 'FURNITURE',
    title: 'Regal aus Holz',
    description: '80 × 180 cm, muss abgeholt werden.',
    priceChf: 25,
    photo: 'shelf',
  },
  {
    kind: 'SELL',
    category: 'SPORTS',
    title: 'Laufschuhe Grösse 42',
    description: 'Zweimal getragen.',
  },
  {
    kind: 'SWAP',
    category: 'KIDS',
    title: 'Kinderbücher',
    description: 'Zehn Bilderbücher auf Arabisch und Deutsch.',
    swapWish: 'Kinderbücher auf Tigrinya',
    photo: 'picture-books',
  },
  {
    kind: 'SWAP',
    category: 'KITCHEN',
    title: 'Grosse Pfanne',
    description: 'Zu gross für uns.',
    swapWish: 'Ein kleiner Topf',
  },
  {
    kind: 'OFFER_HELP',
    category: 'TRANSLATION',
    title: 'Ich übersetze Arabisch – Deutsch',
    description: 'Briefe und Termine, abends.',
  },
  {
    kind: 'OFFER_HELP',
    category: 'IT_HELP',
    title: 'Hilfe mit Handy und E-Mail',
    description: 'Ich zeige Ihnen, wie es geht.',
  },
  {
    kind: 'OFFER_HELP',
    category: 'COOKING',
    title: 'Kochen für das Hausfest',
    description: 'Ich koche gerne für alle.',
  },
  {
    kind: 'OFFER_HELP',
    category: 'REPAIR',
    title: 'Velos flicken',
    description: 'Platten und Bremsen, am Samstag im Hof.',
  },
  {
    kind: 'NEED_HELP',
    category: 'PAPERWORK',
    title: 'Brief vom Amt verstehen',
    description: 'Wer kann mir einen Brief erklären?',
  },
  {
    kind: 'NEED_HELP',
    category: 'MOVING',
    title: 'Hilfe beim Umzug',
    description: 'Ein Schrank in den 3. Stock, Samstagmorgen.',
  },
  {
    kind: 'NEED_HELP',
    category: 'CHILDCARE',
    title: 'Kinderbetreuung Dienstag',
    description: 'Zwei Stunden während meinem Kurs.',
  },
  {
    kind: 'NEED_HELP',
    category: 'TRANSLATION',
    title: 'Übersetzung Ukrainisch beim Arzt',
    description: 'Termin nächste Woche.',
  },
]

const POST_COUNT = 36
const REACH_WEIGHTS: readonly (readonly [MarketplaceReach, number])[] = [
  ['ORGANISATION', 6],
  ['BUILDING', 2],
  ['UNIT', 1],
]

export interface MarketplaceRows {
  posts: (NewMarketplacePost & { id: string })[]
  photos: { id: string; postId: string; position: number; data: Buffer; mimeType: string }[]
}

/** The rows of the simulated board. Pure: same rng + now + units → same rows. */
export function buildMarketplaceRows(
  rng: Rng,
  now: Date,
  units: readonly SimulatedUnitRef[],
): MarketplaceRows {
  const placed = units.filter((unit) => unit.residentIds.length > 0)
  if (placed.length < 2) return { posts: [], photos: [] }

  const posts: MarketplaceRows['posts'] = []
  const photos: MarketplaceRows['photos'] = []

  for (let n = 0; n < POST_COUNT; n++) {
    const template = MARKETPLACE_TEMPLATES[n % MARKETPLACE_TEMPLATES.length]
    const unit = rng.pick(placed)
    const postedById = rng.pick(unit.residentIds)
    // A couple of posts sit past their lifetime, so the "still available?"
    // prompt and the expiry rule have something to show.
    const expiredOne = n % 17 === 5
    const ageDays = expiredOne ? MARKETPLACE_LIFETIME_DAYS + rng.int(2, 8) : rng.int(0, 25)
    const createdAt = daysFrom(now, -ageDays)
    const status = expiredOne
      ? 'OPEN'
      : rng.weighted([
          ['OPEN', 6],
          ['CLAIMED', 2],
          ['CLOSED', 2],
        ] as const)
    const claimer =
      status === 'OPEN'
        ? null
        : rng.pick(rng.pick(placed.filter((other) => other.id !== unit.id)).residentIds)
    const id = simId('mp', n)
    const config = MARKETPLACE_KINDS[template.kind]

    posts.push({
      id,
      housingUnitId: unit.id,
      postedById,
      title: template.title,
      description: template.description,
      kind: template.kind,
      category: categoryFitsKind(template.kind, template.category) ? template.category : 'OTHER',
      status,
      createdAt,
      expiresAt: daysFrom(createdAt, MARKETPLACE_LIFETIME_DAYS),
      reach: rng.weighted(REACH_WEIGHTS),
      priceChf: config.priced ? (template.priceChf ?? null) : null,
      swapWish: config.swap ? (template.swapWish ?? null) : null,
      contactNote: rng.chance(0.7)
        ? `${unit.code}, ${rng.pick(['abends', 'am Wochenende', 'nach 17 Uhr'])}`
        : null,
      claimedById: claimer,
      claimedAt: claimer ? daysFrom(createdAt, 1) : null,
      claimContactNote: claimer && rng.chance(0.6) ? 'Bitte im Gemeinschaftsraum fragen' : null,
      closedAt: status === 'CLOSED' ? daysFrom(createdAt, 2) : null,
    })

    if (template.photo && rng.chance(0.75)) {
      photos.push({
        id: simId('mpph', n, 0),
        postId: id,
        position: 0,
        data: drawing(template.photo),
        mimeType: 'image/png',
      })
      // Draws the old placeholder tiles used: a world already seeded keeps its posts.
      for (let draws = rng.int(1, 2); draws > 0; draws--) rng.int(0, 4)
    }
  }
  return { posts, photos }
}

export async function simulateMarketplace(ctx: SimulationContext): Promise<void> {
  const { posts, photos } = buildMarketplaceRows(ctx.rng, ctx.now, ctx.units)
  if (posts.length === 0) {
    ctx.log('marketplace: no placed simulated residents, nothing written')
    return
  }
  await ctx.db.insert(marketplacePost).values(posts).onConflictDoNothing()
  for (const photo of photos) {
    await ctx.db
      .insert(marketplacePhoto)
      .values(photo)
      .onConflictDoUpdate({ target: marketplacePhoto.id, set: { data: photo.data } })
  }
  // An earlier world had second pictures; the ids are this module's own.
  await ctx.db.delete(marketplacePhoto).where(
    and(
      like(marketplacePhoto.id, 'sim-mpph-%'),
      notInArray(
        marketplacePhoto.id,
        photos.map((photo) => photo.id),
      ),
    ),
  )
  ctx.log(`marketplace: ${posts.length} posts, ${photos.length} photos`)
}

/**
 * Reset hook. Posts already cascade with their simulated poster, photos and
 * reports with their post; this clears them explicitly first (and reports
 * simulated residents filed), always through `isSimulated = true`.
 */
export async function resetMarketplaceSimulation(db: SimulationDb): Promise<void> {
  const simResidents = db
    .select({ id: resident.id })
    .from(resident)
    .where(eq(resident.isSimulated, true))
  await db.delete(marketplaceReport).where(inArray(marketplaceReport.reporterId, simResidents))
  await db.delete(marketplacePost).where(inArray(marketplacePost.postedById, simResidents))
}
