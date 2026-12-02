import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { useCallback } from 'react'
import { ta } from './ta'
import { matchPattern } from './patterns'
import { hash } from './hash'
export { hash }

export type Lang = 'en' | 'ta'

export const useLang = create<{ lang: Lang; setLang: (l: Lang) => void }>()(
  persist((set) => ({ lang: 'en', setLang: (lang) => set({ lang }) }), { name: 'sql-trainer-lang' }),
)

const cache = new Map<string, string>()

/** Translate an English string to the active language (returns the input when no translation exists). */
export function tx(s: string, lang: Lang): string {
  if (lang === 'en' || !s) return s
  const hit = cache.get(s)
  if (hit !== undefined) return hit
  const direct = ta[hash(s)]
  let out = direct
  if (out === undefined) out = matchPattern(s, (x) => tx(x, lang)) ?? s
  cache.set(s, out)
  return out
}

export function useT() {
  const lang = useLang((s) => s.lang)
  return useCallback((s: string) => tx(s, lang), [lang])
}

/** Recursively translate every string inside an object (ids/keys untouched). */
export function deepTx<T>(v: T, lang: Lang): T {
  if (lang === 'en') return v
  if (typeof v === 'string') return tx(v, lang) as unknown as T
  if (Array.isArray(v)) return v.map((x) => deepTx(x, lang)) as unknown as T
  if (v && typeof v === 'object') {
    const o: Record<string, unknown> = {}
    for (const [k, x] of Object.entries(v as Record<string, unknown>)) o[k] = k === 'id' || k === 'level' ? x : deepTx(x, lang)
    return o as T
  }
  return v
}

/** Marks an English string for extraction without translating it at this point (translate later with t(x)). */
export const _ = (s: string): string => s

/** Display key for a level label (the data keeps 'Mid'; the UI translates 'Mid-level'). */
export const levelKey = (l: string): string => (l === 'Mid' ? 'Mid-level' : l)
