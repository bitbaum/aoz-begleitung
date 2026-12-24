import { ImageResponse } from 'next/og'
import { BRAND } from '@/lib/config/brand'

/**
 * The app icon, drawn from the operator's preset: its first letter on its own
 * colour. Drawn, not shipped as files, so a new operator has an icon in the
 * tab, on the home screen and in the install dialog without anybody opening a
 * graphics program. PNG sizes because iOS and Android ignore SVG here.
 */
export const dynamic = 'force-static'
export const dynamicParams = false

const PNG_SIZES = [180, 192, 512] as const
const letter = BRAND.shortName.charAt(0)

export function generateStaticParams() {
  return [{ file: 'icon.svg' }, ...PNG_SIZES.map((size) => ({ file: `icon-${size}.png` }))]
}

function svg(): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" rx="96" fill="${BRAND.colors.mark}"/><text x="256" y="356" text-anchor="middle" font-family="system-ui, sans-serif" font-weight="800" font-size="280" fill="white">${letter}</text></svg>`
}

export async function GET(_request: Request, { params }: { params: Promise<{ file: string }> }) {
  const { file } = await params
  if (file === 'icon.svg') {
    return new Response(svg(), { headers: { 'content-type': 'image/svg+xml' } })
  }
  const size = PNG_SIZES.find((candidate) => file === `icon-${candidate}.png`)
  if (!size) return new Response(null, { status: 404 })
  return new ImageResponse(
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: BRAND.colors.mark,
        color: 'white',
        fontSize: size * 0.55,
        fontWeight: 800,
      }}
    >
      {letter}
    </div>,
    { width: size, height: size },
  )
}
