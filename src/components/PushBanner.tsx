import { useState } from 'react'
import type { useNotifications } from '../hooks/useNotifications'

type Push = ReturnType<typeof useNotifications>

const DISMISS_KEY = 'folio_push_banner_dismissed'

function readDismissed(): string | null {
  try { return localStorage.getItem(DISMISS_KEY) } catch { return null }
}

function isAppleMobile(): boolean {
  const ua = navigator.userAgent
  return /iPad|iPhone|iPod/.test(ua) || (ua.includes('Macintosh') && navigator.maxTouchPoints > 1)
}

function BellIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M6 16.5V11a6 6 0 1 1 12 0v5.5l1.5 2H4.5z" />
      <path d="M10 21a2 2 0 0 0 4 0" />
    </svg>
  )
}

/**
 * Pruh nad seznamem: zobrazí se jen když jsou úkoly s termínem a připomínky
 * nejsou povolené (nebo na iPhonu chybí přidání na plochu).
 */
export function PushBanner({ push }: { push: Push }) {
  const [dismissed, setDismissed] = useState<string | null>(readDismissed)
  const [busy, setBusy] = useState(false)
  const [stillDenied, setStillDenied] = useState(false)

  const ask = async () => {
    setBusy(true)
    const result = await push.requestPermission()
    setBusy(false)
    // Po dřívějším zakázání prohlížeč dialog už neukáže → poradíme, kde to povolit
    setStillDenied(result === 'denied')
  }

  let key: string | null = null
  let title = ''
  let text: React.ReactNode = null
  let showAllow = false

  if (push.support === 'ios-needs-home-screen') {
    key = 'ios-home'
    title = 'Připomínky jen z plochy'
    text = <>Na iPhonu fungují notifikace jen u aplikace přidané na plochu: <b>Sdílet</b> → <b>Přidat na plochu</b>, pak otevři Pomocníka z ikony.</>
  } else if (push.support === 'ios-too-old') {
    key = 'ios-old'
    title = 'Připomínky nejsou dostupné'
    text = <>Notifikace vyžadují iOS 16.4 nebo novější.</>
  } else if (push.support === 'supported' && push.permission === 'default') {
    title = 'Zapnout připomínky?'
    text = <>Upozorníme tě na úkoly s termínem.</>
    showAllow = true
  } else if (push.support === 'supported' && push.permission === 'denied') {
    key = 'denied'
    title = 'Notifikace jsou zakázané'
    showAllow = true
    text = stillDenied
      ? isAppleMobile()
        ? <>Systém se už znovu nezeptá. Povol je v <b>Nastavení → Oznámení → Pomocník</b>.</>
        : <>Prohlížeč se už znovu nezeptá. Povol je v nastavení webu (ikona vlevo od adresy).</>
      : <>Bez nich ti připomínky nepřijdou.</>
  } else if (push.permission === 'granted' && push.error) {
    title = 'Připomínky nefungují'
    text = <>{push.error}</>
  }

  if (!title || (key && dismissed === key)) return null

  const dismiss = () => {
    if (!key) return
    try { localStorage.setItem(DISMISS_KEY, key) } catch { /* nevadí */ }
    setDismissed(key)
  }

  return (
    <div className="push-banner" role="status">
      <span className="push-banner-icon"><BellIcon /></span>
      <div className="push-banner-text">
        <strong>{title}</strong>
        <span>{text}</span>
      </div>
      {showAllow && !(stillDenied && push.permission === 'denied') && (
        <button className="push-banner-btn" disabled={busy} onClick={ask}>
          Povolit
        </button>
      )}
      {key && (
        <button className="push-banner-close" onClick={dismiss} aria-label="Skrýt">
          <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
            <path d="M3 3l8 8M11 3l-8 8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          </svg>
        </button>
      )}
    </div>
  )
}
