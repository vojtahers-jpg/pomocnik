import { useState, useEffect } from 'react'
import type { AppSettings, AppUser } from '../types'
import { BUILTIN_LIST_IDS } from '../types'
import { saveSettings } from '../lib/firestore'
import { listLabel } from '../lib/cs'
import { scheduleTaskNotification } from '../lib/scheduler'
import type { useNotifications } from '../hooks/useNotifications'

const DEFAULT_ACTIVE_LISTS = [...BUILTIN_LIST_IDS]

interface Props {
  isOpen: boolean
  onClose: () => void
  user: AppUser | null
  settings: AppSettings
  onSignInWithGoogle: () => void
  onSignOut: () => void
  onThemeChange: (theme: AppSettings['theme']) => void
  push: ReturnType<typeof useNotifications>
}

export function Settings({ isOpen, onClose, user, settings, onSignInWithGoogle, onSignOut, onThemeChange, push }: Props) {
  const [testState, setTestState] = useState<'idle' | 'sending' | 'sent'>('idle')
  const sendTest = () => {
    setTestState('sending')
    scheduleTaskNotification(`test-${Date.now()}`, 'Zkušební připomínka z Folia', Date.now() + 2 * 60_000)
    setTestState('sent')
    setTimeout(() => setTestState('idle'), 10_000)
  }
  const [reminderTime, setReminderTime] = useState(settings.reminderLeadTime ?? 15)
  const [activeLists, setActiveLists]   = useState<string[]>(settings.activeLists ?? DEFAULT_ACTIVE_LISTS)
  const [newListName, setNewListName]   = useState('')

  useEffect(() => { setReminderTime(settings.reminderLeadTime ?? 15) }, [settings.reminderLeadTime])
  useEffect(() => { setActiveLists(settings.activeLists ?? DEFAULT_ACTIVE_LISTS) }, [settings.activeLists])

  const handleReminderChange = async (mins: number) => {
    setReminderTime(mins)
    if (!user) return
    try { await saveSettings(user.uid, { reminderLeadTime: mins }) }
    catch (e) { console.error('Failed to save reminder setting', e) }
  }

  const saveActiveLists = async (lists: string[]) => {
    setActiveLists(lists)
    if (!user) return
    try { await saveSettings(user.uid, { activeLists: lists }) }
    catch (e) { console.error('Failed to save lists', e) }
  }

  const handleRemoveList = (id: string) => {
    saveActiveLists(activeLists.filter((l) => l !== id))
  }

  const handleAddList = () => {
    const name = newListName.trim().toLowerCase().replace(/\s+/g, '-')
    if (!name || activeLists.includes(name)) return
    setNewListName('')
    saveActiveLists([...activeLists, name])
  }

  return (
    <div className={`settings-overlay${isOpen ? ' open' : ''}`} onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="settings-panel">
        <div className="settings-title">Nastavení</div>

        {/* Account */}
        <div className="settings-section">
          <div className="settings-label">Účet</div>
          {user?.isAnonymous !== false ? (
            <div>
              <div className="settings-row">
                <span className="settings-row-label">Přihlášen jako host</span>
                <span className="settings-row-value">#{user?.uid?.slice(-4) ?? '…'}</span>
              </div>
              <div style={{ marginTop: 10 }}>
                <button className="settings-btn" onClick={onSignInWithGoogle}>
                  Přihlásit přes Google →
                </button>
              </div>
              <div style={{ marginTop: 6, fontSize: 11, color: 'var(--text-dim)', lineHeight: 1.5 }}>
                Přesměruje na Google. Úkoly se pak synchronizují mezi zařízeními.
              </div>
            </div>
          ) : (
            <div>
              <div className="settings-row">
                <span className="settings-row-label">{user?.email || 'Účet Google'}</span>
                <span style={{ fontSize: 11, color: 'var(--success)' }}>● synchronizováno</span>
              </div>
              <div style={{ marginTop: 10 }}>
                <button
                  className="settings-btn"
                  style={{ color: '#e07070', borderColor: 'rgba(220,80,80,0.3)' }}
                  onClick={() => { onSignOut(); onClose() }}
                >
                  Odhlásit se
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Lists */}
        <div className="settings-section">
          <div className="settings-label">Seznamy</div>
          <div className="settings-lists">
            {activeLists.map((id) => (
              <div key={id} className="settings-list-row">
                <span className="settings-list-name">{listLabel(id)}</span>
                <button
                  className="settings-list-remove"
                  onClick={() => handleRemoveList(id)}
                  title={`Odebrat ${listLabel(id)}`}
                >
                  ✕
                </button>
              </div>
            ))}
          </div>
          <div className="settings-list-add">
            <input
              className="settings-list-input"
              placeholder="Název nového seznamu…"
              value={newListName}
              onChange={(e) => setNewListName(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleAddList()}
              maxLength={24}
            />
            <button className="settings-btn" style={{ width: 'auto', padding: '5px 14px' }} onClick={handleAddList}>
              + Přidat
            </button>
          </div>
        </div>

        {/* Appearance */}
        <div className="settings-section">
          <div className="settings-label">Vzhled</div>
          <div className="settings-row">
            <span className="settings-row-label">Motiv</span>
            <div className="segmented" role="radiogroup" aria-label="Motiv">
              {([['system', 'Systém'], ['light', 'Světlý'], ['dark', 'Tmavý']] as const).map(([value, label]) => (
                <button
                  key={value}
                  role="radio"
                  aria-checked={(settings.theme ?? 'system') === value}
                  className={`segmented-btn${(settings.theme ?? 'system') === value ? ' active' : ''}`}
                  onClick={() => onThemeChange(value)}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Notifications */}
        <div className="settings-section">
          <div className="settings-label">Připomínky</div>
          <div className="settings-row">
            <span className="settings-row-label">Push notifikace</span>
            {push.support === 'ios-needs-home-screen' ? (
              <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>jen z ikony na ploše</span>
            ) : push.support !== 'supported' ? (
              <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>nepodporováno</span>
            ) : push.permission === 'granted' ? (
              <span style={{ fontSize: 11, color: 'var(--success)' }}>zapnuto</span>
            ) : push.permission === 'denied' ? (
              <span style={{ fontSize: 11, color: '#b25050' }}>zakázáno v systému</span>
            ) : (
              <button className="settings-btn" style={{ width: 'auto' }} onClick={push.requestPermission}>
                Zapnout
              </button>
            )}
          </div>
          {push.permission === 'granted' && (
            <>
              <div className="settings-row">
                <span className="settings-row-label">Doručení při zavřené appce</span>
                <span style={{ fontSize: 11, color: push.workerConfigured && push.fcmToken ? 'var(--success)' : '#b25050' }}>
                  {!push.workerConfigured ? 'chybí Worker' : push.fcmToken ? 'připraveno' : 'čekám na token'}
                </span>
              </div>
              {push.error && (
                <div className="settings-hint" style={{ color: '#b25050' }}>{push.error}</div>
              )}
              <button
                className="settings-btn"
                style={{ marginTop: 8 }}
                disabled={testState === 'sending'}
                onClick={sendTest}
              >
                {testState === 'sent' ? 'Naplánováno – zavři appku a počkej' : 'Zkušební připomínka za 2 minuty'}
              </button>
              <div className="settings-hint">
                Po klepnutí appku zavři (přejeď ji pryč). Do 2–4 minut by měla dorazit notifikace přes server.
                Když dorazí, připomínky fungují i při zavřené appce.
              </div>
            </>
          )}
          <div className="settings-row">
            <span className="settings-row-label">Výchozí připomenutí</span>
            <select
              className="settings-select"
              value={reminderTime}
              onChange={(e) => handleReminderChange(Number(e.target.value))}
            >
              <option value={5}>5 min předem</option>
              <option value={15}>15 min předem</option>
              <option value={30}>30 min předem</option>
              <option value={60}>1 hodinu předem</option>
              <option value={1440}>1 den předem</option>
            </select>
          </div>
        </div>

        {/* About */}
        <div className="settings-section">
          <div className="settings-label">O aplikaci</div>
          <div className="settings-row">
            <span className="settings-row-label">Folio</span>
            <span className="settings-row-value">v0.3.0</span>
          </div>
          <div className="settings-hint">
            Osobní správce úkolů. Funguje i offline.<br/>Bez reklam, bez sledování.
          </div>
          <div className="settings-signature">
            <span className="app-logo">VH<span className="logo-dot">.</span></span>
            <span>Vojtěch Herš</span>
          </div>
        </div>
      </div>
    </div>
  )
}
