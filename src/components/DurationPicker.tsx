import { useEffect, useState } from 'react'

interface Props {
  value: number | null
  onChange: (minutes: number | null) => void
}

const PRESETS = [15, 30, 60, 90]

function presetLabel(m: number) {
  return m < 60 ? `${m} min` : m % 60 === 0 ? `${m / 60} h` : `${Math.floor(m / 60)},${(m % 60) / 6} h`
}

/** Volba odhadu doby trvání: rychlé volby + vlastní počet minut. */
export function DurationPicker({ value, onChange }: Props) {
  const isPreset = value != null && PRESETS.includes(value)
  const [custom, setCustom] = useState(value != null && !isPreset ? String(value) : '')

  useEffect(() => {
    if (value == null || PRESETS.includes(value)) setCustom('')
    else setCustom(String(value))
  }, [value])

  return (
    <div className="duration-picker" role="group" aria-label="Odhad doby trvání">
      {PRESETS.map((m) => (
        <button
          key={m}
          type="button"
          className={`duration-chip${value === m ? ' active' : ''}`}
          onClick={() => onChange(value === m ? null : m)}
          aria-pressed={value === m}
        >
          {presetLabel(m)}
        </button>
      ))}
      <label className={`duration-custom${value != null && !isPreset ? ' active' : ''}`}>
        <input
          type="number"
          inputMode="numeric"
          min={1}
          max={1440}
          placeholder="jiné"
          value={custom}
          onChange={(e) => {
            setCustom(e.target.value)
            const n = parseInt(e.target.value, 10)
            onChange(Number.isFinite(n) && n > 0 ? Math.min(n, 1440) : null)
          }}
          aria-label="Vlastní odhad v minutách"
        />
        <span>min</span>
      </label>
    </div>
  )
}
