import { create } from 'zustand'
import { persist } from 'zustand/middleware'

export interface CardState { box: number; due: string }
interface P {
  done: Record<string, true>
  cards: Record<string, CardState>
  xp: number
  streak: number
  lastDay: string
  mark: (key: string, xp: number) => void
  unmark: (key: string) => void
  rate: (id: string, ok: boolean) => void
  reset: () => void
}
const dayStr = (offset = 0) => new Date(Date.now() + offset * 864e5).toISOString().slice(0, 10)
const today = () => dayStr(0)
const yesterday = () => dayStr(-1)
// Leitner boxes: days until the next review
export const BOX_DAYS = [0, 1, 2, 4, 7, 14]

const touch = (s: { lastDay: string; streak: number }) => {
  const t = today()
  return { lastDay: t, streak: s.lastDay === t ? s.streak : s.lastDay === yesterday() ? s.streak + 1 : 1 }
}

export const useProgress = create<P>()(
  persist(
    (set, get) => ({
      done: {}, cards: {}, xp: 0, streak: 0, lastDay: '',
      mark: (key, xp) => {
        const s = get()
        if (s.done[key]) return
        set({ done: { ...s.done, [key]: true }, xp: s.xp + xp, ...touch(s) })
      },
      unmark: (key) => { const d = { ...get().done }; delete d[key]; set({ done: d }) },
      rate: (id, ok) => {
        const s = get()
        const box = ok ? Math.min(5, (s.cards[id]?.box ?? 0) + 1) : 1
        set({ cards: { ...s.cards, [id]: { box, due: dayStr(BOX_DAYS[box]) } }, xp: s.xp + (ok ? 2 : 0), ...touch(s) })
      },
      reset: () => set({ done: {}, cards: {}, xp: 0, streak: 0, lastDay: '' }),
    }),
    { name: 'sql-trainer-progress' },
  ),
)
