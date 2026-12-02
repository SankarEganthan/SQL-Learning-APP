// Shared helpers for authoring modules 4+ (exercise/interview factories, formatting).
import type { Cell, Exercise, Interview, Scene } from '../types'
import type { Row } from '../data/db'

export const num = (v: unknown) => v as number
export const d2 = (n: number) => (Math.round(n * 100) / 100).toFixed(2)
export const d1 = (n: number) => (Math.round(n * 10) / 10).toFixed(1)
export const cmpS = (a: unknown, b: unknown) => String(a).localeCompare(String(b))
export const res = (rows: Row[], cols: string[]) => ({
  columns: cols,
  rows: rows.map((r) => cols.map((c) => r[c] ?? null)) as Cell[][],
})
export const grid = (columns: string[], rows: Cell[][]) => ({ columns, rows })

export const E = (
  id: string, level: Exercise['level'], title: string, task: string, uses: string[],
  hints: string[], solution: string, explain: Scene, r: { columns: string[]; rows: Cell[][] }, note?: string,
): Exercise => ({ id, title, level, task, uses, hints, solution, explain, ...r, note })

export const Q = (
  id: string, level: Interview['level'], q: string, short: string, deep: string[],
  scene: Scene, mistakes: string[], followups: string[],
): Interview => ({ id, level, q, short, deep, scene, mistakes, followups })

export const groupBy = (rows: Row[], key: string) => {
  const m = new Map<unknown, Row[]>()
  rows.forEach((r) => m.set(r[key], [...(m.get(r[key]) ?? []), r]))
  return [...m.entries()]
}
