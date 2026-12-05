import { useState, useEffect } from 'react'
import type { AppSettings, AppUser } from '../types'
import { BUILTIN_LIST_IDS } from '../types'
import { saveSettings } from '../lib/firestore'
import { listLabel } from '../lib/cs'
import { scheduleTaskNotification } from '../lib/scheduler'
import type { useNotifications } from '../hooks/useNotifications'
import type { useBusiness } from '../hooks/useBusiness'
import type { BusinessSettings } from '../types'
import { toCsv } from '../lib/businessStats'
import { JOB_STATUS_LABEL, EXPENSE_CATEGORY_LABEL } from '../lib/money'

/** Uloží CSV: na iPhonu přes nabídku Sdílet (uložit do Souborů, poslat účetní), jinde stažením. */
async function shareCsv(name: string, csv: string) {
  const file = new File([csv], name, { type: 'text/csv' })
  const nav = navigator as Navigator & { canShare?: (d: { files: File[] }) => boolean }
  if (nav.canShare?.({ files: [file] })) {
    try { await nav.share({ files: [file], title: name }); return } catch { /* zrušeno → stáhnout */ }
  }
  const url = URL.createObjectURL(file)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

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
  biz: ReturnType<typeof useBusiness>
  bizSettings: BusinessSettings
}

