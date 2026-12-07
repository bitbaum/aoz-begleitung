import { signInMethods, type SignInMethods } from '@bitbaum/accountkit/auth'
import { aozAuthEnv, sharedAuthMailer } from './shared/runtime'

/**
 * Which sign-in methods this deployment offers, from its env: password,
 * passkeys and a second factor always; the email link and recovery when
 * account mail works; Google and the other providers of the shared bitbaum
 * sign-in broker with SIGNIN_* once it publishes them. A method whose env is
 * missing is hidden. Read per request: it is runtime env.
 *
 * Never offered here (owner decision 2026-12), whatever the box's env holds:
 * "Weiter mit OrangeCat" and the Lightning wallet — `aozAuthEnv` hides their
 * variables from this runtime, so neither the button nor the server provider
 * exists. Login codes are retired too: the sign-in screen has no code door.
 */
export function aozMethods(env: NodeJS.ProcessEnv = process.env): SignInMethods {
  return signInMethods(aozAuthEnv(env), sharedAuthMailer.configured, {
    emailConfirmation: 'before-sign-in',
  })
}
