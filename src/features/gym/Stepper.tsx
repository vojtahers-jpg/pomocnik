import { IconMinus, IconPlus } from '../../components/Icons'

interface Props {
  value: number
  onChange: (v: number) => void
  min?: number
  max?: number
  step?: number
  label?: string
  unit?: string
  size?: 'md' | 'lg'
  format?: (v: number) => string
}

const fmt = (v: number) => (Number.isInteger(v) ? String(v) : v.toLocaleString('cs-CZ', { maximumFractionDigits: 2 }))

/** Číslo s velkými tlačítky −/+ (ovládání palcem). */
export function Stepper({ value, onChange, min = 0, max = 9999, step = 1, label, unit, size = 'md', format = fmt }: Props) {
  const set = (v: number) => onChange(Math.min(max, Math.max(min, Math.round(v * 100) / 100)))
  return (
    <div className={`gym-stepper gym-stepper-${size}`} role="group" aria-label={label}>
      <button type="button" className="gym-step-btn" onClick={() => set(value - step)} disabled={value <= min} aria-label={`${label ?? ''} méně`}>
        <IconMinus size={size === 'lg' ? 22 : 18} />
      </button>
      <span className="gym-step-value">
        <b>{format(value)}</b>{unit && <small>{unit}</small>}
      </span>
      <button type="button" className="gym-step-btn" onClick={() => set(value + step)} disabled={value >= max} aria-label={`${label ?? ''} více`}>
        <IconPlus size={size === 'lg' ? 22 : 18} />
      </button>
    </div>
  )
}
