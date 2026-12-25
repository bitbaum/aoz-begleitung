import { NextResponse } from 'next/server'
import { getPortalResident } from '@/lib/portal-auth'
import { ERROR_MESSAGES } from '@/lib/constants/error-messages'
import { openPairConversation, clientViewer } from '@/lib/tandem/messages'

/**
 * The client's own tandem conversation, read again while it is open on
 * the screen. Only a member of an ACTIVE tandem, in their world
 * (`openThread`); anything else is "not found". Writing is `sendTandemMessage`.
 */
export async function GET(_request: Request, props: { params: Promise<{ id: string }> }) {
  const me = await getPortalResident()
  if (!me) {
    return NextResponse.json(
      { success: false, error: ERROR_MESSAGES.NOT_AUTHENTICATED },
      { status: 401 },
    )
  }
  const viewer = await clientViewer(me.id)
  const { id } = await props.params
  const opened = viewer ? await openPairConversation(id, viewer) : null
  if (!opened?.conversation.mayWrite) {
    return NextResponse.json(
      { success: false, error: ERROR_MESSAGES.RESIDENT_NOT_FOUND },
      { status: 404 },
    )
  }
  return NextResponse.json({ success: true, data: { conversation: opened.conversation } })
}
