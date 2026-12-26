/**
 * Is anything invented tied to anything real? Read-only, and prints counts
 * only: no names, codes or ids, because workflow logs are public.
 *
 * Nothing here lists tables. Every table that carries `isSimulated`, and every
 * table whose foreign keys point at two of those, is found in the database
 * itself, so a new table is checked the day it exists.
 *
 *   DATABASE_URL=… node world-check.js
 */
import { Client } from 'pg'

interface Reference {
  table: string
  column: string
  target: string
}

/** The two ends of a row that must be in the same world. */
interface Pair {
  table: string
  left: { label: string; sql: string; join: string }
  right: { label: string; sql: string; join: string }
}

const quote = (name: string) => `"${name.replaceAll('"', '""')}"`

async function flaggedTables(client: Client): Promise<string[]> {
  const { rows } = await client.query<{ name: string }>(
    `SELECT table_name AS name FROM information_schema.columns
     WHERE table_schema = 'public' AND column_name = 'isSimulated' ORDER BY 1`,
  )
  return rows.map((row) => row.name)
}

async function references(client: Client, flagged: string[]): Promise<Reference[]> {
  const { rows } = await client.query<Reference>(
    `SELECT c.relname AS "table", a.attname AS "column", t.relname AS target
     FROM pg_constraint k
     JOIN pg_class c ON c.oid = k.conrelid
     JOIN pg_class t ON t.oid = k.confrelid
     JOIN pg_attribute a ON a.attrelid = c.oid AND a.attnum = k.conkey[1]
     WHERE k.contype = 'f' AND array_length(k.conkey, 1) = 1 AND t.relname = ANY($1)
     ORDER BY 1, 2`,
    [flagged],
  )
  return rows
}

function pairsOf(table: string, own: Reference[], isFlagged: boolean): Pair[] {
  const ends = own.map((ref, index) => ({
    label: ref.column,
    sql: `r${index}."isSimulated"`,
    join: `JOIN ${quote(ref.target)} r${index} ON r${index}.id = x.${quote(ref.column)}`,
  }))
  if (isFlagged) ends.unshift({ label: 'the row itself', sql: 'x."isSimulated"', join: '' })
  // Against the first end is enough: if all agree with it, all agree.
  return ends.slice(1).map((right) => ({ table, left: ends[0], right }))
}

/** Real team accounts nobody ever used are how a team list fills with strangers. */
async function teamAccounts(client: Client): Promise<void> {
  const { rows } = await client.query<Record<string, string>>(
    `SELECT count(*) FILTER (WHERE u.active) AS "may sign in",
            count(*) FILTER (WHERE NOT u.active) AS "access ended",
            count(*) FILTER (WHERE u.active AND u."isSystemAdmin") AS "administrators",
            count(*) FILTER (WHERE u.active AND u."lastLoginAt" IS NOT NULL) AS "were here",
            count(*) FILTER (WHERE u.active AND s.email NOT LIKE '%.invalid') AS "have an address",
            count(*) FILTER (WHERE u.active AND u.code ~* 'demo|test|e2e') AS "test accounts"
     FROM "User" u
     LEFT JOIN "AccountIdentity" i ON i."staffId" = u.id
     LEFT JOIN users s ON s.id = i."sharedUserId"
     WHERE NOT u."isSimulated"`,
  )
  const facts = Object.entries(rows[0]).map(([label, n]) => `${n} ${label}`)
  console.log(`Real team accounts: ${facts.join(', ')}`)
}

async function main() {
  const client = new Client({ connectionString: process.env.DATABASE_URL })
  await client.connect()
  try {
    await client.query('BEGIN READ ONLY')
    const flagged = await flaggedTables(client)
    for (const table of flagged) {
      const { rows } = await client.query<{ real: string; invented: string }>(
        `SELECT count(*) FILTER (WHERE NOT "isSimulated") AS real,
                count(*) FILTER (WHERE "isSimulated") AS invented FROM ${quote(table)}`,
      )
      console.log(`${table}: ${rows[0].real} real, ${rows[0].invented} invented`)
    }

    await teamAccounts(client)

    const all = await references(client, flagged)
    let mixed = 0
    for (const table of new Set(all.map((ref) => ref.table))) {
      const own = all.filter((ref) => ref.table === table)
      for (const { left, right } of pairsOf(table, own, flagged.includes(table))) {
        const { rows } = await client.query<{ n: string }>(
          `SELECT count(*) AS n FROM ${quote(table)} x ${left.join} ${right.join}
           WHERE ${left.sql} <> ${right.sql}`,
        )
        if (Number(rows[0].n) === 0) continue
        mixed += Number(rows[0].n)
        console.log(`MIXED ${table}: ${rows[0].n} rows, ${left.label} and ${right.label}`)
      }
    }
    console.log(mixed === 0 ? 'Nothing is mixed.' : `${mixed} mixed links.`)
  } finally {
    await client.end()
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : 'World check failed')
  process.exit(1)
})
