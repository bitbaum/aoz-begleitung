'use client'
/**
 * The browser client for AccountKit's screens: sign-in, sign-up, claim,
 * recovery and the account panel.
 */
import { createAuthClient } from 'better-auth/react'
import { authClientPlugins } from '@bitbaum/accountkit/auth/client'

export const authClient = createAuthClient({ plugins: authClientPlugins() })
