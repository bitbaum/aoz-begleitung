'use client'

import { useState } from 'react'
import type { Choices } from '@/lib/choices/types'
import { ChoiceField } from './ChoiceField'
import { useSpots } from './useSpots'

/**
 * A home, and optionally where in it. The beds are asked for once the home is
 * known, so only beds OF that home are ever offered.
 */
export function HomeAndSpotFields({
  homes,
  homeLabel,
  homePlaceholder,
  spotLabel,
  spotPlaceholder,
  defaultHome = '',
  defaultSpot = '',
  rooms = false,
}: {
  homes: Choices
  homeLabel: string
  homePlaceholder: string
  spotLabel: string
  spotPlaceholder: string
  defaultHome?: string
  defaultSpot?: string
  /** Offer whole rooms, too. */
  rooms?: boolean
}) {
  const [home, setHome] = useState(defaultHome)
  const offered = useSpots(home, rooms ? 'rooms-and-beds' : 'beds')
  return (
    <>
      <div>
        <label htmlFor="choose-home" className="label">
          {homeLabel}
        </label>
        <ChoiceField
          id="choose-home"
          name="housingUnitId"
          required
          choices={homes}
          defaultValue={defaultHome}
          placeholder={homePlaceholder}
          onChoose={setHome}
        />
      </div>
      <div>
        <label htmlFor="choose-spot" className="label">
          {spotLabel}
        </label>
        <select
          id="choose-spot"
          name="spotId"
          className="input"
          // A new list per home: a bed of the previous home is never sent.
          key={offered.length > 0 ? home : ''}
          defaultValue={offered.some((spot) => spot.id === defaultSpot) ? defaultSpot : ''}
          disabled={offered.length === 0}
        >
          <option value="">{spotPlaceholder}</option>
          {offered.map((spot) => (
            <option key={spot.id} value={spot.id}>
              {spot.label}
            </option>
          ))}
        </select>
      </div>
    </>
  )
}
