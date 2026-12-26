import { redirect } from 'next/navigation'

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> }

/** Older mails link here. /login sets the new password: pass the token on, and nothing else. */
export default async function ResetPasswordPage({ searchParams }: Props) {
  const { token } = await searchParams
  redirect(
    typeof token === 'string' && token ? `/login?token=${encodeURIComponent(token)}` : '/login',
  )
}
