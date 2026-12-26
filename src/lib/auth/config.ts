/** Sign-in settings this product decides; everything else is AccountKit's. */

/** How long an unused staff session lives, in seconds (default: 8 hours). */
export const SESSION_DURATION_SECONDS = parseInt(process.env.SESSION_DURATION || '28800', 10)

export const AUTH_CONFIG = {
  /** The app's own limit on metered endpoints and repeated failures. */
  rateLimit: {
    maxAttempts: parseInt(process.env.LOGIN_RATE_LIMIT || '10', 10),
    windowMs: 15 * 60 * 1000,
  },
} as const
