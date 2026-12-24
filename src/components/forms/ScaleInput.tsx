/**
 * Scale input component for 1-5 rating scales
 */

interface ScaleInputProps {
  name: string
  value?: number
  defaultValue?: number
  min?: number
  max?: number
  minLabel?: string
  maxLabel?: string
  onChange?: (value: number) => void
}

export function ScaleInput({
  name,
  value,
  defaultValue,
  min = 1,
  max = 5,
  minLabel,
  maxLabel,
  onChange,
}: ScaleInputProps) {
  const levels = Array.from({ length: max - min + 1 }, (_, i) => min + i)
  const currentValue = value ?? defaultValue

  const descriptionId = minLabel || maxLabel ? `${name}-scale-desc` : undefined

  return (
    <div>
      <div
        className="flex gap-2"
        role="radiogroup"
        aria-label={name}
        aria-describedby={descriptionId}
      >
        {levels.map((level) => (
          <label key={level} className="flex-1 cursor-pointer">
            <input
              type="radio"
              name={name}
              value={level}
              defaultChecked={defaultValue === level}
              checked={value !== undefined ? value === level : undefined}
              onChange={onChange ? () => onChange(level) : undefined}
              className="sr-only peer"
              aria-label={`${level} von ${max}`}
            />
            <div className="py-3 text-center rounded-lg border-2 border-ui-border peer-checked:border-action peer-checked:bg-action peer-checked:text-on-action transition-colors font-medium min-h-[44px] flex items-center justify-center">
              {level}
            </div>
          </label>
        ))}
      </div>
      {(minLabel || maxLabel) && (
        <div id={descriptionId} className="flex justify-between text-xs text-ui-muted mt-1">
          <span>{minLabel}</span>
          <span>{maxLabel}</span>
        </div>
      )}
    </div>
  )
}
