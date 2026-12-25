import type { ReactNode } from 'react'
import { X } from 'lucide-react'
import type { ApiCourse } from '../../services/courseService'
import type { CourseDraft, GroupDraft, PlanningDraft, PrerequisiteDraft, SourceDraft, StudyPlanDraft } from '../../types/enrollmentPlanning'
import { GRADE_LABELS, GROUP_TYPES, PLAN_TERMS, PREREQUISITE_KINDS, TARGET_TYPES } from '../../types/enrollmentPlanning'
import { groupTypeLabels, newCourse, newGroup, newPrerequisite, newStudyPlanRow, planTermLabels, prerequisiteKindLabels, targetTypeLabels } from '../../utils/enrollmentPlanning'
import { Badge } from '../campus/CampusUi'

// Editor of a planning rule draft (spec 48, section 5): term and program credit limits, requirement groups with their
// courses, prerequisite rules and (D102) the study plan by year and semester. Every rule keeps its source page and section; a printed code that matches no course
// stays as printed until the administrator types a known course code.

const cell = 'w-full min-w-0 rounded-lg border-[1.25px] border-[#e5e8f0] bg-white px-2 py-1 text-[12.5px] text-[#17213c] focus-visible:outline-2 disabled:bg-[#f7f8fc]'
const addButton = 'mt-2 rounded-lg border-[1.25px] border-dashed border-[#cbd5e1] px-3 py-1.5 text-xs font-semibold text-[#17213c] hover:bg-[#f7f8fc] focus-visible:outline-2 disabled:opacity-50'
const removeButton = 'flex size-7 shrink-0 items-center justify-center rounded-md border-[1.25px] border-[#fca5a5] text-[#ef4444] hover:bg-[#fef2f2] focus-visible:outline-2 disabled:opacity-40'
const COURSE_LIST = 'planning-course-codes'

function Labeled({ label, children, className = '' }: { label: string; children: ReactNode; className?: string }) {
  return <label className={`block min-w-0 text-[11px] font-semibold text-[#68728a] ${className}`}><span className="mb-1 block">{label}</span>{children}</label>
}

function SourceInputs({ value, onChange, label, disabled, compact = false }: { value: SourceDraft; onChange: (value: SourceDraft) => void; label: string; disabled: boolean; compact?: boolean }) {
  const page = <input aria-label={`${label} source page`} inputMode="numeric" placeholder="Page" value={value.page} disabled={disabled} onChange={event => onChange({ ...value, page: event.target.value })} className={`${cell} ${compact ? 'w-16' : ''}`} />
  const section = <input aria-label={`${label} source section`} placeholder="Section heading" value={value.section} disabled={disabled} onChange={event => onChange({ ...value, section: event.target.value })} className={cell} />
  if (compact) return <><td className="px-1.5 py-1.5">{page}</td><td className="px-1.5 py-1.5">{section}</td></>
  return <div className="grid grid-cols-[80px_1fr] gap-2"><Labeled label="Source page">{page}</Labeled><Labeled label="Source section">{section}</Labeled></div>
}

/** Resolves a typed course code against the course directory. */
function resolve(code: string, courses: ApiCourse[] | null) {
  const match = courses?.find(course => course.code.toLowerCase() === code.trim().toLowerCase())
  return match ? { courseId: Number(match.id), courseName: match.name } : { courseId: null, courseName: null }
}

function CourseState({ courseId, name, printed }: { courseId: number | null; name: string | null; printed: string }) {
  if (courseId != null) return <span className="text-[12px] text-[#17213c]">{name ?? `Course #${courseId}`}</span>
  return <Badge bg="#fef3c7" text="#b45309">{printed ? `Unresolved: ${printed}` : 'Unresolved'}</Badge>
}

