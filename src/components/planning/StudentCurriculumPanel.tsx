import { useEffect, useRef, useState } from 'react'
import { useAuth } from '../../hooks/useAuth'
import type { CurriculumVersion, StudentCurriculum } from '../../types/enrollmentPlanning'
import { assignStudentCurriculum, getProgramCurriculums, getStudentCurriculum } from '../../services/curriculumService'
import { getStudent } from '../../services/studentService'
import { curriculumStatuses, curriculumTitle, displayYear, errorCode, formatDateTime, isForbidden, planningError } from '../../utils/enrollmentPlanning'
import { ErrorText, darkSmallButton, inputClass, smallButton } from './PlanningUi'

// "Curriculum version" section of Student Details (spec 48, section 6). Read: STUDENT_VIEW or STUDENT_MANAGE. The picker
// lists every version of the student's program, active and archived (older cohorts follow archived curricula), and
// needs CURRICULUM_VIEW or _MANAGE. Assign, replace and clear need STUDENT_MANAGE and are confirmed first.

type Step = { kind: 'idle' } | { kind: 'pick' } | { kind: 'confirm'; target: CurriculumVersion | null }

export default function StudentCurriculumPanel({ studentId, programId: initialProgramId, programName, onProgramChanged }: { studentId: string; programId: string | null; programName: string | null; onProgramChanged?: () => void }) {
  const { hasPermission, hasAnyPermission } = useAuth()
  const canManage = hasPermission('STUDENT_MANAGE')
  const canListVersions = hasAnyPermission(['CURRICULUM_VIEW', 'CURRICULUM_MANAGE'])
  const [attempt, setAttempt] = useState(0)
  const [state, setState] = useState<{ attempt: number; data?: StudentCurriculum; error?: unknown } | null>(null)
  const [programId, setProgramId] = useState(initialProgramId)
  const [versions, setVersions] = useState<{ key: string; rows?: CurriculumVersion[]; error?: unknown } | null>(null)
  const [step, setStep] = useState<Step>({ kind: 'idle' })
  const [choice, setChoice] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [saved, setSaved] = useState('')
  const lock = useRef(false)
  const versionKey = `${programId}-${attempt}`

  useEffect(() => {
    const controller = new AbortController()
    getStudentCurriculum(studentId, controller.signal).then(data => { if (!controller.signal.aborted) setState({ attempt, data }) }).catch(failure => { if (!controller.signal.aborted) setState({ attempt, error: failure }) })
    return () => controller.abort()
  }, [studentId, attempt])

  useEffect(() => {
    if (step.kind !== 'pick' || !programId || !canListVersions) return
    const controller = new AbortController()
    const key = `${programId}-${attempt}`
    getProgramCurriculums(programId, controller.signal).then(rows => { if (!controller.signal.aborted) setVersions({ key, rows }) }).catch(failure => { if (!controller.signal.aborted) setVersions({ key, error: failure }) })
    return () => controller.abort()
  }, [step.kind, programId, attempt, canListVersions])

  const current = state?.attempt === attempt ? state : null
  const data = current?.data
  const list = versions?.key === versionKey ? versions : null
  const effectiveProgram = data?.programId ?? programId

  async function confirm(target: CurriculumVersion | null) {
    if (lock.current) return
    lock.current = true; setBusy(true); setError('')
    try {
      const next = await assignStudentCurriculum(studentId, target?.id ?? null)
      setState({ attempt, data: next }); setStep({ kind: 'idle' }); setChoice('')
      setSaved(target ? `Assigned ${next.versionCode ?? target.versionCode}.` : 'The curriculum assignment was cleared.')
    } catch (failure) {
      setError(planningError(failure))
      if (errorCode(failure) === 'CURRICULUM_PROGRAM_MISMATCH') {
        // The student's program changed: reload the student and the versions of the program they are in now.
        try { const student = await getStudent(studentId); setProgramId(student.programId ? String(student.programId) : null) } catch { /* keep the message */ }
        setStep({ kind: 'pick' }); setChoice(''); setAttempt(previous => previous + 1); onProgramChanged?.()
      }
    } finally { lock.current = false; setBusy(false) }
  }

  return <section aria-labelledby={`student-curriculum-${studentId}`} className="mt-5 rounded-xl border-[1.25px] border-[#e5e8f0] p-3.5">
    <h3 id={`student-curriculum-${studentId}`} className="font-display text-sm font-bold text-[#17213c]">Curriculum version</h3>
    <p className="text-[11.5px] text-[#68728a]">The AI enrollment planner checks this student against its published planning rules.</p>
    <div className="mt-2.5 text-sm">
      {!current ? <p role="status" className="text-[#68728a]">Loading…</p>
        : current.error !== undefined ? <p role="alert" className="text-[#68728a]">{isForbidden(current.error) ? 'Your role cannot see the curriculum assignment.' : planningError(current.error)} {!isForbidden(current.error) && <button type="button" className="underline" onClick={() => setAttempt(previous => previous + 1)}>Retry</button>}</p>
          : data && (data.curriculumVersionId
            ? <dl className="grid grid-cols-[110px_1fr] gap-x-3 gap-y-1"><dt className="text-[#68728a]">Version</dt><dd className="font-semibold">{data.versionCode} — {data.versionName}</dd><dt className="text-[#68728a]">Academic year</dt><dd>{displayYear(data.academicYearLabel)}</dd><dt className="text-[#68728a]">Assigned</dt><dd>{formatDateTime(data.assignedAt)}</dd></dl>
            : <p><span className="inline-block rounded-full bg-[#f3f4f6] px-2.5 py-0.5 text-[11px] font-semibold text-[#6b7280]">Unassigned</span></p>)}
    </div>
    {saved && <p role="status" className="mt-2 text-xs font-semibold text-[#047857]">{saved}</p>}
    {canManage && data && step.kind === 'idle' && <div className="mt-3 flex flex-wrap gap-2">
      <button type="button" className={smallButton} onClick={() => { setSaved(''); setError(''); setStep({ kind: 'pick' }); setChoice('') }}>{data.curriculumVersionId ? 'Change version' : 'Assign version'}</button>
      {data.curriculumVersionId && <button type="button" className={smallButton} onClick={() => { setSaved(''); setError(''); setStep({ kind: 'confirm', target: null }) }}>Clear</button>}
    </div>}
    {canManage && step.kind === 'pick' && <div className="mt-3">
      {!effectiveProgram ? <p className="text-[13px] text-[#92400e]">This student has no program. Edit the student and set the program first.</p>
        : !canListVersions ? <p className="text-[13px] text-[#68728a]">Your role cannot list curriculum versions, so a version cannot be chosen here. Ask for the Curriculum View permission.</p>
          : !list ? <p role="status" className="text-[13px] text-[#68728a]">Loading versions of {programName ?? 'the program'}…</p>
            : list.error !== undefined ? <p role="alert" className="text-[13px] text-[#68728a]">{planningError(list.error)} <button type="button" className="underline" onClick={() => setAttempt(previous => previous + 1)}>Retry</button></p>
              : !list.rows?.length ? <p className="text-[13px] text-[#68728a]">{programName ?? 'This program'} has no curriculum versions yet. Add one under Enrollment Planning › Curriculum Versions.</p>
                : <><label htmlFor={`curriculum-choice-${studentId}`} className="mb-1 block text-xs font-semibold">Version of {programName ?? 'the program'}</label>
                  <select id={`curriculum-choice-${studentId}`} value={choice} onChange={event => setChoice(event.target.value)} className={inputClass}>
                    <option value="">Select a version…</option>
                    {list.rows.map(row => <option key={row.id} value={row.id} disabled={row.id === data?.curriculumVersionId}>{curriculumTitle(row)} · {displayYear(row.academicYearLabel)} · {curriculumStatuses[row.status].label}{row.id === data?.curriculumVersionId ? ' (current)' : ''}</option>)}
                  </select></>}
      <div className="mt-2.5 flex gap-2">
        <button type="button" className={darkSmallButton} disabled={!choice} onClick={() => { const target = list?.rows?.find(row => row.id === choice) ?? null; if (!target) return; if (data?.curriculumVersionId) setStep({ kind: 'confirm', target }); else void confirm(target) }}>{busy ? 'Saving…' : data?.curriculumVersionId ? 'Continue' : 'Assign'}</button>
        <button type="button" className={smallButton} disabled={busy} onClick={() => { setStep({ kind: 'idle' }); setError('') }}>Cancel</button>
      </div>
    </div>}
    {step.kind === 'confirm' && data && <div role="alertdialog" aria-label={step.target ? 'Replace curriculum version' : 'Clear curriculum version'} className="mt-3 rounded-lg border border-[#fde68a] bg-[#fffbeb] px-3 py-2.5 text-[13px] text-[#92400e]">
      <p>{step.target ? <>Replace <strong>{data.versionCode}</strong> with <strong>{step.target.versionCode}</strong> ({curriculumStatuses[step.target.status].label.toLowerCase()})?</> : <>Clear the assignment <strong>{data.versionCode}</strong>? The planner then has no curriculum for this student.</>}</p>
      <div className="mt-2 flex gap-2"><button type="button" disabled={busy} className={`${darkSmallButton} border-[#92400e]! bg-[#92400e]! hover:bg-[#7c2d12]!`} onClick={() => { void confirm(step.target) }}>{busy ? 'Saving…' : step.target ? 'Replace' : 'Clear'}</button><button type="button" disabled={busy} className={smallButton} onClick={() => setStep({ kind: 'idle' })}>Cancel</button></div>
    </div>}
    <ErrorText>{error}</ErrorText>
  </section>
}
