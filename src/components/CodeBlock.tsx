import { useState } from 'react'
import { useT } from '../i18n'

const KW = /\b(SELECT|FROM|WHERE|GROUP BY|ORDER BY|HAVING|INNER JOIN|LEFT JOIN|RIGHT JOIN|FULL JOIN|CROSS JOIN|FULL OUTER JOIN|LEFT OUTER JOIN|JOIN|ON|AS|AND|OR|NOT|IN|IS|NULL|LIKE|BETWEEN|EXISTS|DISTINCT|TOP|WITH TIES|PERCENT|OFFSET|FETCH|NEXT|ROWS|ONLY|ASC|DESC|UNION ALL|UNION|INTERSECT|EXCEPT|CASE|WHEN|THEN|ELSE|END|INSERT INTO|VALUES|UPDATE|SET|DELETE|CREATE|TABLE|OVER|PARTITION BY|ANY|ALL|USE|GO|DECLARE|BEGIN|COMMIT|ROLLBACK|TRANSACTION)\b/gi
const FN = /\b(COUNT|SUM|AVG|MIN|MAX|ISNULL|COALESCE|NULLIF|LEN|UPPER|LOWER|YEAR|MONTH|DAY|GETDATE|DATEADD|DATEDIFF|ROW_NUMBER|RANK|DENSE_RANK|CAST|CONVERT|ROUND|SUBSTRING|TRIM)\s*(?=\()/gi

function esc(s: string) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}
export function highlight(line: string): string {
  const parts: string[] = []
  const re = /(--.*$)|('(?:[^']|'')*')|(\b\d+(?:\.\d+)?\b)/g
  let last = 0
  let m: RegExpExecArray | null
  const plain = (t: string) =>
    esc(t).replace(KW, '<span class="sql-kw">$&</span>').replace(FN, '<span class="sql-fn">$&</span>')
  while ((m = re.exec(line))) {
    parts.push(plain(line.slice(last, m.index)))
    if (m[1]) parts.push(`<span class="sql-cm">${esc(m[1])}</span>`)
    else if (m[2]) parts.push(`<span class="sql-str">${esc(m[2])}</span>`)
    else parts.push(`<span class="sql-num">${esc(m[3])}</span>`)
    last = m.index + m[0].length
  }
  parts.push(plain(line.slice(last)))
  return parts.join('')
}

export function CodeBlock({
  code, active, title = 'T-SQL', compact,
}: { code: string; active?: [number, number]; title?: string; compact?: boolean }) {
  const [copied, setCopied] = useState(false)
  const t = useT()
  const lines = code.split('\n')
  return (
    <div className="rounded-xl overflow-hidden border border-white/10 bg-[#0a0f24] shadow-lg">
      <div className="flex items-center justify-between px-3 py-1.5 bg-white/5 text-xs text-indigo-200/70">
        <div className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-rose-400/80" />
          <span className="w-2.5 h-2.5 rounded-full bg-amber-400/80" />
          <span className="w-2.5 h-2.5 rounded-full bg-emerald-400/80" />
          <span className="ml-2">{title}</span>
        </div>
        <button
          onClick={() => { navigator.clipboard?.writeText(code); setCopied(true); setTimeout(() => setCopied(false), 1400) }}
          className="px-2 py-0.5 rounded bg-white/10 hover:bg-white/20 transition"
        >
          {copied ? '✔ ' + t('Copied') : t('Copy')}
        </button>
      </div>
      <pre className={`font-mono ${compact ? 'text-[12px]' : 'text-[13px]'} leading-6 py-2 overflow-x-auto m-0`}>
        {lines.map((l, i) => {
          const on = active && i >= active[0] && i <= active[1]
          return (
            <div
              key={i}
              className={`px-3 flex transition-all duration-500 ${on ? 'bg-emerald-400/15 border-l-2 border-emerald-400' : active ? 'opacity-45 border-l-2 border-transparent' : 'border-l-2 border-transparent'}`}
            >
              <span className="select-none w-6 shrink-0 text-slate-600">{i + 1}</span>
              <code dangerouslySetInnerHTML={{ __html: highlight(l) || '&nbsp;' }} />
            </div>
          )
        })}
      </pre>
    </div>
  )
}
