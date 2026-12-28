const { withSentryConfig } = require('@sentry/nextjs')
const { staffLanguageRules } = require('./scripts/staff-language/rules.cjs')

const isDev = process.env.NODE_ENV === 'development'

// Production CSP omits 'unsafe-eval'. Development adds it back because
// webpack's dev server uses eval() for HMR source maps.
const scriptSrc = isDev ? "'self' 'unsafe-inline' 'unsafe-eval'" : "'self' 'unsafe-inline'"

/** @type {import('next').NextConfig} */
const nextConfig = {
  output: 'standalone',
  // Two test runs start one dev server after the other in the same checkout.
  // The first is stopped mid-write, and Turbopack aborts the second when it
  // reads that cache ("task is missing in memory or persistent storage").
  experimental: { turbopackFileSystemCacheForDev: !process.env.CI },
  // The CV PDF reads its fonts from disk (src/lib/career/cv-pdf.tsx); a path
  // built at runtime is invisible to file tracing, so name the folder here or
  // the standalone server ships without it and every PDF render throws.
  outputFileTracingIncludes: {
    '/api/residents/*/cv': ['./src/lib/career/fonts/**/*'],
  },
  reactStrictMode: true,
  // The staff side in French or English, where the organisation works in it.
  turbopack: { rules: staffLanguageRules(process.env.NEXT_PUBLIC_BRAND) },
  async redirects() {
    return [
      // There is no price list: the product is built for AOZ, and nothing on
      // the site sells it. `/preise` was a guessed URL that answered 404, so it
      // goes to the page that does say what this is. 308 — permanent, and the
      // method is kept.
      { source: '/preise', destination: '/willkommen', permanent: true },
      // Both moved into the back office.
      { source: '/settings', destination: '/manage/people', permanent: true },
      { source: '/audit', destination: '/manage/records', permanent: true },
    ]
  },
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'X-XSS-Protection', value: '1; mode=block' },
          {
            key: 'Content-Security-Policy',
            value: `default-src 'self'; script-src ${scriptSrc} https://loki.orangecat.ch; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self' https://*.sentry.io https://loki.orangecat.ch; frame-ancestors 'self'`,
          },
          { key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains' },
          // Loki records only after an explicit tap and browser microphone permission.
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(self), geolocation=()' },
        ],
      },
    ]
  },
}

module.exports = withSentryConfig(nextConfig, {
  // Suppress source map upload logs in build output
  silent: true,

  // Upload source maps only when SENTRY_AUTH_TOKEN is set
  org: process.env.SENTRY_ORG,
  project: process.env.SENTRY_PROJECT,

  // Route browser requests to Sentry through Next.js rewrites to avoid ad blockers
  tunnelRoute: '/monitoring',

  // Tree-shake Sentry debug logging in production
  bundleSizeOptimizations: {
    excludeDebugStatements: true,
  },

  // Don't widen source maps in development (faster builds)
  hideSourceMaps: true,
})
