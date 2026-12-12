import { useEffect, useRef, type RefObject } from 'react'

/**
 * Zavření okna tahem prstu.
 *
 * - `down`  – spodní panely (přidat/upravit úkol, zakázka, výběr data): táhni dolů.
 *   Tah začne, jen když je obsah panelu nahoře (jinak se normálně roluje).
 * - `right` – okna, která přijela zprava (nastavení, historie, poznámka):
 *   táhni zpátky doprava.
 *
 * Panel jede s prstem (vlastnost `translate`, takže se nepere s CSS `transform`
 * pro otevření), pozadí postupně mizí. Po překročení hranice se úchyt panelu
 * ohne do šipky / u bočních oken se vysune kulatá šipka zpět. Po puštění
 * panel buď odjede (i rychlým švihnutím), nebo pružně cvakne zpět.
 */

export type SwipeDir = 'down' | 'right'

interface Options {
  open: boolean
  dir: SwipeDir
  onClose: () => void
}

const START = 10          // px, než se rozhodne směr
const FLICK = 0.5         // px/ms – rychlé švihnutí zavře i kratším tahem
const EASE_OUT = 'cubic-bezier(0.22, 0.9, 0.3, 1)'
const EASE_BACK = 'cubic-bezier(0.34, 1.3, 0.64, 1)' // lehký pružný překmit

/** Prvky, na kterých tah vůbec nezačne. */
const IGNORE = 'input[type="range"], [data-no-swipe]'

