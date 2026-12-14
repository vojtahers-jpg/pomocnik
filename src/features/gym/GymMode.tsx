import { useRef, useState } from 'react'
import { useSectionSwipe } from '../../hooks/useSectionSwipe'
import { EmptyState } from '../../components/business/shared'
import type { Exercise, GymSettings, Routine } from './types'
import { useGym } from './useGym'
import { GymTabBar, GYM_TAB_ORDER, type GymTab } from './GymTabBar'
import { ExerciseLibrary } from './ExerciseLibrary'
import { ExerciseSheet } from './ExerciseSheet'
import { RoutinesList } from './RoutinesList'
import { RoutineSheet } from './RoutineSheet'

const TAB_KEY = 'folio_gym_tab'

interface Props {
  uid: string | null
  settingsLoaded: boolean
  settings: GymSettings
  toast: (msg: string) => void
}

type Sheet =
  | { kind: 'none' }
  | { kind: 'routine'; routine: Routine | null }
  | { kind: 'exercise'; exercise: Exercise | null }

export function GymMode({ uid, settingsLoaded, settings, toast }: Props) {
  const [tab, setTabState] = useState<GymTab>(() => (localStorage.getItem(TAB_KEY) as GymTab) || 'overview')
  const setTab = (t: GymTab) => { setTabState(t); localStorage.setItem(TAB_KEY, t) }
  const paneRef = useRef<HTMLDivElement>(null)
  const [swipeDir, viewRef] = useSectionSwipe(paneRef, GYM_TAB_ORDER, tab, setTab)

  const gym = useGym(uid, settings, settingsLoaded, (msg) => toast(`⚠️ ${msg}`))

  // Panely: obsah zůstává i při zavírání (animace odjezdu), mění se jen `open`
  const [sheet, setSheet] = useState<Sheet>({ kind: 'none' })
  const [sheetOpen, setSheetOpen] = useState(false)
  const openSheet = (s: Sheet) => { setSheet(s); setSheetOpen(true) }
  const closeSheet = () => setSheetOpen(false)

  const startRoutine = (r: Routine) => toast(`Trénink „${r.name}“ – brzy`)

  const openAdd = () => {
    if (tab === 'exercises') openSheet({ kind: 'exercise', exercise: null })
    else openSheet({ kind: 'routine', routine: null })
  }
  const fabLabel = tab === 'exercises' ? 'Přidat cvik' : 'Nová rutina'

  return (
    <>
      <div ref={viewRef} className="biz-view gym-view">
        <div key={tab} ref={paneRef} className={`section-pane${swipeDir ? ` enter-${swipeDir}` : ''}`}>
          {tab === 'overview' && <div className="biz-scroll"><EmptyState title="Gym" text="Tady bude přehled tréninků." /></div>}
          {tab === 'routines' && (
            <RoutinesList
              routines={gym.routines}
              exerciseById={gym.exerciseById}
              onEdit={(routine) => openSheet({ kind: 'routine', routine })}
              onStart={startRoutine}
              onToggleFavorite={(r) => gym.patchRoutine(r.id, { favorite: !r.favorite })}
            />
          )}
          {tab === 'exercises' && (
            <ExerciseLibrary
              exercises={gym.exercises}
              onOpen={(e) => { if (e.custom) openSheet({ kind: 'exercise', exercise: e }) }}
            />
          )}
        </div>
      </div>

      <GymTabBar active={tab} onChange={setTab} />

      <button className={`add-task-fab${sheetOpen ? ' open' : ''}`} onClick={openAdd} aria-label={fabLabel}>+</button>

      <div className={`sheet-backdrop${sheetOpen ? ' open' : ''}`} onClick={closeSheet} aria-hidden="true" />

      <RoutineSheet
        open={sheetOpen && sheet.kind === 'routine'}
        routine={sheet.kind === 'routine' ? sheet.routine : null}
        routines={gym.routines}
        exercises={gym.exercises}
        exerciseById={gym.exerciseById}
        onClose={closeSheet}
        onSave={(d, id) => {
          if (id) { gym.patchRoutine(id, d); toast('Uloženo') }
          else { gym.addRoutine({ ...d, favorite: false }); toast('Rutina vytvořena') }
        }}
        onDuplicate={(r) => { gym.addRoutine({ name: `${r.name} (kopie)`, items: r.items, favorite: false }); toast('Rutina zduplikována') }}
        onDelete={(id) => { gym.removeRoutine(id); toast('Rutina smazána') }}
      />
      <ExerciseSheet
        open={sheetOpen && sheet.kind === 'exercise'}
        exercise={sheet.kind === 'exercise' ? sheet.exercise : null}
        onClose={closeSheet}
        onSave={(d, id) => {
          if (id) { gym.patchExercise(id, d); toast('Uloženo') }
          else { gym.addExercise({ ...d, custom: true }); toast('Cvik přidán') }
        }}
        onDelete={(id) => { gym.removeExercise(id); toast('Cvik smazán') }}
      />
    </>
  )
}
