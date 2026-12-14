import { useRef, useState } from 'react'
import { IconPlay, IconTimer } from '../../components/Icons'
import { useSectionSwipe } from '../../hooks/useSectionSwipe'
import type { Exercise, GymSettings, Routine, Workout } from './types'
import { useGym } from './useGym'
import { GymTabBar, GYM_TAB_ORDER, type GymTab } from './GymTabBar'
import { ExerciseLibrary } from './ExerciseLibrary'
import { ExerciseSheet } from './ExerciseSheet'
import { RoutinesList } from './RoutinesList'
import { RoutineSheet } from './RoutineSheet'
import { BodyWeightCard, BodyWeightSheet } from './BodyWeight'
import type { Task } from '../../types'
import { GymOverview } from './GymOverview'
import { WorkoutSession } from './WorkoutSession'
import { ExerciseDetail } from './ExerciseDetail'
import { WorkoutDetail } from './WorkoutDetail'
import { useActiveWorkout, useNow } from './activeWorkout'
import { exercisesFromRoutine, finalizeExercises, formatDuration, newExerciseEntry, workoutVolume } from './gymStats'

const TAB_KEY = 'folio_gym_tab'

interface Props {
  uid: string | null
  settingsLoaded: boolean
  settings: GymSettings
  toast: (msg: string) => void
  /** Otevřený úkol „Zvážit se“ (týdenní připomínka), pokud je zapnutá */
  weighTask: Task | null
  onWeighed: () => void
}

type Sheet =
  | { kind: 'none' }
  | { kind: 'routine'; routine: Routine | null }
  | { kind: 'exercise'; exercise: Exercise | null }
  | { kind: 'weight' }

