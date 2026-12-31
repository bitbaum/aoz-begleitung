'use client'

import { createContext, useContext, type ComponentProps, type ReactNode } from 'react'
import NextLink from 'next/link'
import { permissionForHref } from '@/lib/auth/page-permissions'

/** What the person looking may open; null outside the team's side, where every link is open. */
const Held = createContext<readonly string[] | null>(null)

export function LinkAccess({ held, children }: { held: readonly string[]; children: ReactNode }) {
  return <Held.Provider value={held}>{children}</Held.Provider>
}

/** Looks that promise a click: gone when there is nothing behind it. */
const PROMISES_A_CLICK = /^(hover:|focus:|underline|cursor-|text-action)/

/**
 * The link of the team's side. It never leads to «Diese Seite gehört zu einem
 * anderen Aufgabenbereich»: for somebody who may not open the page, a button
 * is not there, and a name or a figure stays as plain text.
 */
export default function Link({
  href,
  children,
  className,
  ...rest
}: ComponentProps<typeof NextLink>) {
  const held = useContext(Held)
  const needs = typeof href === 'string' ? permissionForHref(href) : null
  if (!held || !needs || held.includes(needs)) {
    return (
      <NextLink href={href} className={className} {...rest}>
        {children}
      </NextLink>
    )
  }
  const classes = className?.split(/\s+/) ?? []
  if (classes.some((name) => name.startsWith('btn'))) return null
  return (
    <span
      className={classes
        .filter((name) => !PROMISES_A_CLICK.test(name))
        .map((name) => (name === 'card-hover' ? 'card' : name))
        .join(' ')}
    >
      {children}
    </span>
  )
}
