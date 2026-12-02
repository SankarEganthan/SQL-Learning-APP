import { useMemo } from 'react'
import { modules } from '../content'
import type { Exercise, Module } from '../types'
import { deepTx, useLang, type Lang } from './index'

const cache: Partial<Record<Lang, Module[]>> = { en: modules }

/** Translate a module's text; exercise expected results (rows/columns) are never translated. */
export function localizeModule(m: Module, lang: Lang): Module {
  if (lang === 'en') return m
  const exercises = m.exercises.map((e): Exercise => {
    const { rows, columns, ...rest } = e
    return { ...deepTx(rest, lang), rows, columns } as Exercise
  })
  const { exercises: _x, ...others } = m
  return { ...deepTx(others, lang), exercises } as Module
}

export function localizedModules(lang: Lang): Module[] {
  return (cache[lang] ??= modules.map((m) => localizeModule(m, lang)))
}

export function useModules(): Module[] {
  const lang = useLang((s) => s.lang)
  return useMemo(() => localizedModules(lang), [lang])
}
export function useModule(id?: string): Module | undefined {
  const ms = useModules()
  return ms.find((m) => m.id === id)
}
