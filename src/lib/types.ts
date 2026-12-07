// One shape for everything you save. A new section later = a new `type`,
// so old data never needs to be rewritten.

export type ItemType =
  | 'inbox'
  | 'task'
  | 'learn'
  | 'idea'
  | 'note'
  | 'quote'
  | 'goal'
  | 'aim'
  | 'diagram'

export type TaskStatus = 'todo' | 'done' | 'someday'
export type LearnKind = 'field' | 'subject' | 'topic' | 'short' | 'tool'
export type LearnStatus = 'tolearn' | 'learning' | 'learned'
export type IdeaKind = 'idea' | 'feature' | 'option'
export type IdeaStage = 'seed' | 'exploring' | 'building' | 'launched' | 'parked'
export type DiagramKind = 'sketch' | 'image'

export interface Item {
  id: string
  type: ItemType
  title: string
  body?: string
  space: string // space id, e.g. 'personal'
  status?: string // meaning depends on type (see above)
  kind?: string // learn: LearnKind, idea: IdeaKind, diagram: DiagramKind
  parentId?: string // learning tree, idea tree, goal → aim, task → goal
  goalId?: string // learn topic → the goal it helps with (separate from its place in the Learn tree)
  starred?: boolean // "IMP"
  pinned?: boolean // notes
  folder?: string // notes
  tags?: string[]
  date?: string // planned day, YYYY-MM-DD
  time?: string // planned time, HH:MM (24 h)
  minutes?: number // learning length
  author?: string // quotes
  source?: string // quotes
  image?: string // diagrams (data URL)
  learnedAt?: number
  revise?: boolean // you chose to revise this topic (revision is off unless you turn it on)
  reviewStep?: number
  nextReview?: string // YYYY-MM-DD
  lastReviewed?: number
  doneAt?: number
  repeat?: 'daily' // task or learn topic that shows on Today every day (from `date` to `repeatUntil`)
  repeatUntil?: string // last day it repeats, YYYY-MM-DD (empty = no end)
  doneDays?: string[] // days you ticked a daily task / topic, YYYY-MM-DD
  stageAt?: number
  archived?: boolean
  sample?: boolean // example data, removable in Settings
  createdAt: number
  updatedAt: number
}

export interface Habit {
  id: string
  name: string
  part: 'morning' | 'evening'
  order: number
  sample?: boolean
}

export interface HabitLog {
  id: string // `${date}|${habitId}`
  date: string
  habitId: string
}

export interface Space {
  id: string
  name: string
}

export interface Settings {
  theme: string
  name: string
  spaces: Space[]
  morningTime: string
  reviseTime: string
  eveningTime: string
  timeFormat?: '12' | '24' // how times are shown (default 12-hour)
  activeSpace: string
  seeded: boolean
}

export const DEFAULT_SPACES: Space[] = [
  { id: 'personal', name: 'Personal' },
  { id: 'job', name: 'Job' },
  { id: 'side', name: 'Side Projects' },
  { id: 'health', name: 'Health' },
  { id: 'home', name: 'Home' },
]

export const DEFAULT_SETTINGS: Settings = {
  theme: 'paper',
  name: '',
  spaces: DEFAULT_SPACES,
  morningTime: '07:00',
  reviseTime: '21:00',
  eveningTime: '22:00',
  activeSpace: 'all',
  seeded: false,
  timeFormat: '12',
}

export const LEARN_KINDS: { id: LearnKind; label: string }[] = [
  { id: 'field', label: 'Field' },
  { id: 'subject', label: 'Subject' },
  { id: 'topic', label: 'Topic' },
  { id: 'short', label: 'Short topic' },
  { id: 'tool', label: 'Tool / App' },
]

export const IDEA_STAGES: { id: IdeaStage; label: string }[] = [
  { id: 'seed', label: 'Seed' },
  { id: 'exploring', label: 'Exploring' },
  { id: 'building', label: 'Building' },
  { id: 'launched', label: 'Launched' },
]
