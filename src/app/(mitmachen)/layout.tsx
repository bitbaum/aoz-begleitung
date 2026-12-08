import { PublicFooter, PublicMasthead, PublicShell } from '@/components/marketing/PublicChrome'

/**
 * The public tandem registration (B15). Its own group rather than `(public)`
 * for one reason: `(public)` loads a third-party feedback widget, and this
 * page has a form where people type their name, email and phone. Same chrome,
 * no foreign script. Reads no session.
 */
export default function MitmachenLayout({ children }: { children: React.ReactNode }) {
  return (
    <PublicShell>
      <PublicMasthead />
      <main id="public-main" className="bb-frame flex-1 py-8 sm:py-12">
        {children}
      </main>
      <PublicFooter />
    </PublicShell>
  )
}