export function Settings({ isOpen, onClose, user, settings, onSignInWithGoogle, onSignOut, onThemeChange, push, biz, bizSettings }: Props) {
  const [target, setTarget] = useState(bizSettings.monthlyTarget ? String(bizSettings.monthlyTarget) : '')
  useEffect(() => { setTarget(bizSettings.monthlyTarget ? String(bizSettings.monthlyTarget) : '') }, [bizSettings.monthlyTarget])

  const saveBiz = async (patch: Partial<BusinessSettings>) => {
    if (!user) return
    try { await saveSettings(user.uid, { business: { ...bizSettings, ...patch } }) }
    catch (e) { console.error('Failed to save business settings', e) }
  }

  const exportCsv = (range: 'month' | 'year' | 'all') => {
    const now = new Date()
    const from = range === 'month' ? new Date(now.getFullYear(), now.getMonth(), 1).getTime()
      : range === 'year' ? new Date(now.getFullYear(), 0, 1).getTime() : 0
    const to = range === 'month' ? new Date(now.getFullYear(), now.getMonth() + 1, 1).getTime()
      : range === 'year' ? new Date(now.getFullYear() + 1, 0, 1).getTime() : Infinity
    const csv = toCsv(biz.jobs, biz.expenses, from, to, { status: JOB_STATUS_LABEL, category: EXPENSE_CATEGORY_LABEL })
    const suffix = range === 'month' ? `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
      : range === 'year' ? String(now.getFullYear()) : 'vse'
    shareCsv(`podnikani-${suffix}.csv`, csv)
  }

  const [testState, setTestState] = useState<'idle' | 'sending' | 'sent'>('idle')
  const sendTest = () => {
    setTestState('sending')
    scheduleTaskNotification(`test-${Date.now()}`, 'Zkušební připomínka z Pomocníka', Date.now() + 2 * 60_000)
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
              <div style={{ marginTop: 6, fontSize: 13, color: 'var(--text-dim)', lineHeight: 1.5 }}>
                Přesměruje na Google. Úkoly se pak synchronizují mezi zařízeními.
              </div>
            </div>
          ) : (
            <div>
              <div className="settings-row">
                <span className="settings-row-label">{user?.email || 'Účet Google'}</span>
                <span style={{ fontSize: 13, color: 'var(--success)' }}>● synchronizováno</span>
              </div>
              <div style={{ marginTop: 10 }}>
                <button
                  className="settings-btn"
                  style={{ color: 'var(--danger)' }}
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

        {/* Business */}
        <div className="settings-section">
          <div className="settings-label">Podnikání</div>
          <div className="settings-row">
            <span className="settings-row-label">Rezerva na daně</span>
            <select
              className="settings-select"
              value={bizSettings.taxPercent}
              onChange={(e) => saveBiz({ taxPercent: Number(e.target.value) })}
            >
              {[0, 10, 15, 20, 25, 30, 40].map((p) => (
                <option key={p} value={p}>{p === 0 ? 'vypnuto' : `${p} %`}</option>
              ))}
            </select>
          </div>
          <div className="settings-row">
            <span className="settings-row-label">Měsíční cíl výdělku</span>
            <span className="settings-money">
              <input
                className="settings-list-input"
                inputMode="numeric"
                placeholder="0"
                value={target}
                onChange={(e) => setTarget(e.target.value.replace(/[^\d]/g, ''))}
                onBlur={() => saveBiz({ monthlyTarget: Number(target) || 0 })}
                onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
                aria-label="Měsíční cíl výdělku v Kč"
              />
              Kč
            </span>
          </div>
          <div className="settings-row">
            <span className="settings-row-label">Odkládat ze zakázek</span>
            <select
              className="settings-select"
              value={bizSettings.autoSavePercent}
              onChange={(e) => saveBiz({ autoSavePercent: Number(e.target.value) })}
            >
              {[0, 5, 10, 15, 20, 25, 30].map((p) => (
                <option key={p} value={p}>{p === 0 ? 'nic' : `${p} %`}</option>
              ))}
            </select>
          </div>
          {bizSettings.autoSavePercent > 0 && biz.goals.length > 1 && (
            <div className="settings-row">
              <span className="settings-row-label">Na cíl</span>
              <select
                className="settings-select"
                value={bizSettings.autoSaveGoalId ?? biz.goals[0].id}
                onChange={(e) => saveBiz({ autoSaveGoalId: e.target.value })}
              >
                {biz.goals.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
              </select>
            </div>
          )}
          <div className="settings-hint">
            {bizSettings.autoSavePercent > 0
              ? biz.goals.length
                ? `Když označíš zakázku jako zaplacenou, ${bizSettings.autoSavePercent} % se samo vloží na cíl.`
                : 'Nejdřív si v Cílech vytvoř cíl spoření.'
              : 'Částky jsou bez DPH. Rezerva na daně se odečítá ze zisku v přehledu.'}
          </div>
          <div className="settings-label" style={{ marginTop: 14 }}>Export pro účetní (CSV)</div>
          <div className="segmented settings-export">
            <button className="segmented-btn" onClick={() => exportCsv('month')}>Tento měsíc</button>
            <button className="segmented-btn" onClick={() => exportCsv('year')}>Letos</button>
            <button className="segmented-btn" onClick={() => exportCsv('all')}>Vše</button>
          </div>
        </div>

        {/* Notifications */}
        <div className="settings-section">
          <div className="settings-label">Připomínky</div>
          <div className="settings-row">
            <span className="settings-row-label">Push notifikace</span>
            {push.support === 'ios-needs-home-screen' ? (
              <span style={{ fontSize: 13, color: 'var(--text-muted)' }}>jen z ikony na ploše</span>
            ) : push.support !== 'supported' ? (
              <span style={{ fontSize: 13, color: 'var(--text-muted)' }}>nepodporováno</span>
            ) : push.permission === 'granted' ? (
              <span style={{ fontSize: 13, color: 'var(--success)' }}>zapnuto</span>
            ) : push.permission === 'denied' ? (
              <span style={{ fontSize: 13, color: 'var(--danger)' }}>zakázáno v systému</span>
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
                <span style={{ fontSize: 13, color: push.workerConfigured && push.fcmToken ? 'var(--success)' : 'var(--danger)' }}>
                  {!push.workerConfigured ? 'chybí Worker' : push.fcmToken ? 'připraveno' : 'čekám na token'}
                </span>
              </div>
              {push.error && (
                <div className="settings-hint" style={{ color: 'var(--danger)' }}>{push.error}</div>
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
            <span className="settings-row-label">Pomocník</span>
            <span className="settings-row-value">v0.4.0</span>
          </div>
          <div className="settings-hint">
            Osobní správce úkolů a přehled podnikání. Funguje i offline.<br/>Bez reklam, bez sledování.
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
