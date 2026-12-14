import { useEffect, useRef, useState } from 'react'
import type { AppMode } from '../types'
import { IconNotebook, IconMoney, IconDumbbell, IconCheck } from './Icons'

const MODES: { id: AppMode; label: string; icon: () => JSX.Element }[] = [
  { id: 'tasks', label: 'Úkoly', icon: () => <IconNotebook /> },
  { id: 'business', label: 'Podnikání', icon: () => <IconMoney /> },
  { id: 'gym', label: 'Gym', icon: () => <IconDumbbell /> },
]

/** Přepínač režimu v hlavičce: tlačítko s ikonou aktivního režimu → nabídka všech tří. */
export function ModeMenu({ mode, onChange }: { mode: AppMode; onChange: (m: AppMode) => void }) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const current = MODES.find((m) => m.id === mode) ?? MODES[0]

  useEffect(() => {
    if (!open) return
    const close = (e: Event) => { if (!ref.current?.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('pointerdown', close)
    return () => document.removeEventListener('pointerdown', close)
  }, [open])

  return (
    <div className="mode-menu" ref={ref}>
      <button
        className={`icon-btn mode-btn${open ? ' active' : ''}`}
        onClick={() => setOpen((o) => !o)}
        aria-label={`Režim: ${current.label}. Přepnout režim`}
        aria-haspopup="menu"
        aria-expanded={open}
        title="Přepnout režim"
      >
        <span key={mode} className="mode-btn-icon">{current.icon()}</span>
      </button>
      {open && (
        <div className="mode-menu-pop" role="menu">
          {MODES.map((m) => (
            <button
              key={m.id}
              role="menuitemradio"
              aria-checked={m.id === mode}
              className={`mode-menu-item${m.id === mode ? ' active' : ''}`}
              onClick={() => { setOpen(false); if (m.id !== mode) onChange(m.id) }}
            >
              <span className="mode-menu-icon">{m.icon()}</span>
              <span className="mode-menu-label">{m.label}</span>
              {m.id === mode && <span className="mode-menu-check"><IconCheck size={16} /></span>}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
