/**
 * The photo of a notice a client sent with «Ich habe etwas gefunden».
 *
 * Staff only, served inline with no caching: it is read once by the desk and
 * deleted when the listing is published or archived (`clearFoundPhoto`).
 */

import { NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/auth'
import { hasPermission } from '@/lib/auth/role-policy'
import { foundPhoto } from '@/lib/data/board'
// The find names its client: another world's photo is "Kein Foto" (404).
import type { WorldViewer } from '@/lib/simulation/world'

type Context = { params: Promise<{ id: string }> }

export async function GET(_request: Request, context: Context): Promise<Response> {
  const user = await getCurrentUser()
  if (!user || !hasPermission(user, 'opportunities:read')) {
    return NextResponse.json({ success: false, error: 'Nicht berechtigt' }, { status: 403 })
  }
  const { id } = await context.params
  const photo = await foundPhoto(id, user satisfies WorldViewer)
  if (!photo) return NextResponse.json({ success: false, error: 'Kein Foto' }, { status: 404 })
  return new Response(new Uint8Array(photo.bytes), {
    headers: {
      'Content-Type': photo.mimeType,
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  })
}
