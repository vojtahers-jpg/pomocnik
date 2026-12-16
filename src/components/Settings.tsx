import { useState, useEffect, useRef } from 'react'
import type { AppSettings, AppUser } from '../types'
import { BUILTIN_LIST_IDS } from '../types'
import { saveSettings } from '../lib/firestore'
import { listLabel } from '../lib/cs'
import { scheduleTaskNotification } from '../lib/scheduler'
import { useSwipeDismiss } from '../hooks/useSwipeDismiss'
import type { useNotifications } from '../hooks/useNotifications'
import type { useBusiness } from '../hooks/useBusiness'
import type { BusinessSettings } from '../types'
import { DEFAULT_GYM_SETTINGS, EXERCISE_TYPES, EXERCISE_TYPE_LABEL, type GymSettings } from '../features/gym/types'
import { toCsv, monthlyCheckpoints } from '../lib/businessStats'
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
  // Checkpointy výdělku – rozepsané řádky. Ukládají se tlačítkem „Uložit“
  // a pro jistotu i při zavření nastavení (na iPhonu klepnutí mimo pole
  // nemusí pole opustit, takže se na „opuštění pole“ spoléhat nedá).
  type CpDraft = { id: string; amount: string; label: string }
  const toDraft = (): CpDraft[] =>
    monthlyCheckpoints(bizSettings).map((c) => ({ id: c.id, amount: String(c.amount), label: c.label }))
  const [cps, setCps] = useState<CpDraft[]>(toDraft)
  const [cpSaved, setCpSaved] = useState(false)
  const [cpTouched, setCpTouched] = useState(false) // uživatel v řádcích něco změnil
  const newCpId = () => Math.random().toString(36).slice(2, 10)
  const cleanCps = (list: CpDraft[]) => list
    .map((c) => ({ id: c.id === 'target' ? newCpId() : c.id, amount: Number(c.amount) || 0, label: c.label.trim() }))
    .filter((c) => c.amount > 0)
  const cpKey = (list: { amount: number; label: string }[]) =>
    JSON.stringify(list.map((c) => [c.amount, c.label]).sort((a, b) => (a[0] as number) - (b[0] as number) || String(a[1]).localeCompare(String(b[1]))))
  const cpDirty = cpTouched && cpKey(cleanCps(cps)) !== cpKey(monthlyCheckpoints(bizSettings))
  const saveCps = () => {
    const checkpoints = cleanCps(cps)
    saveBiz({ checkpoints, monthlyTarget: Math.max(0, ...checkpoints.map((c) => c.amount)) })
    setCps(checkpoints.length ? checkpoints.map((c) => ({ ...c, amount: String(c.amount) })) : [])
    setCpSaved(true)
    setCpTouched(false)
  }
  const editCp = (id: string, patch: Partial<CpDraft>) => {
    setCps((l) => l.map((c) => (c.id === id ? { ...c, ...patch } : c)))
    setCpSaved(false); setCpTouched(true)
  }
  const removeCp = (id: string) => { setCps((l) => l.filter((c) => c.id !== id)); setCpSaved(false); setCpTouched(true) }
  const addCp = () => { setCps((l) => [...l, { id: newCpId(), amount: '', label: '' }]); setCpSaved(false); setCpTouched(true) }

  // Uložené cíle dorazily / změnily se jinde a tady se nic nerozepsalo → ukázat je
  const savedCpKey = cpKey(monthlyCheckpoints(bizSettings))
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (!cpTouched) setCps(toDraft()) }, [savedCpKey])

  // Při otevření načíst uložené, při zavření uložit rozepsané
  const pendingSave = useRef<() => void>(() => {})
  pendingSave.current = () => { if (cpTouched && cpDirty) saveCps() }
  const wasOpen = useRef(isOpen)
  const panelRef = useRef<HTMLDivElement>(null)
  useSwipeDismiss(panelRef, { open: isOpen, dir: 'right', onClose })
  useEffect(() => {
    if (isOpen && !wasOpen.current) { setCps(toDraft()); setCpSaved(false); setCpTouched(false) }
    if (!isOpen && wasOpen.current) pendingSave.current()
    wasOpen.current = isOpen
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen])

  const saveBiz = async (patch: Partial<BusinessSettings>) => {
    if (!user) return
    try { await saveSettings(user.uid, { business: { ...bizSettings, ...patch } }) }
    catch (e) { console.error('Failed to save business settings', e) }
  }

  const gymSettings: GymSettings = { ...DEFAULT_GYM_SETTINGS, ...settings.gym }
  const recoveryDays = { ...DEFAULT_GYM_SETTINGS.recoveryDays, ...settings.gym?.recoveryDays }
  const saveGym = async (patch: Partial<GymSettings>) => {
    if (!user) return
    try { await saveSettings(user.uid, { gym: { ...gymSettings, ...patch } }) }
    catch (e) { console.error('Failed to save gym settings', e) }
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
      <div className="settings-panel" ref={panelRef}>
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
          <div className="settings-cp">
            <span className="settings-row-label">Cíle výdělku na měsíc</span>
            {cps.map((c) => (
              <div key={c.id} className="settings-cp-row">
                <span className="settings-money">
                  <input
                    className="settings-list-input"
                    inputMode="numeric"
                    placeholder="0"
                    value={c.amount}
                    onChange={(e) => editCp(c.id, { amount: e.target.value.replace(/[^\d]/g, '') })}
                    onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
                    aria-label="Částka v Kč"
                  />
                  Kč
                </span>
                <input
                  className="settings-list-input settings-cp-label"
                  placeholder="Na co, např. Osobní výdaje"
                  value={c.label}
                  maxLength={40}
                  onChange={(e) => editCp(c.id, { label: e.target.value })}
                  onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
                  aria-label="Popis cíle"
                />
                <button className="settings-cp-remove" onClick={() => removeCp(c.id)} aria-label="Odebrat cíl">×</button>
              </div>
            ))}
            <div className="settings-cp-actions">
              <button className="settings-cp-add" onClick={addCp}>+ Přidat cíl</button>
              <button
                className={`settings-cp-save${cpDirty ? ' dirty' : ''}`}
                onClick={saveCps}
                disabled={!cpDirty}
              >
                {cpDirty ? 'Uložit' : cpSaved ? 'Uloženo ✓' : 'Uloženo'}
              </button>
            </div>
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

        {/* Gym */}
        <div className="settings-section">
          <div className="settings-label">Gym</div>
          <div className="settings-row">
            <span className="settings-row-label">Jednotky</span>
            <span className="settings-row-value">kg</span>
          </div>
          <div className="settings-row">
            <span className="settings-row-label">Odpočinek mezi sériemi</span>
            <select
              className="settings-select"
              value={gymSettings.restSec}
              onChange={(e) => saveGym({ restSec: Number(e.target.value) })}
              aria-label="Výchozí délka odpočinku"
            >
              {[30, 45, 60, 75, 90, 120, 150, 180, 240, 300].map((sec) => (
                <option key={sec} value={sec}>{sec < 60 ? `${sec} s` : sec % 60 ? `${Math.floor(sec / 60)} min ${sec % 60} s` : `${sec / 60} min`}</option>
              ))}
            </select>
          </div>
          <div className="settings-row">
            <span className="settings-row-label">„Zvedni váhu“ nad</span>
            <select
              className="settings-select"
              value={gymSettings.raiseThreshold}
              onChange={(e) => saveGym({ raiseThreshold: Number(e.target.value) })}
              aria-label="Práh opakování pro zvednutí váhy"
            >
              {Array.from({ length: 16 }, (_, i) => i + 5).map((n) => (
                <option key={n} value={n}>{n} opakování</option>
              ))}
            </select>
          </div>
          <div className="settings-row settings-row-stack">
            <span className="settings-row-label">Zotavení partií</span>
            <div className="gym-recovery-settings">
              {EXERCISE_TYPES.map((t) => (
                <label key={t}>
                  <span>{EXERCISE_TYPE_LABEL[t]}</span>
                  <select
                    className="settings-select"
                    value={recoveryDays[t]}
                    onChange={(e) => saveGym({ recoveryDays: { ...recoveryDays, [t]: Number(e.target.value) } })}
                    aria-label={`Dny zotavení – ${EXERCISE_TYPE_LABEL[t]}`}
                  >
                    {[0, 1, 2, 3, 4, 5, 6, 7].map((n) => (
                      <option key={n} value={n}>{n === 0 ? 'Bez pauzy' : `${n} ${n === 1 ? 'den' : n < 5 ? 'dny' : 'dní'}`}</option>
                    ))}
                  </select>
                </label>
              ))}
            </div>
          </div>
          <div className="settings-row">
            <span className="settings-row-label">Kalorický cíl</span>
            <input
              type="number"
              inputMode="numeric"
              className="settings-select gym-kcal-input"
              placeholder="kcal"
              defaultValue={gymSettings.calorieGoal ?? ''}
              key={gymSettings.calorieGoal ?? 'none'}
              onBlur={(e) => {
                const n = Math.round(Number(e.target.value))
                saveGym({ calorieGoal: e.target.value && n > 0 ? n : null })
              }}
              aria-label="Denní kalorický cíl v kcal"
            />
          </div>
          <div className="settings-row">
            <span className="settings-row-label">Týdenní vážení</span>
            <select
              className="settings-select"
              value={gymSettings.weighDay ?? 'off'}
              onChange={(e) => saveGym({ weighDay: e.target.value === 'off' ? null : Number(e.target.value) })}
              aria-label="Den týdenní připomínky vážení"
            >
              <option value="off">Vypnuto</option>
              {[1, 2, 3, 4, 5, 6, 0].map((d) => (
                <option key={d} value={d}>{['Neděle', 'Pondělí', 'Úterý', 'Středa', 'Čtvrtek', 'Pátek', 'Sobota'][d]}</option>
              ))}
            </select>
          </div>
          {gymSettings.weighDay != null && (
            <div className="settings-row">
              <span className="settings-row-label">Čas vážení</span>
              <input
                type="time"
                className="settings-select"
                value={gymSettings.weighTime}
                onChange={(e) => e.target.value && saveGym({ weighTime: e.target.value })}
                aria-label="Čas týdenní připomínky vážení"
              />
            </div>
          )}
          <p className="settings-hint">
            Puntíky kalorického cíle zapisuješ v Přehledu Gymu. Zotavení = kolik dní volna dostane partie po tréninku; podle toho Přehled navrhne další trénink. Připomínka vážení přijde jako notifikace a objeví se i v Úkolech; zapsaná váha ji na daný týden odškrtne.
            Když hotová série přesáhne práh, cvik dostane šipku ↑ „zvedni váhu“. Oblíbené rutiny označíš hvězdičkou v záložce Rutiny a budou vždy nahoře.
          </p>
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
