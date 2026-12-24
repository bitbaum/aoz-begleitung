/**
 * A presentation given by personal link: no account, no menu. Its own group,
 * not `(public)`, because the page reads the link from the database, so it
 * carries no third-party script.
 */
export default function PresentationLayout({ children }: { children: React.ReactNode }) {
  return <main className="min-h-screen bg-ui-canvas">{children}</main>
}
