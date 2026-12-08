/**
 * The chrome every /demo persona session carries: whose view this is, that the
 * person is SIMULATED, and the way back to /demo. Above everything, in the
 * warning register like the borrowed-view banner, so a screenshot of a demo
 * screen can never pass for a real client's file.
 *
 * A server component with a plain form: no client JavaScript, and the strings
 * come from the caller (the portal passes them in the reader's language).
 */
export function DemoBanner({ text, endLabel }: { text: string; endLabel: string }) {
  return (
    <div
      role="status"
      data-testid="demo-banner"
      className="flex flex-wrap items-center justify-between gap-2 border-b border-status-warning bg-status-warning/15 px-4 py-2 text-sm sm:px-6"
    >
      <p className="font-semibold text-ui-text">{text}</p>
      <form action="/api/demo/sign-out" method="POST">
        <button type="submit" className="btn-outline">
          {endLabel}
        </button>
      </form>
    </div>
  )
}