export default function PlanningDraftEditor({ draft, onChange, readOnly, courses }: { draft: PlanningDraft; onChange: (draft: PlanningDraft) => void; readOnly: boolean; courses: ApiCourse[] | null }) {
  const patch = (next: Partial<PlanningDraft>) => onChange({ ...draft, ...next })
  const setGroup = (index: number, next: Partial<GroupDraft>) => patch({ groups: draft.groups.map((group, i) => i === index ? { ...group, ...next } : group) })
  const setCourse = (groupIndex: number, courseIndex: number, next: Partial<CourseDraft>) => setGroup(groupIndex, { courses: draft.groups[groupIndex].courses.map((course, i) => i === courseIndex ? { ...course, ...next } : course) })
  const setRule = (index: number, next: Partial<PrerequisiteDraft>) => patch({ prerequisites: draft.prerequisites.map((rule, i) => i === index ? { ...rule, ...next } : rule) })
  const setPlanRow = (index: number, next: Partial<StudyPlanDraft>) => patch({ studyPlan: draft.studyPlan.map((entry, i) => i === index ? { ...entry, ...next } : entry) })
  const pools = draft.groups.filter(group => group.type === 'ELECTIVE_POOL' && group.code.trim())

  return <div className="space-y-5">
    <datalist id={COURSE_LIST}>{(courses ?? []).map(course => <option key={course.id} value={course.code}>{course.name}</option>)}</datalist>
    <fieldset disabled={readOnly} className="min-w-0">
      <legend className="mb-2 font-display text-[13px] font-bold text-[#17213c]">Credit limits</legend>
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="space-y-2 rounded-xl border-[1.25px] border-[#e5e8f0] p-3"><Labeled label="Maximum credits per term"><input inputMode="numeric" value={draft.maxCreditsPerTerm} onChange={event => patch({ maxCreditsPerTerm: event.target.value })} className={cell} placeholder="e.g. 22" /></Labeled><SourceInputs label="Maximum credits per term" disabled={readOnly} value={draft.maxCreditsSource} onChange={value => patch({ maxCreditsSource: value })} /></div>
        <div className="space-y-2 rounded-xl border-[1.25px] border-[#e5e8f0] p-3"><Labeled label="Program total credits"><input inputMode="numeric" value={draft.programTotalCredits} onChange={event => patch({ programTotalCredits: event.target.value })} className={cell} placeholder="e.g. 132" /></Labeled><SourceInputs label="Program total credits" disabled={readOnly} value={draft.programTotalSource} onChange={value => patch({ programTotalSource: value })} /></div>
      </div>
    </fieldset>

    <fieldset disabled={readOnly} className="min-w-0">
      <legend className="mb-2 font-display text-[13px] font-bold text-[#17213c]">Requirement groups ({draft.groups.length})</legend>
      {!draft.groups.length && <p className="text-xs text-[#68728a]">No requirement groups yet.</p>}
      <div className="space-y-3">{draft.groups.map((group, groupIndex) => {
        const name = `Group ${groupIndex + 1}`
        const needsValue = group.targetType === 'CREDITS' || group.targetType === 'COURSE_COUNT'
        return <div key={group.key} className="rounded-xl border-[1.25px] border-[#e5e8f0] p-3">
          <div className="mb-2 flex items-center justify-between gap-2"><h3 className="text-[13px] font-bold">{name}{group.name ? ` · ${group.name}` : ''}</h3>{!readOnly && <button type="button" aria-label={`Remove ${name}`} className={removeButton} onClick={() => patch({ groups: draft.groups.filter((_, i) => i !== groupIndex) })}><X size={14} /></button>}</div>
          <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-5">
            <Labeled label="Code"><input value={group.code} onChange={event => setGroup(groupIndex, { code: event.target.value })} className={cell} /></Labeled>
            <Labeled label="Name" className="xl:col-span-2"><input value={group.name} onChange={event => setGroup(groupIndex, { name: event.target.value })} className={cell} /></Labeled>
            <Labeled label="Type"><select value={group.type} onChange={event => setGroup(groupIndex, { type: event.target.value, ...(event.target.value === 'UNSUPPORTED' ? { targetType: 'NONE', targetValue: '' } : {}) })} className={cell}>{!(GROUP_TYPES as readonly string[]).includes(group.type) && <option value={group.type}>{group.type || 'Select…'}</option>}{GROUP_TYPES.map(type => <option key={type} value={type}>{groupTypeLabels[type]}</option>)}</select></Labeled>
            <Labeled label="Target"><div className="flex gap-1.5"><select aria-label={`${name} target type`} value={group.targetType} onChange={event => setGroup(groupIndex, { targetType: event.target.value, ...(event.target.value === 'CREDITS' || event.target.value === 'COURSE_COUNT' ? {} : { targetValue: '' }) })} className={cell}>{!(TARGET_TYPES as readonly string[]).includes(group.targetType) && <option value={group.targetType}>{group.targetType || 'Select…'}</option>}{TARGET_TYPES.map(type => <option key={type} value={type}>{targetTypeLabels[type]}</option>)}</select>
              {needsValue && <input aria-label={`${name} target value`} inputMode="numeric" value={group.targetValue} placeholder="Value" onChange={event => setGroup(groupIndex, { targetValue: event.target.value })} className={`${cell} w-20`} />}</div></Labeled>
          </div>
          <div className="mt-2"><SourceInputs label={name} disabled={readOnly} value={group.source} onChange={value => setGroup(groupIndex, { source: value })} /></div>
          {group.type !== 'UNSUPPORTED' && <div className="mt-3 overflow-x-auto"><table className="w-full min-w-[720px] text-left text-[12.5px]"><caption className="sr-only">Courses of {name}</caption>
            <thead className="text-[10.5px] font-bold tracking-[0.04em] text-[#68728a] uppercase"><tr><th scope="col" className="px-1.5 py-1">Course code</th><th scope="col" className="px-1.5 py-1">Course</th><th scope="col" className="px-1.5 py-1">Printed code</th><th scope="col" className="px-1.5 py-1">Page</th><th scope="col" className="px-1.5 py-1">Section</th><th scope="col" className="px-1.5 py-1"><span className="sr-only">Remove</span></th></tr></thead>
            <tbody>{group.courses.map((course, courseIndex) => <tr key={course.key} className="border-t border-[#eef0f5]">
              <td className="px-1.5 py-1.5"><input aria-label={`${name} course ${courseIndex + 1} code`} list={COURSE_LIST} value={course.courseCode} onChange={event => setCourse(groupIndex, courseIndex, { courseCode: event.target.value, ...resolve(event.target.value, courses) })} className={`${cell} w-32`} /></td>
              <td className="px-1.5 py-1.5"><CourseState courseId={course.courseId} name={course.courseName} printed={course.printedCode} /></td>
              <td className="px-1.5 py-1.5 font-mono text-[12px] text-[#68728a]">{course.printedCode || '—'}</td>
              <SourceInputs compact label={`${name} course ${courseIndex + 1}`} disabled={readOnly} value={course.source} onChange={value => setCourse(groupIndex, courseIndex, { source: value })} />
              <td className="px-1.5 py-1.5">{!readOnly && <button type="button" aria-label={`Remove course ${courseIndex + 1} from ${name}`} className={removeButton} onClick={() => setGroup(groupIndex, { courses: group.courses.filter((_, i) => i !== courseIndex) })}><X size={13} /></button>}</td>
            </tr>)}</tbody>
          </table>
            {!group.courses.length && <p className="px-1.5 py-1 text-xs text-[#68728a]">No courses in this group.</p>}
            {!readOnly && <button type="button" className={addButton} onClick={() => setGroup(groupIndex, { courses: [...group.courses, newCourse()] })}>+ Add course</button>}
          </div>}
        </div>
      })}</div>
      {!readOnly && <button type="button" className={addButton} onClick={() => patch({ groups: [...draft.groups, newGroup()] })}>+ Add requirement group</button>}
    </fieldset>

    <fieldset disabled={readOnly} className="min-w-0">
      <legend className="mb-2 font-display text-[13px] font-bold text-[#17213c]">Prerequisite rules ({draft.prerequisites.length})</legend>
      <div className="overflow-x-auto"><table className="w-full min-w-[980px] text-left text-[12.5px]"><caption className="sr-only">Prerequisite rules</caption>
        <thead className="text-[10.5px] font-bold tracking-[0.04em] text-[#68728a] uppercase"><tr>{['Course', 'Rule', 'Requires course', 'Min. grade', 'Text in document', 'Page', 'Section'].map(label => <th key={label} scope="col" className="px-1.5 py-1">{label}</th>)}<th scope="col" className="px-1.5 py-1"><span className="sr-only">Remove</span></th></tr></thead>
        <tbody>{draft.prerequisites.map((rule, index) => {
          const name = `Prerequisite ${index + 1}`
          return <tr key={rule.key} className="border-t border-[#eef0f5] align-top">
            <td className="px-1.5 py-1.5"><input aria-label={`${name} course code`} list={COURSE_LIST} value={rule.courseCode} onChange={event => { const found = resolve(event.target.value, courses); setRule(index, { courseCode: event.target.value, courseId: found.courseId }) }} className={`${cell} w-28`} />{rule.courseId == null && rule.courseCode && <span className="mt-0.5 block text-[10.5px] text-[#b45309]">Unresolved</span>}</td>
            <td className="px-1.5 py-1.5"><select aria-label={`${name} kind`} value={rule.kind} onChange={event => setRule(index, { kind: event.target.value })} className={`${cell} w-44`}>{!(PREREQUISITE_KINDS as readonly string[]).includes(rule.kind) && <option value={rule.kind}>{rule.kind || 'Select…'}</option>}{PREREQUISITE_KINDS.map(kind => <option key={kind} value={kind}>{prerequisiteKindLabels[kind]}</option>)}</select></td>
            <td className="px-1.5 py-1.5">{rule.kind === 'REQUIRES' ? <><input aria-label={`${name} required course code`} list={COURSE_LIST} value={rule.prerequisiteCourseCode} onChange={event => setRule(index, { prerequisiteCourseCode: event.target.value, prerequisiteCourseId: resolve(event.target.value, courses).courseId })} className={`${cell} w-28`} />{rule.prerequisiteCourseId == null && rule.prerequisiteCourseCode && <span className="mt-0.5 block text-[10.5px] text-[#b45309]">Unresolved</span>}</> : <span className="text-[#68728a]">—</span>}</td>
            <td className="px-1.5 py-1.5">{rule.kind === 'REQUIRES' ? <select aria-label={`${name} minimum grade`} value={rule.minimumGrade} onChange={event => setRule(index, { minimumGrade: event.target.value })} className={`${cell} w-20`}><option value="">Any pass</option>{GRADE_LABELS.map(grade => <option key={grade} value={grade}>{grade}</option>)}</select> : <span className="text-[#68728a]">—</span>}</td>
            <td className="px-1.5 py-1.5"><input aria-label={`${name} text in document`} value={rule.rawText} onChange={event => setRule(index, { rawText: event.target.value })} className={`${cell} w-52`} /></td>
            <SourceInputs compact label={name} disabled={readOnly} value={rule.source} onChange={value => setRule(index, { source: value })} />
            <td className="px-1.5 py-1.5">{!readOnly && <button type="button" aria-label={`Remove ${name}`} className={removeButton} onClick={() => patch({ prerequisites: draft.prerequisites.filter((_, i) => i !== index) })}><X size={13} /></button>}</td>
          </tr>
        })}</tbody>
      </table></div>
      {!draft.prerequisites.length && <p className="text-xs text-[#68728a]">No prerequisite rules yet.</p>}
      {!readOnly && <button type="button" className={addButton} onClick={() => patch({ prerequisites: [...draft.prerequisites, newPrerequisite()] })}>+ Add prerequisite rule</button>}
    </fieldset>

    <fieldset disabled={readOnly} className="min-w-0">
      <legend className="mb-1 font-display text-[13px] font-bold text-[#17213c]">Study plan ({draft.studyPlan.length})</legend>
      <p className="mb-2 text-xs text-[#68728a]">The year and semester the curriculum suggests for each course. The assistant recommends courses in this order (what is behind first); it is not a limit. An elective slot reserves credits of an elective pool for that semester.</p>
      <div className="overflow-x-auto"><table className="w-full min-w-[980px] text-left text-[12.5px]"><caption className="sr-only">Study plan</caption>
        <thead className="text-[10.5px] font-bold tracking-[0.04em] text-[#68728a] uppercase"><tr>{['Year', 'Semester', 'Row', 'Course or elective pool', 'Title', 'Credits', 'Page', 'Section'].map(label => <th key={label} scope="col" className="px-1.5 py-1">{label}</th>)}<th scope="col" className="px-1.5 py-1"><span className="sr-only">Remove</span></th></tr></thead>
        <tbody>{draft.studyPlan.map((entry, index) => {
          const name = `Study plan row ${index + 1}`
          const slot = entry.kind === 'SLOT'
          return <tr key={entry.key} className="border-t border-[#eef0f5] align-top">
            <td className="px-1.5 py-1.5"><input aria-label={`${name} year`} inputMode="numeric" value={entry.year} placeholder="1" onChange={event => setPlanRow(index, { year: event.target.value })} className={`${cell} w-14`} /></td>
            <td className="px-1.5 py-1.5"><select aria-label={`${name} semester`} value={entry.term} onChange={event => setPlanRow(index, { term: event.target.value })} className={`${cell} w-28`}>{!(PLAN_TERMS as readonly string[]).includes(entry.term) && <option value={entry.term}>{entry.term || 'Select…'}</option>}{PLAN_TERMS.map(term => <option key={term} value={term}>{planTermLabels[term]}</option>)}</select></td>
            <td className="px-1.5 py-1.5"><select aria-label={`${name} kind`} value={entry.kind} onChange={event => setPlanRow(index, event.target.value === 'SLOT' ? { kind: 'SLOT', courseId: null, courseCode: '', courseName: null } : { kind: 'COURSE', groupCode: '', printedTitle: '', printedCredits: '' })} className={`${cell} w-32`}><option value="COURSE">Course</option><option value="SLOT">Elective slot</option></select></td>
            <td className="px-1.5 py-1.5">{slot
              ? <select aria-label={`${name} elective pool`} value={entry.groupCode} onChange={event => setPlanRow(index, { groupCode: event.target.value })} className={`${cell} w-48`}>{!pools.some(pool => pool.code === entry.groupCode) && <option value={entry.groupCode}>{entry.groupCode || 'Select…'}</option>}{pools.map(pool => <option key={pool.key} value={pool.code}>{pool.name ? `${pool.code} — ${pool.name}` : pool.code}</option>)}</select>
              : <><input aria-label={`${name} course code`} list={COURSE_LIST} value={entry.courseCode} onChange={event => { const found = resolve(event.target.value, courses); setPlanRow(index, { courseCode: event.target.value, courseId: found.courseId, courseName: found.courseName }) }} className={`${cell} w-32`} />{entry.courseId == null && entry.courseCode && <span className="mt-0.5 block text-[10.5px] text-[#b45309]">Unresolved</span>}</>}</td>
            <td className="px-1.5 py-1.5">{slot
              ? <input aria-label={`${name} title`} value={entry.printedTitle} placeholder="e.g. Major Elective I" onChange={event => setPlanRow(index, { printedTitle: event.target.value })} className={`${cell} w-48`} />
              : <span className="text-[12px] text-[#17213c]">{entry.courseName ?? '—'}</span>}</td>
            <td className="px-1.5 py-1.5">{slot
              ? <input aria-label={`${name} credits`} inputMode="numeric" value={entry.printedCredits} placeholder="3" onChange={event => setPlanRow(index, { printedCredits: event.target.value })} className={`${cell} w-16`} />
              : <span className="text-[#68728a]">—</span>}</td>
            <SourceInputs compact label={name} disabled={readOnly} value={entry.source} onChange={value => setPlanRow(index, { source: value })} />
            <td className="px-1.5 py-1.5">{!readOnly && <button type="button" aria-label={`Remove ${name}`} className={removeButton} onClick={() => patch({ studyPlan: draft.studyPlan.filter((_, i) => i !== index) })}><X size={13} /></button>}</td>
          </tr>
        })}</tbody>
      </table></div>
      {!draft.studyPlan.length && <p className="text-xs text-[#68728a]">No study plan yet. Without one, the assistant orders the courses by priority only.</p>}
      {!readOnly && <div className="flex flex-wrap gap-2">
        <button type="button" className={addButton} onClick={() => patch({ studyPlan: [...draft.studyPlan, newStudyPlanRow('COURSE')] })}>+ Add course row</button>
        <button type="button" className={addButton} onClick={() => patch({ studyPlan: [...draft.studyPlan, newStudyPlanRow('SLOT')] })}>+ Add elective slot</button>
      </div>}
    </fieldset>
  </div>
}
