import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import Drawer from '../ui/Drawer'
import type { CourseResult, GradeDefinition } from '../../types/enrollmentPlanning'
import { createCourseResult, findResultByEnrollment, updateCourseResult } from '../../services/academicResultService'
import { emptyEnrollmentQuery, getEnrollments, type EnrollmentRow } from '../../services/enrollmentService'
import { errorCode, formatPoint, gradeOptions, planningError, resultEnrollmentStatuses } from '../../utils/enrollmentPlanning'
import { Field, SelectInput } from '../campus/CampusUi'
import StudentSearch from './StudentSearch'
import type { PickedStudent } from '../../utils/enrollmentPlanning'
import { DefinitionList, ErrorText, TextLink, drawerButton, smallButton } from './PlanningUi'

// Enter Result / Change Grade drawer of Course Results (spec 48, section 3). A new result: pick the student, then one
// of their enrollments (course, term and section tell repeat attempts apart), then a grade of the active scheme. The
// page asks GET course-results?enrollmentId= first and opens the existing result instead of creating a second one.
// Saving stores a DRAFT; finalizing is a separate confirmed step on the page.

export default function CourseResultForm({ result, grades, gradeError, canOpenSchemes, semesterName, onClose, onSaved, onOpenExisting }: {
  result?: CourseResult; grades: GradeDefinition[] | null; gradeError: string; canOpenSchemes: boolean; semesterName: (id: string) => string
  onClose: () => void; onSaved: (saved: CourseResult, operation: 'created' | 'updated') => void; onOpenExisting: (existing: CourseResult, note: string) => void
}) {
  const formId = useId()
  const [student, setStudent] = useState<PickedStudent | null>(null)
  const [enrollments, setEnrollments] = useState<{ studentId: string; rows?: EnrollmentRow[]; error?: string } | null>(null)
  const [enrollment, setEnrollment] = useState<EnrollmentRow | null>(null)
  const [existing, setExisting] = useState<{ enrollmentId: string; result?: CourseResult | null; error?: string } | null>(null)
  const [gradeId, setGradeId] = useState(result?.gradeDefinitionId ?? '')
  const [failure, setFailure] = useState('')
  const [pending, setPending] = useState(false)
  const lock = useRef(false)

  useEffect(() => {
    if (!student) return
    const controller = new AbortController()
    getEnrollments({ ...emptyEnrollmentQuery, studentId: student.id }, 0, 100, controller.signal)
      .then(page => { if (!controller.signal.aborted) setEnrollments({ studentId: student.id, rows: page.content }) })
      .catch(error => { if (!controller.signal.aborted) setEnrollments({ studentId: student.id, error: planningError(error) }) })
    return () => controller.abort()
  }, [student])

  useEffect(() => {
    if (!enrollment) return
    const controller = new AbortController()
    const enrollmentId = String(enrollment.id)
    findResultByEnrollment(enrollmentId, controller.signal)
      .then(found => { if (!controller.signal.aborted) setExisting({ enrollmentId, result: found }) })
      .catch(error => { if (!controller.signal.aborted) setExisting({ enrollmentId, error: planningError(error) }) })
    return () => controller.abort()
  }, [enrollment])

  const studentRows = student && enrollments?.studentId === student.id ? enrollments : null
  const check = enrollment && existing?.enrollmentId === String(enrollment.id) ? existing : null
  const gradeMissing = grades !== null && grades.length === 0
  const ready = result ? !!gradeId : !!(enrollment && check && !check.error && !check.result && gradeId)

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (lock.current || !ready) return
    lock.current = true; setPending(true); setFailure('')
    try {
      if (result) onSaved(await updateCourseResult(result.id, gradeId), 'updated')
      else onSaved(await createCourseResult(String(enrollment!.id), gradeId), 'created')
    } catch (error) {
      if (!result && errorCode(error) === 'COURSE_RESULT_ALREADY_EXISTS') {
        try {
          const found = await findResultByEnrollment(String(enrollment!.id))
          if (found) { onOpenExisting(found, 'This enrollment already had a result, so it was opened instead.'); return }
        } catch { /* fall through to the message */ }
      }
      setFailure(planningError(error)); lock.current = false; setPending(false)
    }
  }

  const gradeField = <Field id={`${formId}-grade`} label="Grade" required hint={result ? undefined : 'Grades of the active grading scheme.'}>
    <SelectInput id={`${formId}-grade`} value={gradeId} onChange={setGradeId} disabled={!grades || gradeMissing} required
      placeholder={grades ? (gradeMissing ? 'No active grades' : 'Select grade…') : gradeError ? 'Grades unavailable' : 'Loading grades…'} options={gradeOptions(grades ?? [])} />
    {gradeError && !grades && <p className="mt-1 text-xs text-[#d80255]">{gradeError}</p>}
    {gradeMissing && <p className="mt-1 text-xs leading-5 text-[#92400e]">No grading scheme is active, so there are no grades to choose. {canOpenSchemes ? <TextLink to="/admin/grading-schemes">Open Grading Schemes</TextLink> : 'Ask an administrator who manages academic results to activate one.'}</p>}
  </Field>

  return <Drawer width={480} title={result ? 'Change Draft Grade' : 'Enter Course Result'} busy={pending} onClose={() => { if (!lock.current) onClose() }}
    description={result ? 'The result stays a draft until you finalize it.' : 'Choose the student and the enrollment, then the grade. The result is saved as a draft.'}
    footer={<>
      <button type="submit" form={formId} disabled={pending || !ready} className={`${drawerButton} bg-linear-[165deg,#273238,#1a2329] text-white`}><img src="/assets/figma/faculty-check.svg" width="14" height="14" alt="" />{pending ? 'Saving…' : 'Save Draft'}</button>
      <button type="button" disabled={pending} onClick={onClose} className={`${drawerButton} border-[1.25px] border-[#e5e8f0]`}>Cancel</button>
    </>}>
    <ErrorText>{failure}</ErrorText>
    <form id={formId} onSubmit={submit} noValidate className="mt-1">
      <fieldset disabled={pending} className="grid min-w-0 grid-cols-1 gap-4">
        {result ? <DefinitionList rows={[['Student', result.studentCode], ['Course', `${result.courseCode} ${result.courseName}`], ['Section', result.sectionNumber || '—'], ['Semester', semesterName(result.semesterId)], ['Current grade', `${result.gradeCode} (${formatPoint(result.gradePoint)})`]]} /> : <>
          <Field id={`${formId}-student`} label="Student" required>
            <StudentSearch value={student} onChange={next => { setStudent(next); setEnrollment(null); setExisting(null) }} />
          </Field>
          {student && <fieldset className="min-w-0"><legend className="mb-1.5 text-xs leading-[18px] font-semibold text-[#17213c]">Enrollment <span aria-hidden="true" className="text-[#d80255]">*</span></legend>
            {!studentRows ? <p role="status" className="text-xs text-[#68728a]">Loading enrollments…</p>
              : studentRows.error ? <p role="alert" className="text-xs text-[#d80255]">{studentRows.error} <button type="button" className="underline" onClick={() => setStudent({ ...student })}>Retry</button></p>
                : !studentRows.rows?.length ? <p role="status" className="text-xs text-[#68728a]">This student has no enrollments.</p>
                  : <div className="max-h-72 space-y-1.5 overflow-y-auto pr-1">{studentRows.rows.map(row => {
                    const eligible = (resultEnrollmentStatuses as readonly string[]).includes(row.status)
                    const chosen = enrollment?.id === row.id
                    return <label key={row.id} className={`flex cursor-pointer items-start gap-2.5 rounded-xl border-[1.25px] px-3 py-2 text-[13px] ${chosen ? 'border-[#273238] bg-[#f7f8fc]' : 'border-[#e5e8f0]'} ${eligible ? '' : 'cursor-not-allowed opacity-55'}`}>
                      <input type="radio" name={`${formId}-enrollment`} disabled={!eligible} checked={chosen} onChange={() => { setEnrollment(row); setExisting(null) }} className="mt-1 size-4 accent-[#273238]" />
                      <span className="min-w-0"><span className="font-semibold">{row.courseCode}</span> {row.courseName}
                        <span className="block text-[11.5px] text-[#68728a]">{row.semesterNameEn} · Section {row.sectionNumber} · {row.status.charAt(0) + row.status.slice(1).toLowerCase()}{eligible ? '' : ' (cannot carry a result)'}</span></span>
                    </label>
                  })}</div>}
          </fieldset>}
          {enrollment && (!check ? <p role="status" className="text-xs text-[#68728a]">Checking for an existing result…</p>
            : check.error ? <p role="alert" className="text-xs text-[#d80255]">{check.error}</p>
              : check.result && <div role="status" className="rounded-xl border border-[#fde68a] bg-[#fffbeb] px-3.5 py-2.5 text-[13px] text-[#92400e]">
                This enrollment already has a {check.result.status === 'FINALIZED' ? 'finalized' : 'draft'} result ({check.result.gradeCode}). A second result cannot be created.
                <button type="button" className={`${smallButton} mt-2 block`} onClick={() => onOpenExisting(check.result!, '')}>Open existing result</button>
              </div>)}
        </>}
        {(result || (check && !check.error && !check.result)) && gradeField}
      </fieldset>
    </form>
  </Drawer>
}
