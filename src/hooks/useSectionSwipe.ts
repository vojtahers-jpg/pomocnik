import { useEffect, useRef, useState, type RefObject } from 'react'

/**
 * Swipování mezi sekcemi (spodní záložky) vodorovným tahem prstu.
 *
 * - Gesto poslouchá na prvku, kterému dáš vrácený `areaRef` (celá obrazovka sekce), obsah v `paneRef`
 *   během tahu lehce jede s prstem.
 * - Tah, který začne na prvku s vlastním vodorovným gestem (řádek úkolu,
 *   vodorovně rolované čipy, pole formuláře…), se ignoruje.
 * - Vrací směr poslední změny ('left' | 'right'), podle kterého nová sekce
 *   přijede ze správné strany – i při klepnutí na záložku.
 */

const IGNORE = [
  '.task-item-wrapper',   // řádek úkolu: swipe = hotovo / smazat
  '.list-tabs-scroll',    // čipy seznamů se rolují do strany
  '.biz-chips',
  '.biz-bars',
  '.filter-bar',          // tab bar má vlastní swipe
  'input', 'textarea', 'select',
  '.add-task-panel',
  '[data-no-swipe]',
  '[data-swipe-dismiss]', // okna, která se zavírají tahem (useSwipeDismiss)
  '.settings-overlay', '.history-overlay', '.note-editor-overlay', '.dtp-backdrop',
].join(',')

const START = 12        // px, než rozhodneme směr
const COMMIT = 70       // px, kdy se sekce přepne
const FLICK = 0.45      // px/ms – rychlé švihnutí stačí i kratší

export type SwipeDir = 'left' | 'right' | null

export function useSectionSwipe<T extends string>(
  paneRef: RefObject<HTMLElement>,
  order: readonly T[],
  active: T,
  onChange: (next: T) => void,
  enabled = true,
): [SwipeDir, (el: HTMLElement | null) => void] {
  // Callback ref: gesto se navěsí, i když se prvek objeví až později (po načtení)
  const [area, setArea] = useState<HTMLElement | null>(null)

  // Směr animace podle změny pořadí (funguje pro swipe i klepnutí na záložku)
  const track = useRef<{ prev: T; dir: SwipeDir }>({ prev: active, dir: null })
  if (track.current.prev !== active) {
    track.current.dir = order.indexOf(active) > order.indexOf(track.current.prev) ? 'left' : 'right'
    track.current.prev = active
  }

  // Aktuální hodnoty pro posluchače bez opětovného navěšování
  const live = useRef({ order, active, onChange })
  live.current = { order, active, onChange }

  useEffect(() => {
    if (!area || !enabled) return

    let x0 = 0, y0 = 0, t0 = 0
    let state: 'idle' | 'pending' | 'swipe' | 'scroll' = 'idle'
    let dx = 0

    const pane = () => paneRef.current
    const setShift = (px: number, animate: boolean) => {
      const el = pane()
      if (!el) return
      // posun přes `left`, ne transform/opacity – jinak iOS zablokuje posouvání seznamu
      el.style.transition = animate ? 'left 220ms var(--ease-out)' : 'none'
      el.style.left = px ? `${px}px` : ''
    }

    const onStart = (e: TouchEvent) => {
      if (e.touches.length !== 1) { state = 'idle'; return }
      const target = e.target as Element | null
      if (target?.closest(IGNORE) || document.documentElement.classList.contains('sheet-open')) { state = 'idle'; return }
      x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; t0 = performance.now()
      dx = 0
      state = 'pending'
    }

    const onMove = (e: TouchEvent) => {
      if (state === 'idle' || state === 'scroll') return
      const mx = e.touches[0].clientX - x0
      const my = e.touches[0].clientY - y0
      if (state === 'pending') {
        if (Math.abs(mx) < START && Math.abs(my) < START) return
        state = Math.abs(mx) > Math.abs(my) * 1.3 ? 'swipe' : 'scroll'
        if (state === 'scroll') return
      }
      const { order, active } = live.current
      const i = order.indexOf(active)
      const atEdge = (mx > 0 && i === 0) || (mx < 0 && i === order.length - 1)
      dx = mx
      // Tah s odporem; na kraji (první/poslední sekce) ještě víc
      setShift(mx * (atEdge ? 0.12 : 0.35), false)
    }

    const onEnd = () => {
      if (state !== 'swipe') { state = 'idle'; return }
      state = 'idle'
      const { order, active, onChange } = live.current
      const i = order.indexOf(active)
      const speed = Math.abs(dx) / Math.max(1, performance.now() - t0)
      const go = Math.abs(dx) > COMMIT || (Math.abs(dx) > 30 && speed > FLICK)
      const next = dx < 0 ? i + 1 : i - 1
      if (go && next >= 0 && next < order.length) {
        // Nová sekce se vykreslí s příjezdovou animací – posun jen vynulujeme
        setShift(0, false)
        onChange(order[next])
        navigator.vibrate?.(8)
      } else {
        setShift(0, true)
      }
    }

    area.addEventListener('touchstart', onStart, { passive: true })
    area.addEventListener('touchmove', onMove, { passive: true })
    area.addEventListener('touchend', onEnd)
    area.addEventListener('touchcancel', onEnd)
    return () => {
      area.removeEventListener('touchstart', onStart)
      area.removeEventListener('touchmove', onMove)
      area.removeEventListener('touchend', onEnd)
      area.removeEventListener('touchcancel', onEnd)
      setShift(0, false)
    }
  }, [area, paneRef, enabled])

  return [track.current.dir, setArea]
}
