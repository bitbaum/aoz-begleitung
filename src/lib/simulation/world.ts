/**
 * Two worlds in one database: the real organisation, and the simulated one
 * `/demo` personas live in (`isSimulated` on Resident, HousingUnit, User).
 *
 * A viewer sees the world they belong to: a real colleague never meets an
 * invented client in their lists, and a demo persona — opened by one shared
 * access code — never opens a real person's file. Pure, so the rule is a unit
 * test; the SQL fragments need no database.
 *
 * Applied at the entry points (the residents and housing lists and their
 * detail pages) and, for queues and KPIs, through `lib/analytics/real-data.ts`.
 * Personas are also seeded with ASSIGNED_UNITS on simulated units only, so
 * every site-filtered surface (`lib/auth/site-access.ts`) keeps them inside
 * their world as well.
 */
import { eq, type SQL } from 'drizzle-orm'
import { housingUnit, resident } from '@/lib/db'

export interface WorldViewer {
  isSimulated?: boolean
}

/** Which world a viewer is in: true for a demo persona, false for everybody real. */
export function viewerWorld(viewer: WorldViewer | null | undefined): boolean {
  return viewer?.isSimulated === true
}

/** Whether a row belongs to the viewer's world. */
export function inViewerWorld(
  viewer: WorldViewer | null | undefined,
  row: { isSimulated?: boolean | null },
): boolean {
  return (row.isSimulated === true) === viewerWorld(viewer)
}

/** `where` fragment on Resident: only the viewer's world. */
export function residentWorldFilter(viewer: WorldViewer | null | undefined): SQL {
  return eq(resident.isSimulated, viewerWorld(viewer))
}

/** `where` fragment on HousingUnit: only the viewer's world. */
export function unitWorldFilter(viewer: WorldViewer | null | undefined): SQL {
  return eq(housingUnit.isSimulated, viewerWorld(viewer))
}
