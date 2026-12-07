/**
 * The partner door (strategy §3.8): pages an organisation opens through its
 * own link, with no account. Its own group, not `(public)`: these pages read
 * the database (the organisation's own listings), so they carry no third-party
 * script and no marketing chrome — just the canvas.
 */
export default function PartnerLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-ui-canvas">
      <main className="mx-auto w-full max-w-4xl space-y-6 p-4 sm:p-6 lg:p-8">{children}</main>
    </div>
  )
}
