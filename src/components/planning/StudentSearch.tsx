import { useEffect, useId, useState } from 'react'
import { X } from 'lucide-react'
import { getStudents, type StudentRecord } from '../../services/studentService'
import { pickedStudentOf, planningError, type PickedStudent } from '../../utils/enrollmentPlanning'
import { inputClass } from './PlanningUi'


/** Finds a student by name, student ID or email (GET /students?search=, first 8 matches) and shows the choice as a chip. */
export default function StudentSearch({ value, onChange, label = 'Student', compact = false, disabled = false }: { value: PickedStudent | null; onChange: (value: PickedStudent | null) => void; label?: string; compact?: boolean; disabled?: boolean }) {
  const inputId = useId()
  const [query, setQuery] = useState('')
  const [result, setResult] = useState<{ query: string; rows?: StudentRecord[]; error?: string } | null>(null)
  const text = query.trim()

  useEffect(() => {
    if (!text || value) return
    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      getStudents({ search: text }, 0, 8, controller.signal)
        .then(page => { if (!controller.signal.aborted) setResult({ query: text, rows: page.content }) })
        .catch(error => { if (!controller.signal.aborted) setResult({ query: text, error: planningError(error) }) })
    }, 300)
    return () => { controller.abort(); window.clearTimeout(timer) }
  }, [text, value])

  if (value) return <div className={compact ? 'flex h-[35px] items-center gap-2 rounded-[9px] border-[1.25px] border-[#e5e8f0] bg-white px-3 text-[13px]' : 'flex items-center gap-2 rounded-xl border-[1.25px] border-[#e5e8f0] bg-[#f7f8fc] px-3 py-2 text-[13px]'}>
    <span className="min-w-0 truncate"><span className="font-semibold">{value.code}</span> · {value.name}</span>
    {!disabled && <button type="button" aria-label={`Clear ${label.toLowerCase()}`} onClick={() => { onChange(null); setQuery('') }} className="ml-auto rounded p-0.5 text-[#68728a] hover:bg-[#e5e8f0] focus-visible:outline-2"><X size={14} /></button>}
  </div>

  const current = result?.query === text ? result : null
  return <div className="relative">
    <input id={inputId} type="search" aria-label={label} placeholder="Search student name, ID or email…" value={query} maxLength={255} disabled={disabled} onChange={event => setQuery(event.target.value)}
      className={compact ? 'h-[35px] w-full rounded-[9px] border-[1.25px] border-[#e5e8f0] bg-[#f7f8fc] px-3 text-[13px] focus-visible:outline-2 sm:w-[260px]' : inputClass} />
    {text && <div role="listbox" aria-label={`${label} matches`} className="absolute top-full right-0 left-0 z-30 mt-1 max-h-64 overflow-y-auto rounded-xl border-[1.25px] border-[#e5e8f0] bg-white py-1 shadow-lg">
      {!current ? <p role="status" className="px-3 py-2 text-xs text-[#68728a]">Searching…</p>
        : current.error ? <p role="alert" className="px-3 py-2 text-xs text-[#d80255]">{current.error}</p>
          : !current.rows?.length ? <p role="status" className="px-3 py-2 text-xs text-[#68728a]">No students match “{text}”.</p>
            : current.rows.map(row => <button key={row.id} type="button" role="option" aria-selected={false} onClick={() => { onChange(pickedStudentOf(row)); setQuery('') }}
              className="block w-full px-3 py-2 text-left text-[13px] hover:bg-[#f7f8fc] focus-visible:bg-[#f7f8fc] focus-visible:outline-none">
              <span className="font-semibold">{row.studentCode}</span> · {row.firstName} {row.lastName}<span className="block text-[11px] text-[#68728a]">{row.programName} · {row.universityEmail}</span>
            </button>)}
    </div>}
  </div>
}
