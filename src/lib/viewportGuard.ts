/**
 * Hlídá, aby stránka jako celek nikdy nezůstala odrolovaná.
 *
 * Pomocník roluje jen uvnitř seznamů – dokument sám rolovat nemá. iOS ale
 * v aplikaci přidané na plochu (stavová lišta „black-translucent“) stránku
 * spouští posunutou o výšku stavové lišty (window.scrollY = −62) a podobně
 * ji nechá posunutou po zavření klávesnice. Pak je nahoře prázdný pruh a
 * dotyky na spodní liště (Vše / Dnes / Týden …) i na tlačítku + se míjejí
 * s tím, co je vidět – nic nejde zmáčknout ani posunout.
 *
 * Proto stránku vracíme na 0 při startu, po návratu do aplikace, po změně
 * velikosti a po opuštění textového pole. Když se právě píše, necháme ji být
 * (iOS posouvá stránku, aby pole nezakryla klávesnice).
 */

const isEditing = () => {
  const el = document.activeElement as HTMLElement | null
  if (!el) return false
  return el.isContentEditable || el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT'
}

function reset() {
  if (isEditing()) return
  if (window.scrollY !== 0 || window.scrollX !== 0 || (window.visualViewport?.offsetTop ?? 0) !== 0) {
    window.scrollTo(0, 0)
  }
}

/** Několik pokusů – iOS posunutí nastavuje se zpožděním po načtení / animaci. */
function resetSoon() {
  reset()
  requestAnimationFrame(reset)
  setTimeout(reset, 120)
  setTimeout(reset, 400)
}

export function installViewportGuard(): () => void {
  const onFocusOut = () => setTimeout(resetSoon, 50)
  const onVisible = () => { if (document.visibilityState === 'visible') resetSoon() }
  let scrollTimer = 0
  const onScroll = () => {
    clearTimeout(scrollTimer)
    scrollTimer = window.setTimeout(reset, 150)
  }

  resetSoon()
  window.addEventListener('load', resetSoon)
  window.addEventListener('pageshow', resetSoon)
  window.addEventListener('resize', resetSoon)
  window.addEventListener('orientationchange', resetSoon)
  window.addEventListener('scroll', onScroll, { passive: true })
  window.visualViewport?.addEventListener('resize', onScroll)
  document.addEventListener('visibilitychange', onVisible)
  document.addEventListener('focusout', onFocusOut)

  return () => {
    clearTimeout(scrollTimer)
    window.removeEventListener('load', resetSoon)
    window.removeEventListener('pageshow', resetSoon)
    window.removeEventListener('resize', resetSoon)
    window.removeEventListener('orientationchange', resetSoon)
    window.removeEventListener('scroll', onScroll)
    window.visualViewport?.removeEventListener('resize', onScroll)
    document.removeEventListener('visibilitychange', onVisible)
    document.removeEventListener('focusout', onFocusOut)
  }
}
