import type { MetadataRoute } from 'next'
import { BRAND } from '@/lib/config/brand'

/**
 * The install manifest, generated from the brand SSOT.
 *
 * It was a static `public/manifest.json` that still said "AOZ
 * Wohnraumverwaltung" — a name the product stopped using long before — while
 * every page said something else. Generated here, a rebrand reaches the home
 * screen the same way it reaches the tab title and the social card.
 *
 * Served at `/manifest.webmanifest` and linked from every page by Next.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: BRAND.productName,
    short_name: BRAND.shortName,
    description: BRAND.metaDescription,
    start_url: '/',
    display: 'standalone',
    // A browser reads these before any stylesheet exists, so they come from the
    // operator's preset rather than from CSS tokens.
    background_color: BRAND.colors.canvas,
    theme_color: BRAND.colors.canvas,
    icons: [
      { src: '/brand/icon.svg', sizes: 'any', type: 'image/svg+xml' },
      { src: '/brand/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/brand/icon-512.png', sizes: '512x512', type: 'image/png' },
    ],
  }
}
