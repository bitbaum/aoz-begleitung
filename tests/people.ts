import path from 'node:path'

/** Synthetic people of the browser suite (auth.setup.ts signs them in once). */
export const E2E_PASSWORD = 'Ein-langer-Satz-2026!'
export const E2E_ADMIN = { name: 'Erika Beispiel', email: 'erika@example.test' }
/** From scripts/db/seed.ts: one client lives somewhere, one is still waiting. */
export const E2E_CLIENTS = {
  'client-placed': { code: 'RES-001', email: 'placed@example.test' },
  'client-unplaced': { code: 'RES-021', email: 'unplaced@example.test' },
} as const

export const AUTH_DIR = path.join(process.cwd(), 'tests', '.auth')
export const statePath = (name: string) => path.join(AUTH_DIR, `${name}.json`)
export const CLIENT_PLACED = statePath('client-placed')
export const CLIENT_UNPLACED = statePath('client-unplaced')
export const SIGNED_OUT = { cookies: [], origins: [] }