export function useSwipeDismiss(panelRef: RefObject<HTMLElement>, { open, dir, onClose }: Options) {
  const live = useRef({ open, onClose })
  live.current = { open, onClose }

  useEffect(() => {
    const panel = panelRef.current
    if (!panel || !open) return
    panel.dataset.swipeDismiss = dir

    let state: 'idle' | 'pending' | 'drag' | 'scroll' = 'idle'
    let x0 = 0, y0 = 0
    let offset = 0, size = 1
    let lastPos = 0, lastT = 0, velocity = 0
    let armed = false
    let backdrop: HTMLElement | null = null
    let backdropIsParent = false
    let indicator: HTMLElement | null = null
    let timer = 0

    const findBackdrop = (): HTMLElement | null => {
      const parent = panel.parentElement
      if (parent?.matches('.dtp-backdrop, .settings-overlay')) return parent
      const prev = panel.previousElementSibling
      if (prev?.matches('.sheet-backdrop')) return prev as HTMLElement
      return dir === 'down' ? document.querySelector<HTMLElement>('.sheet-backdrop.open') : null
    }

    /** Je mezi cílem dotyku a panelem obsah, který se ještě může rolovat proti směru tahu? */
    const scrolledAway = (target: Element | null) => {
      for (let el = target; el; el = el.parentElement) {
        const s = getComputedStyle(el)
        if (dir === 'down') {
          if (/(auto|scroll)/.test(s.overflowY) && el.scrollHeight > el.clientHeight + 1 && el.scrollTop > 0) return true
        } else {
          if (/(auto|scroll)/.test(s.overflowX) && el.scrollWidth > el.clientWidth + 1 && el.scrollLeft > 0) return true
        }
        if (el === panel) break
      }
      return false
    }

    const setBackdrop = (p: number, transition: string) => {
      if (!backdrop) return
      backdrop.style.transition = transition
      if (backdropIsParent) backdrop.style.setProperty('--sd', String(p))
      else backdrop.style.opacity = String(1 - p)
    }

    const showIndicator = (p: number) => {
      if (dir !== 'right') return
      if (!indicator) {
        indicator = document.createElement('div')
        indicator.className = 'sd-back'
        indicator.innerHTML = '<svg width="18" height="18" viewBox="0 0 18 18" fill="none"><path d="M11 4L6 9l5 5" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>'
        document.body.appendChild(indicator)
      }
      const left = panel.getBoundingClientRect().left
      const x = Math.max(8, left - offset + offset / 2 - 20)
      const k = Math.min(1, p / 0.3)
      indicator.style.transform = `translate(${x}px, -50%) scale(${0.4 + 0.6 * k})`
      indicator.style.opacity = String(k)
      indicator.classList.toggle('armed', armed)
    }
    const hideIndicator = () => {
      if (!indicator) return
      const el = indicator
      indicator = null
      el.style.transition = 'opacity 160ms ease, transform 160ms ease'
      el.style.opacity = '0'
      window.setTimeout(() => el.remove(), 200)
    }

    const move = (px: number, transition: string) => {
      panel.style.transition = transition
      panel.style.translate = dir === 'down' ? `0 ${px}px` : `${px}px 0`
    }

    const clear = (bd: HTMLElement | null = backdrop) => {
      panel.style.translate = ''
      panel.style.transition = ''
      panel.classList.remove('sd-drag', 'sd-armed')
      if (bd) {
        bd.style.transition = ''
        bd.style.opacity = ''
        bd.style.removeProperty('--sd')
      }
    }
    // Znovu otevřeno dřív, než se po minulém zavření tahem stihl uklidit styl
    clear(findBackdrop())

    const onStart = (e: TouchEvent) => {
      window.clearTimeout(timer)
      if (e.touches.length !== 1 || !live.current.open) { state = 'idle'; return }
      const target = e.target as Element | null
      if (target?.closest(IGNORE) || scrolledAway(target)) { state = 'idle'; return }
      x0 = e.touches[0].clientX; y0 = e.touches[0].clientY
      offset = 0; velocity = 0; armed = false
      state = 'pending'
    }

    const onMove = (e: TouchEvent) => {
      if (state === 'idle' || state === 'scroll') return
      const mx = e.touches[0].clientX - x0
      const my = e.touches[0].clientY - y0
      if (state === 'pending') {
        if (Math.abs(mx) < START && Math.abs(my) < START) return
        const ok = dir === 'down'
          ? my > 0 && Math.abs(my) > Math.abs(mx) * 1.2
          : mx > 0 && Math.abs(mx) > Math.abs(my) * 1.3
        if (!ok) { state = 'scroll'; return }
        state = 'drag'
        const r = panel.getBoundingClientRect()
        size = dir === 'down' ? r.height : r.width
        backdrop = findBackdrop()
        backdropIsParent = !!backdrop?.contains(panel)
        panel.classList.add('sd-drag')
        lastPos = 0; lastT = performance.now()
        // start tahu od místa, kde se rozhodlo – žádné cuknutí o START px
        x0 += dir === 'right' ? mx : 0
        y0 += dir === 'down' ? my : 0
      }
      e.preventDefault()
      const raw = dir === 'down' ? e.touches[0].clientY - y0 : e.touches[0].clientX - x0
      // proti směru jen s velkým odporem
      offset = raw >= 0 ? raw : -Math.sqrt(-raw) * 2
      const now = performance.now()
      const dt = now - lastT
      if (dt > 0) velocity = 0.7 * ((offset - lastPos) / dt) + 0.3 * velocity
      lastPos = offset; lastT = now

      const p = Math.max(0, Math.min(1, offset / size))
      const nowArmed = offset > Math.min(130, size * 0.3)
      if (nowArmed !== armed) {
        armed = nowArmed
        panel.classList.toggle('sd-armed', armed)
        if (armed) navigator.vibrate?.(6)
      }
      move(offset, 'none')
      setBackdrop(p, 'none')
      showIndicator(p)
    }

    const onEnd = () => {
      if (state !== 'drag') { state = 'idle'; return }
      state = 'idle'
      const flick = velocity > FLICK && offset > 24
      if (armed || flick) {
        // odjede rychlostí prstu (svižněji při švihnutí), pak teprve zavřít
        const rest = Math.max(0, size + 24 - offset)
        const ms = Math.round(Math.min(300, Math.max(150, rest / Math.max(velocity, 1.4))))
        move(size + 24, `translate ${ms}ms ${EASE_OUT}`)
        setBackdrop(1, `opacity ${ms}ms ease-out`)
        hideIndicator()
        timer = window.setTimeout(() => {
          live.current.onClose()
          // panel je už mimo obrazovku; styl uklidit až po zavření
          const bd = backdrop
          window.setTimeout(() => { if (!live.current.open) clear(bd) }, 400)
        }, ms)
      } else {
        move(0, `translate 380ms ${EASE_BACK}`)
        setBackdrop(0, 'opacity 240ms ease-out, background-color 240ms ease-out')
        panel.classList.remove('sd-armed')
        hideIndicator()
        timer = window.setTimeout(() => clear(), 400)
      }
    }

    panel.addEventListener('touchstart', onStart, { passive: true })
    panel.addEventListener('touchmove', onMove, { passive: false })
    panel.addEventListener('touchend', onEnd)
    panel.addEventListener('touchcancel', onEnd)
    return () => {
      panel.removeEventListener('touchstart', onStart)
      panel.removeEventListener('touchmove', onMove)
      panel.removeEventListener('touchend', onEnd)
      panel.removeEventListener('touchcancel', onEnd)
      delete panel.dataset.swipeDismiss
      // zavřeno během animace odjezdu: nechat dojet, pak uklidit
      if (state === 'drag') { clear(); hideIndicator() }
      window.clearTimeout(timer)
      state = 'idle'
    }
  }, [panelRef, open, dir])
}
