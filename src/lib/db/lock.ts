import type { Pool } from 'pg'
import { db } from './index'

/**
 * Run `work` unless another run with the same key is already under way.
 *
 * A session lock belongs to ONE connection. Taken through the pool, the lock
 * and its release can land on two different connections: the lock then holds
 * nothing, or is never given back. So one connection is kept for the whole run
 * and only returned to the pool once the lock is released.
 *
 * @returns what `work` returned, or `null` when the key was held elsewhere.
 */
export async function withAdvisoryLock<T>(key: number, work: () => Promise<T>): Promise<T | null> {
  const client = await (db.$client as Pool).connect()
  try {
    const { rows } = await client.query<{ ok: boolean }>(
      'SELECT pg_try_advisory_lock($1::bigint) AS ok',
      [key],
    )
    if (!rows[0]?.ok) return null
    try {
      return await work()
    } finally {
      await client.query('SELECT pg_advisory_unlock($1::bigint)', [key])
    }
  } finally {
    client.release()
  }
}
