import { useState } from 'react'
import type { useNotifications } from '../hooks/useNotifications'

type Push = ReturnType<typeof useNotifications>

const DISMISS_KEY = 'folio_push_banner_dismissed'

function readDismissed(): string | null {
  try { return localStorage.getItem(DISMISS_KEY) } catch { return null }
}

/**
 * Pruh nad seznamem, který vysvětlí, co je potřeba udělat, aby připomínky
 * fungovaly — hlavně na iPhonu (přidat na plochu, povolit klepnutím).
 */
export function PushBanner({ push }: { push: Push }) {
  const [dismissed, setDismissed] = useState<string | null>(readDismissed)
  const [busy, setBusy] = useState(false)

  let key: string | null = null
  let content: React.ReactNode = null

  if (push.support === 'ios-needs-home-screen') {
    key = 'ios-home'
    content = (
      <>Připomínky na iPhonu fungují jen z ikony na ploše: klepni na <b>Sdílet</b> <span aria-hidden>⎋</span> → <b>Přidat na plochu</b> a otevři Folio odtud.</>
    )
  } else if (push.support === 'ios-too-old') {
    key = 'ios-old'
    content = <>Připomínky vyžadují iOS 16.4 nebo novější.</>
  } else if (push.support === 'supported' && push.permission === 'default') {
    content = (
      <>
        <span>Chceš dostávat připomínky k úkolům?</span>
        <button
          className="push-banner-btn"
          disabled={busy}
          onClick={async () => { setBusy(true); await push.requestPermission(); setBusy(false) }}
        >
          Zapnout připomínky
        </button>
      </>
    )
  } else if (push.support === 'supported' && push.permission === 'denied') {
    key = 'denied'
    content = /iPhone|iPad/.test(navigator.userAgent)
      ? <>Notifikace jsou zakázané. Povolíš je v <b>Nastavení → Oznámení → Folio</b>.</>
      : <>Notifikace jsou zakázané. Povol je v nastavení prohlížeče u této stránky.</>
  } else if (push.permission === 'granted' && push.error) {
    content = <>⚠️ {push.error}</>
  }

  if (!content || (key && dismissed === key)) return null

  const dismiss = () => {
    if (!key) return
    try { localStorage.setItem(DISMISS_KEY, key) } catch { /* nevadí */ }
    setDismissed(key)
  }

  return (
    <div className="push-banner" role="status">
      <div className="push-banner-text">{content}</div>
      {key && (
        <button className="push-banner-close" onClick={dismiss} aria-label="Skrýt">✕</button>
      )}
    </div>
  )
}
