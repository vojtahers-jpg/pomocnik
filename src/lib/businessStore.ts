import {
  collection,
  doc,
  onSnapshot,
  setDoc,
  updateDoc,
  deleteDoc,
  Unsubscribe,
} from 'firebase/firestore'
import { db } from './firebase'

/**
 * Úložiště pro podnikání: zakázky, výdaje a cíle spoření.
 * S Firebase → users/{uid}/{kolekce} (pravidla už pokrývají celý strom uživatele,
 * offline cache řeší Firestore). Bez Firebase (lokální vývoj) → localStorage.
 */
export type BizCollection = 'jobs' | 'expenses' | 'goals' | 'favorites' | 'weekly'
  | 'gymExercises' | 'gymRoutines' | 'gymWorkouts' | 'gymBodyWeights' | 'gymCalories'

type Doc = { id: string; createdAt: number; updatedAt: number }

const localKey = (uid: string, col: BizCollection) => `folio_biz_${col}_${uid}`
const LOCAL_EVENT = 'folio-biz-local'

function clean<T extends object>(obj: T): Partial<T> {
  return Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== undefined)) as Partial<T>
}

function readLocal<T>(uid: string, col: BizCollection): T[] {
  try { return JSON.parse(localStorage.getItem(localKey(uid, col)) || '[]') } catch { return [] }
}

function writeLocal<T>(uid: string, col: BizCollection, items: T[]) {
  localStorage.setItem(localKey(uid, col), JSON.stringify(items))
  window.dispatchEvent(new CustomEvent(LOCAL_EVENT, { detail: col }))
}

export function subscribeBiz<T extends Doc>(
  uid: string,
  col: BizCollection,
  callback: (items: T[]) => void,
  onError?: (err: unknown) => void,
): Unsubscribe {
  if (!db) {
    const emit = () => callback(readLocal<T>(uid, col))
    emit()
    const onLocal = (e: Event) => { if ((e as CustomEvent).detail === col) emit() }
    window.addEventListener(LOCAL_EVENT, onLocal)
    return () => window.removeEventListener(LOCAL_EVENT, onLocal)
  }
  return onSnapshot(
    collection(db, 'users', uid, col),
    (snap) => callback(snap.docs.map((d) => ({ ...(d.data() as object), id: d.id }) as T)),
    (err) => { console.error(`Firestore ${col} subscription error:`, err); onError?.(err) },
  )
}

export async function createBiz<T extends Doc>(uid: string, col: BizCollection, data: Omit<T, 'id' | 'createdAt' | 'updatedAt'>): Promise<string> {
  const now = Date.now()
  if (!db) {
    const id = `l_${now.toString(36)}_${Math.random().toString(36).slice(2, 7)}`
    writeLocal(uid, col, [...readLocal<T>(uid, col), { ...data, id, createdAt: now, updatedAt: now }])
    return id
  }
  const ref = doc(collection(db, 'users', uid, col))
  // Zápis neblokujeme na server (offline cache to doručí později)
  setDoc(ref, clean({ ...data, createdAt: now, updatedAt: now })).catch((e) => console.error(e))
  return ref.id
}

/** Zápis s pevným id (např. výchozí šablony) – opakovaný zápis nevytvoří duplikát. */
export async function setBiz<T extends Doc>(uid: string, col: BizCollection, id: string, data: Omit<T, 'id' | 'createdAt' | 'updatedAt'>, at = Date.now()): Promise<void> {
  const now = at
  if (!db) {
    writeLocal(uid, col, [...readLocal<T>(uid, col).filter((x) => x.id !== id), { ...data, id, createdAt: now, updatedAt: now }])
    return
  }
  setDoc(doc(db, 'users', uid, col, id), clean({ ...data, createdAt: now, updatedAt: now })).catch((e) => console.error(e))
}

export async function updateBiz<T extends Doc>(uid: string, col: BizCollection, id: string, patch: Partial<T>): Promise<void> {
  const now = Date.now()
  if (!db) {
    writeLocal(uid, col, readLocal<T>(uid, col).map((x) => (x.id === id ? { ...x, ...patch, updatedAt: now } : x)))
    return
  }
  // null = smazat hodnotu; Firestore null uloží, undefined vyhodíme
  await updateDoc(doc(db, 'users', uid, col, id), clean({ ...patch, updatedAt: now }) as Record<string, unknown>)
}

export async function deleteBiz(uid: string, col: BizCollection, id: string): Promise<void> {
  if (!db) {
    writeLocal(uid, col, readLocal<Doc>(uid, col).filter((x) => x.id !== id))
    return
  }
  await deleteDoc(doc(db, 'users', uid, col, id))
}
