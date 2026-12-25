import { useCallback, useEffect, useRef, useState } from 'react'
import Modal from '../ui/Modal'
import Pagination from '../ui/Pagination'
import { useAuth } from '../../hooks/useAuth'
import type { CourseResult, GradeDefinition, ResultStatus } from '../../types/enrollmentPlanning'
import { finalizeCourseResult, getActiveGradeDefinitions, getCourseResults, updateCourseResult } from '../../services/academicResultService'
import { getSemesters, type Semester } from '../../services/courseService'
import { TABLE_PAGE_SIZE, pageSummary } from '../../utils/pagination'
import { formatCredits, formatDateTime, formatPoint, gradeOptions, isForbidden, planningError, resultStatuses, validateCorrection } from '../../utils/enrollmentPlanning'
import { ActionMenu, Badge, CampusTable, FilterSelect, PageHeader, SerialChip, SuccessToast, TableState, primaryButton } from '../campus/CampusUi'
import CourseResultForm from './CourseResultForm'
import StudentSearch from './StudentSearch'
import type { PickedStudent } from '../../utils/enrollmentPlanning'
import { ConfirmModal, DefinitionList, ErrorText, PermissionNotice, inputClass } from './PlanningUi'

// Course Results (sidebar: Enrollment Planning › Course Results; spec 48, section 3). Server-paged (zero-based page,
// 10 rows); only studentId, semesterId and status filters are sent, never search or sort. A result is saved as a
// DRAFT, finalized in a separate confirmed step, and a finalized grade is corrected only with a reason.

