export type Cell = string | number | null
export type RowState = 'normal' | 'hit' | 'dim' | 'new' | 'warn'

export interface VRow { id: string; cells: Cell[]; state?: RowState; group?: number }
export interface VTable {
  title: string
  columns: string[]
  rows: VRow[]
  dimCols?: number[] // columns shown faded
}
export interface Step {
  caption: string
  tables: VTable[]
  links?: [string, string][] // row-id pairs, between table 0 and table 1
  code?: [number, number] // highlighted code lines (0-based, inclusive)
  flow?: { nodes: string[]; active: number }
  trees?: TreeSpec[]
  timeline?: TimelineSpec
  plan?: PlanSpec
}
export interface Scene { code?: string; steps: Step[] }

export interface Quiz { q: string; options: string[]; answer: number; why: string }
export interface LessonSection { heading: string; text: string; scene: Scene }
export interface Lesson {
  id: string
  title: string
  emoji: string
  analogy: { title: string; text: string }
  sections: LessonSection[]
  remember: string[]
  quiz: Quiz[]
}
export interface Exercise {
  id: string
  title: string
  level: 'Easy' | 'Medium' | 'Hard'
  task: string
  uses: string[]
  hints: string[]
  solution: string
  explain: Scene
  columns: string[]
  rows: Cell[][]
  note?: string
}
export interface Interview {
  id: string
  level: 'Junior' | 'Mid' | 'Senior'
  q: string
  short: string
  deep: string[]
  scene: Scene
  mistakes: string[]
  followups: string[]
}
export interface Module {
  id: string
  title: string
  emoji: string
  color: string
  blurb: string
  lessons: Lesson[]
  exercises: Exercise[]
  interview: Interview[]
  cheat?: { title: string; code: string }[]
}

export interface TreeNode { label: string; state?: 'path' | 'scan' | 'hit' | 'dim' }
export interface TreeSpec { title: string; levels: TreeNode[][] }
export interface TimelineEvent { lane: number; t: number; text: string; kind: 'read' | 'write' | 'lock' | 'wait' | 'ok' | 'bad' }
export interface TimelineSpec { lanes: string[]; events: TimelineEvent[]; upTo: number; max: number }
export interface PlanNode { label: string; detail: string; cost: number; rows: string; state?: 'hot' | 'good' | 'normal' }
export interface PlanSpec { nodes: PlanNode[]; active: number }
