import { useRef, useState } from 'react'
import { useSectionSwipe } from '../../hooks/useSectionSwipe'
import { EmptyState } from '../../components/business/shared'
import type { GymSettings } from './types'
import { useGym } from './useGym'
import { GymTabBar, GYM_TAB_ORDER, type GymTab } from './GymTabBar'

const TAB_KEY = 'folio_gym_tab'

interface Props {
  uid: string | null
  settingsLoaded: boolean
  settings: GymSettings
  toast: (msg: string) => void
}

export function GymMode({ uid, settingsLoaded, settings, toast }: Props) {
  const [tab, setTabState] = useState<GymTab>(() => (localStorage.getItem(TAB_KEY) as GymTab) || 'overview')
  const setTab = (t: GymTab) => { setTabState(t); localStorage.setItem(TAB_KEY, t) }
  const paneRef = useRef<HTMLDivElement>(null)
  const [swipeDir, viewRef] = useSectionSwipe(paneRef, GYM_TAB_ORDER, tab, setTab)

  const gym = useGym(uid, settings, settingsLoaded, (msg) => toast(`⚠️ ${msg}`))

  return (
    <>
      <div ref={viewRef} className="biz-view gym-view">
        <div key={tab} ref={paneRef} className={`section-pane${swipeDir ? ` enter-${swipeDir}` : ''}`}>
          <div className="biz-scroll">
            {tab === 'overview' && <EmptyState title="Gym" text="Tady bude přehled tréninků." />}
            {tab === 'routines' && <EmptyState title="Rutiny" text={`${gym.routines.length} rutin`} />}
            {tab === 'exercises' && <EmptyState title="Cviky" text={`${gym.exercises.length} cviků v knihovně`} />}
          </div>
        </div>
      </div>
      <GymTabBar active={tab} onChange={setTab} />
    </>
  )
}