export default function CourseResultsContent({ onDrawerChange }: { onDrawerChange: (open: boolean) => void }) {
  const { hasPermission, hasAnyPermission } = useAuth()
  const canManage = hasPermission('ACADEMIC_RESULT_MANAGE')
  const canOpenSchemes = hasAnyPermission(['ACADEMIC_RESULT_VIEW', 'ACADEMIC_RESULT_MANAGE'])
  const [student, setStudent] = useState<PickedStudent | null>(null)
  const [semesterId, setSemesterId] = useState('')
  const [status, setStatus] = useState<ResultStatus | ''>('')
  const [page, setPage] = useState(1)
  const [version, setVersion] = useState(0)
  const [result, setResult] = useState<{ key: string; rows?: CourseResult[]; total?: number; pages?: number; error?: unknown } | null>(null)
  const [semesters, setSemesters] = useState<Semester[]>([])
  const [grades, setGrades] = useState<{ version: number; rows?: GradeDefinition[]; error?: string } | null>(null)
  const [drawer, setDrawer] = useState<{ result?: CourseResult } | null>(null)
  const [viewing, setViewing] = useState<CourseResult | null>(null)
  const [finalizing, setFinalizing] = useState<CourseResult | null>(null)
  const [correcting, setCorrecting] = useState<CourseResult | null>(null)
  const [message, setMessage] = useState('')
  const [notice, setNotice] = useState('')
  const refresh = () => setVersion(previous => previous + 1)
  const dismiss = useCallback(() => setMessage(''), [setMessage])
  const filters = { studentId: student?.id ?? '', semesterId, status }
  const key = JSON.stringify([filters, page, version])

  useEffect(() => {
    const controller = new AbortController()
    getCourseResults(filters, page - 1, TABLE_PAGE_SIZE, controller.signal)
      .then(data => {
        if (controller.signal.aborted) return
        if (page > Math.max(1, data.totalPages)) { setPage(Math.max(1, data.totalPages)); return }
        setResult({ key, rows: data.rows, total: data.totalElements, pages: data.totalPages })
      })
      .catch(error => { if (!controller.signal.aborted) setResult({ key, error }) })
    return () => controller.abort()
    // filters is rebuilt every render; key carries its values.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])

  useEffect(() => {
    const controller = new AbortController()
    getSemesters(controller.signal).then(rows => { if (!controller.signal.aborted) setSemesters(rows) }).catch(() => { /* the column falls back to the ID */ })
    return () => controller.abort()
  }, [])

  // The active grade choices are reloaded after every change (an activation elsewhere changes them).
  useEffect(() => {
    if (!canManage) return
    const controller = new AbortController()
    getActiveGradeDefinitions(controller.signal)
      .then(rows => { if (!controller.signal.aborted) setGrades({ version, rows }) })
      .catch(error => { if (!controller.signal.aborted) setGrades({ version, error: planningError(error) }) })
    return () => controller.abort()
  }, [version, canManage])

  const current = result?.key === key ? result : null
  const rows = current?.rows ?? []
  const forbidden = current?.error !== undefined && isForbidden(current.error)
  const gradeRows = grades?.version === version ? grades.rows ?? null : null
  const gradeError = grades?.version === version ? grades.error ?? '' : ''
  const semesterName = (id: string) => semesters.find(row => row.id === id)?.semesterNameEn ?? (id ? `Semester ${id}` : '—')
  function openDrawer(next: { result?: CourseResult } | null) { setDrawer(next); onDrawerChange(!!next) }
  function change(apply: () => void) { apply(); setPage(1) }

  return <main className="min-w-0 text-[#17213c]">
    <PageHeader title="Course Results" description="Grades of each enrollment. Finalized grades count in GPA, earned credits and prerequisite checks of the AI enrollment planner."
      actions={canManage ? <button type="button" disabled={!!drawer} onClick={() => { setNotice(''); openDrawer({}) }} className={primaryButton}><img src="/assets/figma/faculty-plus.svg" width="15" height="15" alt="" />Enter Result</button> : undefined} />
    <div className="flex flex-wrap items-center gap-2.5 border-b-[1.25px] border-[#e5e8f0] bg-white px-4 py-3 sm:px-6">
      <div className="w-full sm:w-auto"><StudentSearch compact label="Filter by student" value={student} onChange={next => change(() => setStudent(next))} /></div>
      <FilterSelect label="Semester" allLabel="All Semesters" value={semesterId} onChange={value => change(() => setSemesterId(value))} options={semesters.map(row => ({ value: row.id, label: row.semesterNameEn }))} />
      <FilterSelect label="Result status" allLabel="All Statuses" value={status} onChange={value => change(() => setStatus(value as ResultStatus | ''))} options={(['DRAFT', 'FINALIZED'] as const).map(value => ({ value, label: resultStatuses[value].label }))} />
      <p className="text-[13px] text-[#68728a] sm:ml-auto">{current?.rows ? `${current.total} ${current.total === 1 ? 'result' : 'results'}` : '—'}</p>
    </div>
    <section aria-label="Course result directory" className="px-4 pt-4 pb-6 sm:px-6">
      {notice && <p role="status" className="mb-3 rounded-xl border border-[#fde68a] bg-[#fffbeb] px-3.5 py-2.5 text-[13px] text-[#92400e]">{notice} <button type="button" onClick={() => setNotice('')} className="underline">Dismiss</button></p>}
      {forbidden ? <PermissionNotice text="Your role cannot see course results. Ask a Super Admin or an Admin for the Academic Result permission." /> :
        <CampusTable label="Course results table" caption="Row numbers, students, courses, sections, semesters, grades, grade points, credits attempted, status and actions" minWidth={1120}
          headers={['No.', 'Student', 'Course', 'Section', 'Semester', 'Grade', 'Points', 'Credits', 'Status', 'Actions']}
          state={<TableState loading={!current} error={current?.error !== undefined ? planningError(current.error) : undefined} empty={!rows.length} loadingText="Loading course results…"
            emptyText={student || semesterId || status ? 'No course results match these filters.' : 'No course results yet. Use Enter Result to record a grade.'} onRetry={refresh} />}>
          {rows.map((row, index) => { const s = resultStatuses[row.status]; return <tr key={row.id}>
            <td className="px-3.5 py-3"><SerialChip value={(page - 1) * TABLE_PAGE_SIZE + index + 1} /></td>
            <th scope="row" className="px-3.5 py-3 font-semibold">{row.studentCode}</th>
            <td className="px-3.5 py-3"><span className="font-semibold">{row.courseCode}</span><span className="block text-[11.5px] text-[#68728a]">{row.courseName}</span></td>
            <td className="px-3.5 py-3">{row.sectionNumber || '—'}</td>
            <td className="px-3.5 py-3">{semesterName(row.semesterId)}</td>
            <td className="px-3.5 py-3 font-display font-bold">{row.gradeCode}</td>
            <td className="px-3.5 py-3">{formatPoint(row.gradePoint)}</td>
            <td className="px-3.5 py-3">{formatCredits(row.creditsAttempted)}</td>
            <td className="px-3.5 py-3"><Badge bg={s.bg} text={s.text} dot>{s.label}</Badge></td>
            <td className="px-3.5 py-3"><ActionMenu label={`Actions for ${row.studentCode} ${row.courseCode}`} disabled={!!drawer} items={[
              { label: 'View details', onSelect: () => setViewing(row) },
              ...(canManage && row.status === 'DRAFT' ? [{ label: 'Change grade', onSelect: () => { setNotice(''); openDrawer({ result: row }) } }, { label: 'Finalize', onSelect: () => setFinalizing(row) }] : []),
              ...(canManage && row.status === 'FINALIZED' ? [{ label: 'Correct grade', onSelect: () => setCorrecting(row) }] : []),
            ]} /></td>
          </tr> })}
        </CampusTable>}
      {current?.rows && current.total! > 0 && <Pagination label="Course result pagination" page={page} pageCount={Math.max(1, current.pages ?? 1)} onPage={setPage} summary={pageSummary((page - 1) * TABLE_PAGE_SIZE, rows.length, current.total ?? 0, 'results')} />}
    </section>
    {drawer && <CourseResultForm key={drawer.result?.id ?? 'new'} result={drawer.result} grades={gradeRows} gradeError={gradeError} canOpenSchemes={canOpenSchemes} semesterName={semesterName}
      onClose={() => openDrawer(null)}
      onSaved={(saved, operation) => { openDrawer(null); refresh(); setMessage(`Draft grade ${saved.gradeCode} for ${saved.studentCode} in ${saved.courseCode} was ${operation === 'created' ? 'saved' : 'updated'}.`) }}
      onOpenExisting={(existing, note) => { setNotice(note); openDrawer(existing.status === 'DRAFT' && canManage ? { result: existing } : null); if (existing.status !== 'DRAFT') setViewing(existing); refresh() }} />}
    {viewing && <Modal title="Course Result Details" onClose={() => setViewing(null)}>
      <DefinitionList rows={[
        ['Student', viewing.studentCode], ['Course', `${viewing.courseCode} ${viewing.courseName}`], ['Section', viewing.sectionNumber || '—'], ['Semester', semesterName(viewing.semesterId)],
        ['Grade', `${viewing.gradeCode} (${formatPoint(viewing.gradePoint)} points)`], ['Grading scheme', viewing.schemeCode || '—'], ['Credits attempted', formatCredits(viewing.creditsAttempted)],
        ['Status', <Badge key="status" bg={resultStatuses[viewing.status].bg} text={resultStatuses[viewing.status].text} dot>{resultStatuses[viewing.status].label}</Badge>],
        ['Finalized', formatDateTime(viewing.finalizedAt)], ['Last updated', formatDateTime(viewing.updatedAt)],
      ]} />
      {canManage && <div className="mt-6 flex flex-wrap justify-end gap-3">
        {viewing.status === 'DRAFT' && <><button type="button" className="rounded-xl border border-[#e5e8f0] px-4 py-2 text-sm font-semibold focus-visible:outline-2" onClick={() => { const row = viewing; setViewing(null); openDrawer({ result: row }) }}>Change grade</button><button type="button" className="rounded-xl bg-[#273238] px-4 py-2 text-sm font-semibold text-white focus-visible:outline-2" onClick={() => { const row = viewing; setViewing(null); setFinalizing(row) }}>Finalize</button></>}
        {viewing.status === 'FINALIZED' && <button type="button" className="rounded-xl bg-[#273238] px-4 py-2 text-sm font-semibold text-white focus-visible:outline-2" onClick={() => { const row = viewing; setViewing(null); setCorrecting(row) }}>Correct grade</button>}
      </div>}
    </Modal>}
    {finalizing && <FinalizeResult result={finalizing} semesterName={semesterName} onClose={() => setFinalizing(null)}
      onDone={saved => { setFinalizing(null); refresh(); setMessage(`${saved.studentCode} ${saved.courseCode}: ${saved.gradeCode} is ${resultStatuses[saved.status].label.toLowerCase()} (${formatPoint(saved.gradePoint)} points, ${formatCredits(saved.creditsAttempted)} credits attempted).`) }} />}
    {correcting && <CorrectResult result={correcting} grades={gradeRows} gradeError={gradeError} onClose={() => setCorrecting(null)}
      onDone={saved => { setCorrecting(null); refresh(); setMessage(`The grade of ${saved.studentCode} in ${saved.courseCode} was corrected to ${saved.gradeCode}.`) }} />}
    <SuccessToast message={message} onDismiss={dismiss} />
  </main>
}

function FinalizeResult({ result, semesterName, onClose, onDone }: { result: CourseResult; semesterName: (id: string) => string; onClose: () => void; onDone: (saved: CourseResult) => void }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const lock = useRef(false)
  async function confirm() {
    if (lock.current) return
    lock.current = true; setBusy(true); setError('')
    try { onDone(await finalizeCourseResult(result.id)) } catch (failure) { setError(planningError(failure)); lock.current = false; setBusy(false) }
  }
  return <ConfirmModal title="Finalize course result?" confirmLabel="Finalize" busyLabel="Finalizing…" busy={busy} error={error} onClose={onClose} onConfirm={() => { void confirm() }}>
    <p>Finalize grade <strong className="text-[#17213c]">{result.gradeCode}</strong> for student <strong className="text-[#17213c]">{result.studentCode}</strong> in <strong className="text-[#17213c]">{result.courseCode} {result.courseName}</strong> (section {result.sectionNumber || '—'}, {semesterName(result.semesterId)})?</p>
    <p className="mt-2">A finalized grade counts in GPA, earned credits and prerequisite checks. Changing it later needs a correction reason.</p>
  </ConfirmModal>
}

function CorrectResult({ result, grades, gradeError, onClose, onDone }: { result: CourseResult; grades: GradeDefinition[] | null; gradeError: string; onClose: () => void; onDone: (saved: CourseResult) => void }) {
  const [gradeId, setGradeId] = useState('')
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const lock = useRef(false)
  async function confirm() {
    if (lock.current) return
    const problem = !gradeId ? 'Choose the corrected grade.' : gradeId === result.gradeDefinitionId ? 'Choose a grade different from the current one.' : validateCorrection(reason)
    if (problem) { setError(problem); return }
    lock.current = true; setBusy(true); setError('')
    // The table keeps the old grade until the server accepts the correction.
    try { onDone(await updateCourseResult(result.id, gradeId, reason)) } catch (failure) { setError(planningError(failure)); lock.current = false; setBusy(false) }
  }
  return <Modal title="Correct finalized grade" busy={busy} onClose={onClose}>
    <p className="text-sm leading-6 text-[#68728a]">{result.studentCode} · {result.courseCode} {result.courseName}. Current grade: <strong className="text-[#17213c]">{result.gradeCode} ({formatPoint(result.gradePoint)})</strong>.</p>
    <label htmlFor="correct-grade" className="mt-4 mb-1.5 block text-xs font-semibold">Corrected grade <span aria-hidden="true" className="text-[#d80255]">*</span></label>
    <select id="correct-grade" value={gradeId} disabled={!grades?.length || busy} onChange={event => { setGradeId(event.target.value); setError('') }} className={inputClass}>
      <option value="">{grades ? (grades.length ? 'Select grade…' : 'No active grades') : gradeError ? 'Grades unavailable' : 'Loading grades…'}</option>
      {gradeOptions(grades ?? []).map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
    </select>
    <label htmlFor="correct-reason" className="mt-4 mb-1.5 block text-xs font-semibold">Reason for the correction <span aria-hidden="true" className="text-[#d80255]">*</span></label>
    <textarea id="correct-reason" rows={3} maxLength={500} value={reason} disabled={busy} onChange={event => { setReason(event.target.value); setError('') }} placeholder="e.g. Exam re-marked after appeal" className={`${inputClass} resize-y`} />
    <p className="mt-1 text-right text-[11px] text-[#68728a]">{reason.trim().length}/500</p>
    <ErrorText>{error}</ErrorText>
    <div className="mt-5 flex justify-end gap-3"><button type="button" disabled={busy} className="rounded-xl border border-[#e5e8f0] px-4 py-2 text-sm font-semibold focus-visible:outline-2" onClick={onClose}>Cancel</button><button type="button" disabled={busy} className="rounded-xl bg-[#273238] px-4 py-2 text-sm font-semibold text-white focus-visible:outline-2 disabled:opacity-50" onClick={() => { void confirm() }}>{busy ? 'Saving…' : 'Save Correction'}</button></div>
  </Modal>
}
