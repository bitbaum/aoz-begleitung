/**
 * The app's public base URL — SSOT for every absolute link the server
 * generates (email links must be absolute; relative URLs die in inboxes).
 */
export function getAppUrl(): string {
  return process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3001'
}

/**
 * Where the PUBLIC site serves, for metadata that search engines and link
 * scrapers fetch: `metadataBase`, the sitemap and robots.txt. Every deployment
 * sets `NEXT_PUBLIC_APP_URL`; without it the address is this machine's, never
 * another organisation's site.
 */
export function publicSiteUrl(): string {
  return getAppUrl().replace(/\/$/, '')
}

/**
 * Has this installation been told its address? Without it nothing may be
 * announced to search engines: a list of this machine's own addresses is worse
 * than no list.
 */
export function siteAddressIsSet(): boolean {
  return Boolean(process.env.NEXT_PUBLIC_APP_URL)
}

/** The same without the scheme, as people say it: `portal.example.org`. */
export function publicSiteHost(): string {
  return new URL(publicSiteUrl()).host
}