export function GymMode({ uid, settingsLoaded, settings, toast, weighTask, onWeighed }: Props) {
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

  // Detaily (obsah zůstává během animace zavření)
  const [detailEx, setDetailEx] = useState<Exercise | null>(null)
  const [detailExOpen, setDetailExOpen] = useState(false)
  const [detailW, setDetailW] = useState<Workout | null>(null)
  const [detailWOpen, setDetailWOpen] = useState(false)

  // ── Trénink ──────────────────────────────────────────────────────────────
  const [active, setActive] = useActiveWorkout(uid)
  const [sessionOpen, setSessionOpen] = useState(false)
  const now = Math.max(useNow(!!active && !sessionOpen), Date.now())

  const begin = (name: string, routineId: string | null, exercises: ReturnType<typeof exercisesFromRoutine>) => {
    if (active) { setSessionOpen(true); toast('Nejdřív dokonči rozběhnutý trénink'); return }
    setActive({ name, routineId, startedAt: Date.now(), exercises, restUntil: null, restTotal: 0 })
    setSessionOpen(true)
  }
  const startRoutine = (r: Routine) => begin(r.name, r.id, exercisesFromRoutine(r, gym.exerciseById, gym.workouts))
  const startEmpty = () => begin('Trénink', null, [])
  const startExercise = (e: Exercise) => begin(e.name, null, [newExerciseEntry(e, gym.workouts)])

  const finish = () => {
    if (!active) return
    const exercises = finalizeExercises(active.exercises, settings.raiseThreshold)
    const endedAt = Date.now()
    gym.addWorkout({
      name: active.name,
      routineId: active.routineId,
      startedAt: active.startedAt,
      endedAt,
      durationSec: Math.round((endedAt - active.startedAt) / 1000),
      volume: workoutVolume(exercises),
      exercises,
    })
    setSessionOpen(false)
    setActive(null)
    setTab('overview')
    toast('Trénink uložen 💪')
  }
  const discard = () => { setSessionOpen(false); setActive(null); toast('Trénink zahozen') }

  const openAdd = () => {
    if (tab === 'exercises') openSheet({ kind: 'exercise', exercise: null })
    else openSheet({ kind: 'routine', routine: null })
  }
  const fabLabel = tab === 'exercises' ? 'Přidat cvik' : 'Nová rutina'

  return (
    <>
      <div ref={viewRef} className="biz-view gym-view">
        <div key={tab} ref={paneRef} className={`section-pane${swipeDir ? ` enter-${swipeDir}` : ''}`}>
          {tab === 'overview' && (
            <GymOverview
              routines={gym.routines}
              workouts={gym.workouts}
              hasActive={!!active}
              onStart={startRoutine}
              onStartEmpty={startEmpty}
              onOpenWorkout={(w) => { setDetailW(w); setDetailWOpen(true) }}
              bodyWeight={
                <BodyWeightCard
                  entries={gym.bodyWeights}
                  weighDay={settings.weighDay}
                  weighTime={settings.weighTime}
                  nextDue={weighTask?.dueDate ?? null}
                  onAdd={() => openSheet({ kind: 'weight' })}
                />
              }
            />
          )}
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
              onOpen={(e) => { setDetailEx(e); setDetailExOpen(true) }}
              side={(e) => (
                <span
                  role="button"
                  tabIndex={0}
                  className="gym-row-play"
                  aria-label={`Trénovat ${e.name}`}
                  onClick={(ev) => { ev.stopPropagation(); startExercise(e) }}
                >
                  <IconPlay size={14} />
                </span>
              )}
            />
          )}
        </div>
      </div>

      {active && !sessionOpen && (
        <button type="button" className="gym-active-banner" onClick={() => setSessionOpen(true)}>
          <span className="gym-active-dot" />
          <span className="gym-active-main"><b>{active.name}</b><small>Probíhá · {formatDuration((now - active.startedAt) / 1000)}</small></span>
          {active.restUntil && active.restUntil > now && (
            <span className="gym-active-rest"><IconTimer size={14} /> {formatDuration(Math.ceil((active.restUntil - now) / 1000))}</span>
          )}
          <span className="gym-active-open">Otevřít</span>
        </button>
      )}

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
      {active && (
        <WorkoutSession
          open={sessionOpen}
          active={active}
          update={setActive}
          threshold={settings.raiseThreshold}
          restSec={settings.restSec}
          exercises={gym.exercises}
          workouts={gym.workouts}
          onMinimize={() => setSessionOpen(false)}
          onFinish={finish}
          onDiscard={discard}
        />
      )}

      <ExerciseDetail
        exercise={detailEx && (gym.exerciseById.get(detailEx.id) ?? detailEx)}
        open={detailExOpen}
        workouts={gym.workouts}
        onClose={() => setDetailExOpen(false)}
        onTrain={(e) => { setDetailExOpen(false); startExercise(e) }}
        onEdit={(e) => openSheet({ kind: 'exercise', exercise: e })}
      />
      <WorkoutDetail
        workout={detailW}
        open={detailWOpen}
        threshold={settings.raiseThreshold}
        onClose={() => setDetailWOpen(false)}
        onDelete={(id) => { gym.removeWorkout(id); toast('Záznam smazán') }}
      />

      <BodyWeightSheet
        open={sheetOpen && sheet.kind === 'weight'}
        entries={gym.bodyWeights}
        onClose={closeSheet}
        onSave={(w) => { gym.addBodyWeight(w); onWeighed(); toast('Váha zapsána ⚖️') }}
        onDelete={(id) => gym.removeBodyWeight(id)}
      />
      <ExerciseSheet
        open={sheetOpen && sheet.kind === 'exercise'}
        exercise={sheet.kind === 'exercise' ? sheet.exercise : null}
        onClose={closeSheet}
        onSave={(d, id) => {
          if (id) { gym.patchExercise(id, d); toast('Uloženo') }
          else { gym.addExercise({ ...d, custom: true }); toast('Cvik přidán') }
        }}
        onDelete={(id) => { gym.removeExercise(id); setDetailExOpen(false); toast('Cvik smazán') }}
      />
    </>
  )
}
