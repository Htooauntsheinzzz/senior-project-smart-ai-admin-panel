import { useEffect, useRef, useState } from 'react'
import { useAuth } from '../../hooks/useAuth'
import { getAcademicStanding, updateAcademicStanding, type AcademicStatus, type StudentAcademicStanding, type StudentCredits } from '../../services/studentService'
import { formatDateTime, isForbidden, planningError } from '../../utils/enrollmentPlanning'
import { ErrorText, darkSmallButton, inputClass, smallButton } from '../planning/PlanningUi'
import type { AcademicOption } from './StudentApiForm'

// "Academic standing" section of Student Details (D98). Read: STUDENT_VIEW or STUDENT_MANAGE. The intake dropdown and
// Mark as graduated / Undo call PUT /students/{id}/academic-standing, which replaces both values, so each sends the
// other one unchanged. They are shown only with STUDENT_MANAGE. The current semester and study year are worked out by
// the backend from the academic terms; the semester on the student form is only its fallback.

const semesterSources: Record<string, string> = {
  CALENDAR: 'From the academic terms.',
  STUDENT_RECORD: 'From the student form, because no academic term tells the current semester.',
  NONE: 'Unknown: no academic term is active and the student form has no semester.',
}
const progressBadges: Record<string, { label: string; className: string }> = {
  GRADUATED: { label: 'Graduated', className: 'bg-[#ede9fe] text-[#6d28d9]' },
  CREDITS_COMPLETE: { label: 'Credits complete', className: 'bg-[#d1fae5] text-[#047857]' },
  IN_PROGRESS: { label: 'In progress', className: 'bg-[#dbeafe] text-[#1d4ed8]' },
  UNCONFIRMED: { label: 'Unconfirmed', className: 'bg-[#f3f4f6] text-[#6b7280]' },
}
const creditReasons: Record<string, string> = {
  MISMATCH: 'The program’s total credits and the curriculum’s published total differ.',
  PROGRAM_NOT_SET: 'The student has no program.',
  PROGRAM_TOTAL_MISSING: 'The program has no total credits.',
  CURRICULUM_NOT_ASSIGNED: 'No curriculum version is assigned to this student.',
  CURRICULUM_NOT_READY: 'The curriculum version has no published planning rules.',
  CURRICULUM_TOTAL_MISSING: 'The published planning rules state no total credits.',
}
const badge = 'inline-block rounded-full px-2.5 py-0.5 text-[11px] font-semibold'
const credit = (value: number | null) => value === null ? '—' : value.toLocaleString('en-US', { maximumFractionDigits: 2 })

function creditReason(credits: StudentCredits) {
  if (credits.status !== 'VERIFIED') return creditReasons[credits.status] ?? 'The program’s total credits cannot be confirmed.'
  if (credits.earnedStatus === 'REPEAT_POLICY_UNRESOLVED') return 'A repeated course has no retake policy in the grading scheme.'
  return ''
}

