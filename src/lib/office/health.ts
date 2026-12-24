import { sql } from 'drizzle-orm'
import type { HealthCheck, HealthSupport } from '@bitbaum/adminkit'
import { getAIHealth } from '@/lib/ai/health'
import { BRAND, hasModule } from '@/lib/config/brand'
import { db } from '@/lib/db'
import { EMAIL_CONFIG } from '@/lib/email/config'
import { logger } from '@/lib/logger'

async function databaseAnswers(): Promise<boolean> {
  try {
    await db.execute(sql`SELECT 1`)
    return true
  } catch (error) {
    logger.errorWithCause('Office health: database', error)
    return false
  }
}

/** The state of the installation, in the words of somebody who runs it. */
export async function loadHealth(): Promise<{
  checks: HealthCheck[]
  notes: string[]
  support: HealthSupport
}> {
  const recipients = EMAIL_CONFIG.staffRecipients.length
  const checks: HealthCheck[] = [
    { id: 'site', ok: true },
    { id: 'data', ok: await databaseAnswers(), status: 'Die Datenbank antwortet' },
    {
      id: 'mail',
      ok: EMAIL_CONFIG.enabled,
      ...(EMAIL_CONFIG.enabled
        ? { status: `Wird gesendet, Absender ${EMAIL_CONFIG.fromName}` }
        : { status: 'Wird nicht gesendet: Einladungen und neue Passwörter kommen nicht an' }),
    },
    {
      id: 'alerts',
      ok: recipients > 0,
      name: 'Meldungen ans Team',
      status:
        recipients > 0
          ? `Gehen an ${recipients === 1 ? 'eine Adresse' : `${recipients} Adressen`}`
          : 'Niemand ist als Empfänger eingetragen',
    },
  ]
  if (hasModule('aiAssistant')) {
    const ai = getAIHealth()
    const down = ai.status === 'down'
    checks.push({
      id: 'ai',
      ok: !down,
      name: 'KI-Hilfen',
      status: down
        ? 'Antworten zurzeit nicht. Alles lässt sich von Hand ausfüllen.'
        : ai.status === 'unknown'
          ? 'Seit dem letzten Start nicht benutzt'
          : 'Antworten',
    })
  }
  return {
    checks,
    notes: [],
    support: {
      errors: [],
      links: [
        ...(BRAND.features.productStory ? [{ label: 'Neuerungen', href: '/changelog' }] : []),
        { label: 'KI und Datenschutz', href: '/ki-datenschutz' },
      ],
    },
  }
}
