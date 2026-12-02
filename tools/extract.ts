// Collects every translatable English string in the content + UI source and writes batches for translation.
import { readFileSync, readdirSync, writeFileSync, mkdirSync } from 'node:fs'
import { modules } from '../src/content/index'
import * as db from '../src/data/db'
import { hash } from '../src/i18n/hash'
import { PATTERN_PARTS, patternParts } from '../src/i18n/patterns'

const skipKeys = new Set(['id', 'code', 'solution', 'uses', 'level'])
const out = new Map<string, string>() // text -> where
const add = (s: string, where: string) => { if (!out.has(s)) out.set(s, where) }

const known = new Set<string>()
Object.values(db.tables).forEach((rows) => rows.forEach((r) => Object.entries(r).forEach(([k, v]) => { known.add(k); if (typeof v === 'string') { known.add(v); v.split(/\s+/).forEach((w) => known.add(w)) } })))
const skipList = new Set(readFileSync(new URL('./i18n/skip.txt', import.meta.url), 'utf8').split(/\r?\n/).filter(Boolean))

const natural = (w: string) => /^[a-z]{3,}$/.test(w) || /^[A-Z][a-z]{2,}$/.test(w)
const PROSE_KEYS = new Set(['title', 'heading', 'text', 'caption', 'blurb', 'q', 'short', 'task', 'why', 'note'])
function translatable(s: string, key = ''): boolean {
  if (skipList.has(s) || known.has(s)) return false
  if (PROSE_KEYS.has(key) && (s.match(/[A-Za-z]+/g) ?? []).some(natural) && /\s/.test(s)) return true
  if (!/\s/.test(s) && (s.includes('@') || /^[#$]/.test(s))) return false
  if (/^\w+\.[\w.[\]]+$/.test(s)) return false
  const tokens = s.match(/[A-Za-z]+/g)
  if (!tokens) return false
  const nat = tokens.filter(natural)
  if (nat.length >= 2) return true
  if (tokens.length === 1 && nat.length === 1) return !known.has(s) && s !== s.toUpperCase()
  return false
}
function walk(v: unknown, where: string, key = '') {
  if (typeof v === 'string') {
    const parts = patternParts(v)
    if (parts) { parts.forEach((p) => translatable(p, key) && add(p, where + ':part')); return }
    if (translatable(v, key)) add(v, where)
  } else if (Array.isArray(v)) v.forEach((x) => walk(x, where, key))
  else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) if (!skipKeys.has(k)) walk(x, where, k)
}
for (const m of modules) {
  const { exercises, ...rest } = m
  walk(rest, m.id)
  exercises.forEach((e) => { const { rows: _r, columns: _c, ...r } = e; walk(r, m.id) })
}
PATTERN_PARTS.forEach((p) => add(p, 'pattern'))
;['Easy', 'Medium', 'Hard', 'Junior', 'Mid-level', 'Senior', 'All'].forEach((p) => add(p, 'level'))

// UI strings: t('...') / t("...") / t(`...`) in source files
const dir = new URL('../src/', import.meta.url)
const walkDir = (d: URL): URL[] =>
  readdirSync(d, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? (['i18n', 'content', 'data'].includes(e.name) ? [] : walkDir(new URL(e.name + '/', d))) : [new URL(e.name, d)])
const re = /\b[t_]\(\s*(['"`])((?:\\.|(?!\1)[^\\])*)\1\s*\)/g
for (const f of walkDir(dir).filter((u) => /\.tsx?$/.test(u.pathname))) {
  const src = readFileSync(f, 'utf8')
  for (const m of src.matchAll(re)) add(m[2].replace(/\\'/g, "'").replace(/\\n/g, '\n'), 'ui:' + f.pathname.split('/').pop())
}

const prio = (w: string) => (w.startsWith('ui:') || w === 'pattern' || w === 'level' ? 0 : 1)
const all = [...out.entries()].map((e, i) => ({ e, i })).sort((a, b) => prio(a.e[1]) - prio(b.e[1]) || a.i - b.i).map((x) => x.e)
const ids = new Map<string, string>()
for (const [s] of all) { const h = hash(s); if (ids.has(h)) console.error('COLLISION', h, s, ids.get(h)); ids.set(h, s) }
mkdirSync(new URL('./i18n/', import.meta.url), { recursive: true })

const done = new Set<string>()
const dictDir = new URL('../src/i18n/ta/', import.meta.url)
for (const f of readdirSync(dictDir).filter((n) => n.startsWith('part-'))) {
  for (const m of readFileSync(new URL(f, dictDir), 'utf8').matchAll(/^\s*["']?([0-9a-z]+)["']?:/gm)) done.add(m[1])
}
const todo = all.filter(([s]) => !done.has(hash(s)))
for (const f of readdirSync(new URL('./i18n/', import.meta.url)).filter((n) => n.startsWith('batch-'))) { /* stale batches are overwritten below */ void f }
const BATCH = 60
for (let i = 0; i < todo.length; i += BATCH) {
  const n = String(i / BATCH + 1).padStart(3, '0')
  writeFileSync(new URL(`./i18n/batch-${n}.txt`, import.meta.url), todo.slice(i, i + BATCH).map(([s, w]) => `${hash(s)}\t[${w}]\t${s.replace(/\n/g, '\\n')}`).join('\n'))
}
writeFileSync(new URL('./i18n/singles.txt', import.meta.url), all.map(([s]) => s).filter((s) => !/\s/.test(s)).join('\n'))
const chars = todo.reduce((a, [s]) => a + s.length, 0)
console.log(JSON.stringify({ total: all.length, todo: todo.length, chars, batches: Math.ceil(todo.length / BATCH), singles: all.filter(([s]) => !/\s/.test(s)).length }))