export default function StudentAcademicStandingPanel({ studentId, semesters, onChanged }: { studentId: string; semesters?: AcademicOption[]; onChanged?: () => void }) {
  const { hasPermission } = useAuth()
  const canManage = hasPermission('STUDENT_MANAGE')
  const [attempt, setAttempt] = useState(0)
  const [state, setState] = useState<{ attempt: number; data?: StudentAcademicStanding; error?: unknown } | null>(null)
  const [busy, setBusy] = useState<'' | 'intake' | 'status'>('')
  const [error, setError] = useState('')
  const [saved, setSaved] = useState('')
  const lock = useRef(false)

  useEffect(() => {
    const controller = new AbortController()
    getAcademicStanding(studentId, controller.signal).then(data => { if (!controller.signal.aborted) setState({ attempt, data }) }).catch(failure => { if (!controller.signal.aborted) setState({ attempt, error: failure }) })
    return () => controller.abort()
  }, [studentId, attempt])

  const current = state?.attempt === attempt ? state : null
  const data = current?.data

  async function save(kind: 'intake' | 'status', intakeSemesterId: string | null, academicStatus: AcademicStatus) {
    if (lock.current) return
    lock.current = true; setBusy(kind); setError(''); setSaved('')
    try {
      const next = await updateAcademicStanding(studentId, intakeSemesterId, academicStatus)
      setState({ attempt, data: next })
      setSaved(kind === 'intake'
        ? next.intakeSemester ? `Intake changed to ${next.intakeSemester.semesterNameEn ?? 'the selected semester'}.` : 'The intake was removed.'
        : next.academicStatus === 'GRADUATED' ? 'Marked as graduated.' : 'Graduation undone. The student is studying again.')
      onChanged?.()
    } catch (failure) { setError(planningError(failure)) } finally { lock.current = false; setBusy('') }
  }

  const intakeId = data?.intakeSemester ? String(data.intakeSemester.id) : ''
  // Keep the stored intake selectable even when the semester list failed to load or no longer lists it.
  const intakeOptions = [...(semesters ?? [])]
  if (data?.intakeSemester && !intakeOptions.some(option => option.id === intakeId)) intakeOptions.unshift({ id: intakeId, name: data.intakeSemester.semesterNameEn ?? `Semester ${intakeId}` })
  const progress = data?.credits?.progressStatus ? progressBadges[data.credits.progressStatus] : undefined
  const reason = data?.credits ? creditReason(data.credits) : ''
  const graduated = data?.academicStatus === 'GRADUATED'

  return <section aria-labelledby={`student-standing-${studentId}`} className="mt-5 rounded-xl border-[1.25px] border-[#e5e8f0] p-3.5">
    <h3 id={`student-standing-${studentId}`} className="font-display text-sm font-bold text-[#17213c]">Academic standing</h3>
    <p className="text-[11.5px] text-[#68728a]">The current semester and study year are worked out from the intake and the academic terms.</p>
    <div className="mt-2.5 text-sm">
      {!current ? <p role="status" className="text-[#68728a]">Loading…</p>
        : current.error !== undefined ? <p role="alert" className="text-[#68728a]">{isForbidden(current.error) ? 'Your role cannot see the academic standing.' : planningError(current.error)} {!isForbidden(current.error) && <button type="button" className="underline" onClick={() => setAttempt(previous => previous + 1)}>Retry</button>}</p>
          : data && <dl className="grid grid-cols-[130px_1fr] gap-x-3 gap-y-2">
            <dt className="text-[#68728a]">Intake semester</dt>
            <dd>{canManage
              ? <><label htmlFor={`student-intake-${studentId}`} className="sr-only">Intake semester</label>
                <select id={`student-intake-${studentId}`} value={intakeId} disabled={!!busy || !semesters} onChange={event => { void save('intake', event.target.value || null, data.academicStatus) }} className={`${inputClass} max-w-xs`}>
                  <option value="">Not set</option>
                  {intakeOptions.map(option => <option key={option.id} value={option.id}>{option.name}</option>)}
                </select>
                {busy === 'intake' && <span role="status" className="ml-2 text-xs text-[#68728a]">Saving…</span>}
                {!semesters && <span className="mt-1 block text-[11.5px] text-[#68728a]">The semester list could not be loaded, so the intake cannot be changed now.</span>}</>
              : data.intakeSemester?.semesterNameEn ?? 'Not set'}</dd>
            <dt className="text-[#68728a]">Current semester</dt>
            <dd>{data.currentSemester?.semesterNameEn ?? '—'}{data.currentSemesterSource && semesterSources[data.currentSemesterSource] && <span className="block text-[11.5px] text-[#68728a]">{semesterSources[data.currentSemesterSource]}</span>}</dd>
            <dt className="text-[#68728a]">Study year</dt>
            <dd>{data.studyYear === null ? '—' : `Year ${data.studyYear}`}{!data.yearsCalculated && <span className="block text-[11.5px] text-[#68728a]">Stored value: there is no intake or current semester to calculate it from.</span>}</dd>
            <dt className="text-[#68728a]">Status</dt>
            <dd><span className={`${badge} ${graduated ? 'bg-[#ede9fe] text-[#6d28d9]' : 'bg-[#dbeafe] text-[#1d4ed8]'}`}>{graduated ? 'Graduated' : 'Studying'}</span>{data.graduatedAt && <span className="ml-2 text-xs text-[#68728a]">on {formatDateTime(data.graduatedAt)}</span>}</dd>
            <dt className="text-[#68728a]">Credits</dt>
            <dd>{!data.credits ? <span className="text-[#68728a]">Not available, because the student account is not active.</span>
              : <><span className="font-semibold">{credit(data.credits.creditsEarned)}</span> earned · <span className="font-semibold">{credit(data.credits.creditsRemaining)}</span> remaining{data.credits.verifiedTotalCredits !== null && <span className="text-[#68728a]"> of {credit(data.credits.verifiedTotalCredits)}</span>}
                {progress && <span className={`${badge} ml-2 ${progress.className}`}>{progress.label}</span>}
                {reason && <span className="block text-[11.5px] text-[#68728a]">{reason}</span>}</>}</dd>
          </dl>}
    </div>
    {saved && <p role="status" className="mt-2 text-xs font-semibold text-[#047857]">{saved}</p>}
    {canManage && data && <div className="mt-3 flex flex-wrap gap-2">
      {graduated
        ? <button type="button" aria-label="Undo graduation" disabled={!!busy} className={smallButton} onClick={() => { void save('status', intakeId || null, 'STUDYING') }}>{busy === 'status' ? 'Saving…' : 'Undo'}</button>
        : <button type="button" disabled={!!busy} className={darkSmallButton} onClick={() => { void save('status', intakeId || null, 'GRADUATED') }}>{busy === 'status' ? 'Saving…' : 'Mark as graduated'}</button>}
    </div>}
    <ErrorText>{error}</ErrorText>
  </section>
}
