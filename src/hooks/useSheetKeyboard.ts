import { useEffect, useLayoutEffect, type RefObject } from 'react'

/**
 * Spodní panel nad klávesnicí (hlavně iOS Safari / PWA z plochy).
 *
 * iOS při otevření klávesnice nezmenší stránku, ale „odroluje“ ji nahoru,
 * takže hlavička i pole, do kterého píšeš, zmizí pod stavovou lištou.
 * Dokud je panel otevřený:
 *  - stránka se nesmí rolovat (třída `sheet-open` na <html>, viz index.css),
 *  - každé posunutí stránky vrátíme na 0,
 *  - panel dostane polohu a výšku podle window.visualViewport:
 *      --sheet-kb   výška klávesnice (o kolik zvednout spodek panelu)
 *      --sheet-vvh  výška viditelné části nad klávesnicí (strop pro výšku panelu)
 */
export function useSheetKeyboard(open: boolean) {
  useEffect(() => {
    if (!open) return
    const root = document.documentElement
    const vv = window.visualViewport

    const update = () => {
      if (window.scrollY !== 0) window.scrollTo(0, 0)
      const height = vv?.height ?? window.innerHeight
      const top = vv?.offsetTop ?? 0
      const kb = Math.max(0, window.innerHeight - height - top)
      root.style.setProperty('--sheet-kb', `${Math.round(kb)}px`)
      root.style.setProperty('--sheet-vvh', `${Math.round(height)}px`)
    }

    root.classList.add('sheet-open')
    update()
    vv?.addEventListener('resize', update)
    vv?.addEventListener('scroll', update)
    window.addEventListener('scroll', update)

    return () => {
      vv?.removeEventListener('resize', update)
      vv?.removeEventListener('scroll', update)
      window.removeEventListener('scroll', update)
      root.classList.remove('sheet-open')
      root.style.removeProperty('--sheet-kb')
      root.style.removeProperty('--sheet-vvh')
    }
  }, [open])
}

/**
 * Po otevření zamkne výšku panelu na tu, kterou měl při otevření.
 * Když pak při psaní něco přibude nebo zmizí (rozpoznaný termín, odhad, delší poznámka),
 * panel se nezvětší ani nezmenší – horní okraj i pole pro text zůstanou na místě
 * a obsah roluje uvnitř (.sheet-body). Strop výšky dál hlídá max-height v CSS (klávesnice).
 * `key` – změna znovu změří (např. po naplnění formuláře při úpravě).
 */
export function useLockedSheetHeight(ref: RefObject<HTMLElement>, open: boolean, key?: unknown) {
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    el.style.height = ''
    if (open) el.style.height = `${el.offsetHeight}px`
  }, [ref, open, key])
}
