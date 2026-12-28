import Image from 'next/image'
import type { GuideStep } from '@bitbaum/sitekit/guide'
import { isPhoneStep, workPicture } from '@/lib/simulation/work-pages'

const PHONE = 'mx-auto h-auto w-[17.5rem] rounded-xl shadow-overlay'

/**
 * The real screen of a step, from the demo. The client's side is always a
 * phone; the team's is a desk, and on a phone the same screen as a phone shows
 * it. The browser loads only the one it displays.
 */
export function StepPicture({
  role,
  step,
  index,
}: {
  role: string
  step: GuideStep
  index: number
}) {
  const alt = `Bildschirm zu «${step.task}», mit erfundenen Personen`
  if (isPhoneStep(step)) {
    return (
      <Image
        src={workPicture(role, index)}
        alt={alt}
        width={390}
        height={700}
        sizes="280px"
        className={PHONE}
      />
    )
  }
  return (
    <>
      <Image
        src={workPicture(role, index, 'phone')}
        alt={alt}
        width={390}
        height={560}
        sizes="280px"
        className={`${PHONE} sm:hidden`}
      />
      <Image
        src={workPicture(role, index)}
        alt={alt}
        width={1100}
        height={720}
        sizes="(min-width: 860px) 520px, 100vw"
        className="hidden h-auto w-full rounded-lg shadow-overlay sm:block"
      />
    </>
  )
}
