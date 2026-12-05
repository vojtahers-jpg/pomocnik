import { useState, useEffect, useCallback } from 'react'
import { getToken } from 'firebase/messaging'
import { getMessagingInstance } from '../lib/firebase'
import { saveSettings } from '../lib/firestore'
import { setWorkerConfig } from '../lib/scheduler'

const VAPID_KEY = import.meta.env.VITE_FIREBASE_VAPID_KEY
const WORKER_URL = import.meta.env.VITE_WORKER_URL ?? ''
const WORKER_API_KEY = import.meta.env.VITE_WORKER_API_KEY ?? ''

export type PushSupport =
  | 'supported'
  | 'ios-needs-home-screen' // iOS v Safari: push funguje jen z ikony na ploše
  | 'ios-too-old' // iOS < 16.4
  | 'unsupported'

function isIOS(): boolean {
  const ua = navigator.userAgent
  return /iPad|iPhone|iPod/.test(ua) || (ua.includes('Macintosh') && navigator.maxTouchPoints > 1)
}

function isStandalone(): boolean {
  return (
    window.matchMedia?.('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  )
}

export function detectPushSupport(): PushSupport {
  const hasApi = typeof Notification !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window
  if (isIOS()) {
    if (!isStandalone()) return 'ios-needs-home-screen'
    if (!hasApi) return 'ios-too-old'
    return 'supported'
  }
  return hasApi ? 'supported' : 'unsupported'
}

/**
 * Oprávnění k notifikacím + FCM token pro Cloudflare Worker.
 *
 * iOS (16.4+) povolí notifikace jen u PWA přidané na plochu a žádost
 * o oprávnění musí přijít z klepnutí uživatele — proto `requestPermission`
 * volejte jen z obsluhy kliknutí, nikdy z useEffect.
 */
export function useNotifications(uid: string | null) {
  const [support] = useState<PushSupport>(() => detectPushSupport())
  const [permission, setPermission] = useState<NotificationPermission>(
    typeof Notification !== 'undefined' ? Notification.permission : 'default'
  )
  const [fcmToken, setFcmToken] = useState<string>('')
  const [error, setError] = useState<string | null>(null)

  const obtainToken = useCallback(async () => {
    try {
      const messaging = await getMessagingInstance()
      if (!messaging) {
        setError('Firebase Messaging není v tomto prohlížeči podporováno nebo chybí konfigurace')
        return
      }
      if (!VAPID_KEY) {
        setError('Chybí VAPID klíč (VITE_FIREBASE_VAPID_KEY)')
        return
      }
      // FCM musí použít náš service worker (app běží v podsložce, ne v kořeni webu)
      const swReg = await navigator.serviceWorker.ready
      const token = await getToken(messaging, { vapidKey: VAPID_KEY, serviceWorkerRegistration: swReg })
      setFcmToken(token)
      setError(null)
      setWorkerConfig(WORKER_URL, WORKER_API_KEY, token)
      if (uid) await saveSettings(uid, { fcmToken: token })
    } catch (e) {
      console.warn('FCM token error', e)
      setError('Nepodařilo se získat token pro push notifikace')
    }
  }, [uid])

  // Oprávnění už bylo dříve uděleno → token získáme hned po startu
  useEffect(() => {
    if (support !== 'supported') return
    if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return
    void obtainToken()
  }, [support, obtainToken])

  /** Volat jen z klepnutí. Pokud už bylo zakázáno, prohlížeč dialog neukáže a vrátí rovnou 'denied'. */
  const requestPermission = useCallback(async (): Promise<NotificationPermission> => {
    if (typeof Notification === 'undefined') return 'denied'
    const result = await Notification.requestPermission()
    setPermission(result)
    if (result === 'granted') await obtainToken()
    return result
  }, [obtainToken])

  return {
    support,
    permission,
    fcmToken,
    error,
    workerConfigured: Boolean(WORKER_URL && WORKER_API_KEY),
    requestPermission,
  }
}
