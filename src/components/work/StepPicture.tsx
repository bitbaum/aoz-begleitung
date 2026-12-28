import Image from 'next/image'
import type { GuideStep } from '@bitbaum/sitekit/guide'
import { workPicture } from '@/lib/simulation/work-pages'

/** The real screen of a step, from the demo: a phone for the client, a desk for the team. */
export function StepPicture({
  role,
  step,
  index,
}: {
  role: string
  step: GuideStep
  index: number
}) {
  const phone = step.path.startsWith('/portal') || step.path.startsWith('/freiwillig')
  return (
    <Image
      src={workPicture(role, index)}
      alt={`Bildschirm zu «${step.task}», mit erfundenen Personen`}
      width={phone ? 390 : 1100}
      height={phone ? 700 : 720}
      sizes={phone ? '280px' : '(min-width: 860px) 520px, 100vw'}
      className={
        phone
          ? 'mx-auto h-auto w-[17.5rem] rounded-xl shadow-overlay'
          : 'h-auto w-full rounded-lg shadow-overlay'
      }
    />
  )
}
