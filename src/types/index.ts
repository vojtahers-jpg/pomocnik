export type ListId = string

// Built-in list IDs — always exist; 'personal'/'work'/'errands' are removable
export const BUILTIN_LIST_IDS = ['personal', 'work', 'errands'] as const
/** Čip „Všechny“: úkoly ze všech seznamů (dřív tu byl druhý „Dnes“). */
export const ALL_LISTS_ID = '__all'

export interface Task {
  id: string
  text: string
  listId: string
  done: boolean
  starred: boolean
  dueDate?: number // unix ms
  reminderLeadTime?: number // minutes before due (overrides global setting)
  reminderAt?: number // absolute reminder timestamp (overrides reminderLeadTime)
  recurring?: 'daily' | 'weekly' | null
  subtasks?: SubTask[]
  note?: string
  snoozedUntil?: number // unix ms — task hidden until this time
  durationMinutes?: number | null // odhad doby trvání v minutách
  completedAt?: number | null // unix ms — kdy byl úkol splněn (pro statistiky)
  createdAt: number
  updatedAt: number
  notifiedAt?: number
  jobId?: string | null // úkol „Zkontrolovat platbu“ patří k zakázce
  kind?: 'weighIn' | null // týdenní připomínka vážení (Gym), spravuje ji appka
}

/** Týdenní cíl – bez času, jen na odkliknutí; s počtem („3×“) má pruh 1/3 … */
export interface WeeklyGoal {
  id: string
  text: string
  target: number // kolikrát za týden (1 = jen odškrtnout)
  repeat: boolean // true = každý týden znovu, false = jen pro týden `week`
  week: string // pondělí týdne vzniku (YYYY-MM-DD)
  progress: Record<string, number> // klíč týdne → kolikrát odškrtnuto
  createdAt: number
  updatedAt: number
}

export interface SubTask {
  id: string
  text: string
  done: boolean
}

export type FilterView = 'all' | 'today' | 'week' | 'upcoming' | 'overdue'

export interface AppUser {
  uid: string
  email?: string | null
  isAnonymous: boolean
}


export interface AppSettings {
  theme: 'system' | 'dark' | 'light'
  reminderLeadTime: number
  fcmToken?: string
  activeLists?: string[] // ordered list IDs shown in ListSwitcher (excludes the „Všechny“ chip)
  business?: Partial<BusinessSettings>
  gym?: Partial<import('../features/gym/types').GymSettings>
}

// ── Podnikání ───────────────────────────────────────────────────────────────

export type AppMode = 'tasks' | 'business' | 'gym'

/** Stav zakázky — pořadí odpovídá průběhu */
export type JobStatus = 'agreed' | 'inProgress' | 'invoiced' | 'paid'
export const JOB_STATUSES: JobStatus[] = ['agreed', 'inProgress', 'invoiced', 'paid']

export interface Job {
  id: string
  client: string
  title: string
  amount: number // Kč bez DPH
  status: JobStatus
  date: number // unix ms — kdy byla zakázka domluvena / realizována
  dueAt?: number | null // splatnost faktury
  paidAt?: number | null // kdy přišla platba (pro výdělek v měsíci)
  note?: string
  createdAt: number
  updatedAt: number
}

/** Oblíbená (opakovaná) zakázka – šablona pro rychlé zadání další stejné */
export interface JobFavorite {
  id: string
  client: string
  title: string
  amount: number
  note?: string
  createdAt: number
  updatedAt: number
}

export type ExpenseCategory = 'software' | 'hardware' | 'transport' | 'marketing' | 'other'
export const EXPENSE_CATEGORIES: ExpenseCategory[] = ['software', 'hardware', 'transport', 'marketing', 'other']

export interface Expense {
  id: string
  title: string
  amount: number
  category: ExpenseCategory
  date: number
  createdAt: number
  updatedAt: number
}

export interface GoalDeposit {
  id: string
  amount: number
  at: number
  note?: string
}

export interface Goal {
  id: string
  name: string
  target: number
  deadline?: number | null
  deposits: GoalDeposit[]
  createdAt: number
  updatedAt: number
}

/** Mezistupeň měsíčního výdělku, např. 4 000 Kč – Osobní výdaje */
export interface EarningsCheckpoint {
  id: string
  amount: number
  label: string
}

export interface BusinessSettings {
  taxPercent: number // rezerva na daně (%)
  monthlyTarget: number // cíl měsíčního výdělku (Kč), 0 = vypnuto; s checkpointy = nejvyšší z nich
  checkpoints?: EarningsCheckpoint[] // více cílů v měsíci s popisem
  autoSavePercent: number // kolik % z každé zaplacené zakázky odložit
  autoSaveGoalId?: string | null
}

export const DEFAULT_BUSINESS_SETTINGS: BusinessSettings = {
  taxPercent: 15,
  monthlyTarget: 0,
  autoSavePercent: 0,
  autoSaveGoalId: null,
}
