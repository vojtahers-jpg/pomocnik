/**
 * Sdílené české texty a pomocné funkce pro skloňování.
 * Texty specifické pro jednu komponentu jsou přímo v ní.
 */

import { ALL_LISTS_ID } from '../types'

/** Názvy vestavěných seznamů (ID zůstávají anglicky kvůli kompatibilitě dat). */
const LIST_LABELS: Record<string, string> = {
  [ALL_LISTS_ID]: 'Všechny',
  personal: 'Osobní',
  work: 'Práce',
  errands: 'Pochůzky',
}

export function listLabel(id: string): string {
  return LIST_LABELS[id] ?? id.charAt(0).toUpperCase() + id.slice(1).replace(/-/g, ' ')
}

/** Výběr tvaru podle čísla: plural(1, 'úkol', 'úkoly', 'úkolů') */
export function plural(n: number, one: string, few: string, many: string): string {
  const abs = Math.abs(n)
  if (abs === 1) return one
  if (abs >= 2 && abs <= 4) return few
  return many
}

export function tasksCount(n: number): string {
  return `${n} ${plural(n, 'úkol', 'úkoly', 'úkolů')}`
}

export const MONTHS = [
  'leden', 'únor', 'březen', 'duben', 'květen', 'červen',
  'červenec', 'srpen', 'září', 'říjen', 'listopad', 'prosinec',
]
export const MONTHS_GENITIVE = [
  'ledna', 'února', 'března', 'dubna', 'května', 'června',
  'července', 'srpna', 'září', 'října', 'listopadu', 'prosince',
]
/** Zkratky dnů od pondělí (český týden začíná pondělím). */
export const DAYS_SHORT_MON = ['Po', 'Út', 'St', 'Čt', 'Pá', 'So', 'Ne']

/** Index sloupce v kalendáři (pondělí = 0) pro Date.getDay(). */
export function mondayIndex(jsDay: number): number {
  return (jsDay + 6) % 7
}

/** Převod chybového kódu Firebase na českou hlášku. */
export function errorMessage(e: { code?: string; message?: string } | null | undefined): string {
  const code = e?.code ?? ''
  if (code.includes('permission-denied')) return 'nemáš oprávnění (zkontroluj pravidla Firestore)'
  if (code.includes('unavailable')) return 'server je nedostupný, změny se uloží po připojení'
  if (code.includes('unauthenticated')) return 'nejsi přihlášený'
  if (code.includes('popup-closed') || code.includes('cancelled')) return 'přihlášení bylo zrušeno'
  if (code.includes('network')) return 'chyba sítě'
  return e?.message || 'neznámá chyba'
}

export const TOAST = {
  added: 'úkol přidán',
  done: '✓ hotovo',
  deleted: 'smazáno',
  snoozed: 'odloženo o hodinu',
  syncError: (msg: string) => `Chyba synchronizace: ${msg}`,
  saveError: (msg: string) => `Uložení selhalo: ${msg}`,
}
