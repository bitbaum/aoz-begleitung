/**
 * The chrome every /demo persona session carries: whose view this is, that the
 * person is SIMULATED, a 1-click role switcher across all demo personas, and
 * the way back to /demo. Above everything, in the warning register like the
 * borrowed-view banner, so a screenshot of a demo screen can never pass for a
 * real client's file.
 *
 * A server component with plain forms: no client JavaScript, and the strings
 * come from the caller (the portal passes them in the reader's language).
 */
export interface DemoSwitchOption {
  key: string
  label: string
}

export function DemoBanner({
  text,
  endLabel,
  switchPersonas,
  currentPersonaKey,
  switchLabel = 'Rolle wechseln',
}: {
  text: string
  endLabel: string
  switchPersonas?: readonly DemoSwitchOption[]
  currentPersonaKey?: string
  switchLabel?: string
}) {
  return (
    <div
      role="status"
      data-testid="demo-banner"
      className="flex flex-wrap items-center justify-between gap-2 border-b border-status-warning bg-status-warning/15 px-4 py-2 text-sm sm:px-6"
    >
      <p className="font-semibold text-ui-text">{text}</p>
      <div className="flex flex-wrap items-center gap-2">
        {switchPersonas && switchPersonas.length > 0 && (
          <form action="/api/demo/sign-in" method="POST" className="flex items-center gap-1.5">
            <label htmlFor="demo-role-switch" className="sr-only">
              {switchLabel}
            </label>
            <select
              id="demo-role-switch"
              name="persona"
              defaultValue={currentPersonaKey ?? ''}
              className="input py-1 text-xs min-h-[36px] w-auto"
            >
              {switchPersonas.map((p) => (
                <option key={p.key} value={p.key}>
                  {p.label}
                </option>
              ))}
            </select>
            <button type="submit" className="btn-outline text-xs min-h-[36px] px-3">
              {switchLabel}
            </button>
          </form>
        )}
        <form action="/api/demo/sign-out" method="POST">
          <button type="submit" className="btn-outline text-xs min-h-[36px] px-3">
            {endLabel}
          </button>
        </form>
      </div>
    </div>
  )
}
