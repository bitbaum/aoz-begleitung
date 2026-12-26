import type { Metadata } from 'next'
import { APP_LABELS, LOGIN_COPY } from '@/lib/constants/labels'

export const metadata: Metadata = {
  title: LOGIN_COPY.de.title,
  description: APP_LABELS.metaDescription,
}

export default function LoginLayout({ children }: { children: React.ReactNode }) {
  return children
}
