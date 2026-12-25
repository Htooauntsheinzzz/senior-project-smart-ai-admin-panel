import type {
  CourseDraft, CurriculumDraft, CurriculumStatus, CurriculumVersion, GpaMethod, GradeDefinition, GradeLabel, GradeRowDraft, GradingScheme, GroupDraft, ImportStatus,
  PlanningDraft, PlanningIssue, PlanningRules, PrerequisiteDraft, RepeatPolicy, ResultFilters, ResultStatus, SchemeDraft, SchemeStatus,
  SourceDraft, SourceRef, StudyPlanDraft, StudyPlanRowKind,
} from '../types/enrollmentPlanning'
import { GRADE_LABELS, PLAN_TERMS } from '../types/enrollmentPlanning'
import { normalizeAcademicYear } from './knowledgeBase'

// Pure helpers of the AI enrollment planning screens (spec 48). No React and no requests, so tests run them directly.

// ---- Labels and badges ----

type BadgeStyle = { label: string; bg: string; text: string }
export const repeatPolicyLabels: Record<RepeatPolicy, string> = {
  ALL_ATTEMPTS: 'All attempts count', LATEST_ATTEMPT: 'Latest attempt counts', BEST_ATTEMPT: 'Best attempt counts',
}
export const repeatPolicyLabel = (policy: RepeatPolicy | null) => policy ? repeatPolicyLabels[policy] : 'Not set'
export const gpaMethodLabels: Record<GpaMethod, string> = { SUBJECT_AVERAGE: 'Average per subject', CREDIT_WEIGHTED: 'Weighted by credits' }
export const gpaMethodHints: Record<GpaMethod, string> = {
  SUBJECT_AVERAGE: 'Every subject counts the same, whatever its credits.',
  CREDIT_WEIGHTED: 'Grade points × credits, divided by the total credits.',
}
export const schemeStatuses: Record<SchemeStatus, BadgeStyle> = {
  DRAFT: { label: 'Draft', bg: '#fef3c7', text: '#b45309' },
  ACTIVE: { label: 'Active', bg: '#d1fae5', text: '#059669' },
  RETIRED: { label: 'Retired', bg: '#f3f4f6', text: '#6b7280' },
}
export const resultStatuses: Record<ResultStatus, BadgeStyle> = {
  DRAFT: { label: 'Draft', bg: '#fef3c7', text: '#b45309' },
  FINALIZED: { label: 'Finalized', bg: '#d1fae5', text: '#059669' },
}
export const curriculumStatuses: Record<CurriculumStatus, BadgeStyle> = {
  ACTIVE: { label: 'Active', bg: '#d1fae5', text: '#059669' },
  ARCHIVED: { label: 'Archived', bg: '#f3f4f6', text: '#6b7280' },
}
export const importStatuses: Record<ImportStatus, BadgeStyle & { help: string }> = {
  NO_SOURCE: { label: 'No planning document', bg: '#f3f4f6', text: '#6b7280', help: 'Choose the curriculum document the planning rules are read from.' },
  SOURCE_NOT_ELIGIBLE: { label: 'Document not usable', bg: '#fee2e2', text: '#dc2626', help: 'The planning document was deleted, archived, unlinked or has no file. Choose another document.' },
  SOURCE_PROCESSING: { label: 'Document processing', bg: '#ede9fe', text: '#7c3aed', help: 'The AI Knowledge Base is still reading the file. This page refreshes by itself.' },
  SOURCE_FAILED: { label: 'Processing failed', bg: '#fee2e2', text: '#dc2626', help: 'The file could not be processed. Retry it in the AI Knowledge Base, or enter the rules by hand below.' },
  IMPORT_PENDING: { label: 'Import pending', bg: '#ede9fe', text: '#7c3aed', help: 'The file is ready and the rules are being imported. This page refreshes by itself.' },
  REVIEW_REQUIRED: { label: 'Review required', bg: '#fef3c7', text: '#b45309', help: 'Check the imported rules, correct them, save the draft and publish.' },
  PUBLISHED: { label: 'Published', bg: '#d1fae5', text: '#059669', help: 'These rules are published. Editing them creates a new draft to review and publish.' },
}
/** States in which the page keeps polling GET planning-rules. */
export const pollingStatuses: readonly ImportStatus[] = ['SOURCE_PROCESSING', 'IMPORT_PENDING']
/** States in which a draft can be saved (the source is eligible and has a file). */
export const editableStatuses: readonly ImportStatus[] = ['SOURCE_FAILED', 'REVIEW_REQUIRED', 'PUBLISHED']
export const groupTypeLabels: Record<string, string> = { MAJOR_REQUIRED: 'Major required', ELECTIVE_POOL: 'Elective pool', UNSUPPORTED: 'Unsupported' }
export const targetTypeLabels: Record<string, string> = { ALL_COURSES: 'All courses', CREDITS: 'Credits', COURSE_COUNT: 'Course count', NONE: 'None' }
export const prerequisiteKindLabels: Record<string, string> = { NONE: 'No prerequisite', REQUIRES: 'Requires course', UNSUPPORTED: 'Unsupported rule' }

export function formatDateTime(value: string | null | undefined) {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return date.toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
}
export function formatDay(value: string | null | undefined) {
  if (!value) return '—'
  const date = new Date(`${value}T00:00:00`)
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
}
export const formatPoint = (value: number | null | undefined) => value == null ? '—' : value.toFixed(2)
export const formatCredits = (value: number | null | undefined) => value == null ? '—' : String(value)
export const displayYear = (value: string | null | undefined) => value ? value.replace('-', '–') : '—'

// ---- Grading schemes ----

/** Suggested flags for a new scheme. Points stay empty: the official values are entered by the administrator. */
export function emptyGradeRows(): GradeRowDraft[] {
  return GRADE_LABELS.map(gradeCode => ({ gradeCode, gradePoint: '', countsInGpa: true, earnsCredit: gradeCode !== 'F', passing: gradeCode !== 'F' }))
}
export const emptySchemeDraft = (): SchemeDraft => ({ code: '', name: '', description: '', repeatPolicy: '', gpaMethod: '', rows: emptyGradeRows() })

/** The scheme's definitions in approved order (A … F); a missing label gets an empty row. */
export function schemeDraftOf(scheme: GradingScheme): SchemeDraft {
  return {
    code: scheme.code, name: scheme.name, description: scheme.description ?? '', repeatPolicy: scheme.repeatPolicy ?? '', gpaMethod: scheme.gpaMethod,
    rows: GRADE_LABELS.map(gradeCode => {
      const found = scheme.definitions.find(row => row.gradeCode === gradeCode)
      return found
        ? { gradeCode, gradePoint: found.gradePoint == null ? '' : found.gradePoint.toFixed(2), countsInGpa: found.countsInGpa, earnsCredit: found.earnsCredit, passing: found.passing }
        : { gradeCode, gradePoint: '', countsInGpa: false, earnsCredit: false, passing: false }
    }),
  }
}

export const orderedDefinitions = <T extends { gradeCode: string }>(rows: T[]) =>
  [...rows].sort((a, b) => gradeOrder(a.gradeCode) - gradeOrder(b.gradeCode))
export const gradeOrder = (code: string) => { const index = GRADE_LABELS.indexOf(code as GradeLabel); return index < 0 ? GRADE_LABELS.length : index }

const POINT_PATTERN = /^\d+(\.\d{1,2})?$/
/** Parses an entered grade point: '' = null, otherwise 0.00–4.00 with at most two decimals. Zero stays zero. */
export function parsePoint(value: string): { value: number | null; error?: string } {
  const text = value.trim()
  if (!text) return { value: null }
  if (!POINT_PATTERN.test(text)) return { value: null, error: 'Use a number from 0.00 to 4.00 with up to two decimals.' }
  const number = Number(text)
  if (number < 0 || number > 4) return { value: null, error: 'Use a number from 0.00 to 4.00 with up to two decimals.' }
  return { value: number }
}

export type SchemeField = 'code' | 'name' | 'description' | 'gpaMethod' | `row-${GradeLabel}`
export function validateScheme(draft: SchemeDraft, creating: boolean): Partial<Record<SchemeField, string>> {
  const errors: Partial<Record<SchemeField, string>> = {}
  if (creating) {
    const code = draft.code.trim()
    if (!code) errors.code = 'Enter a scheme code.'
    else if (code.length > 50 || !/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(code)) errors.code = 'Use up to 50 letters, digits, dots, hyphens or underscores, starting with a letter or digit.'
  }
  if (!draft.name.trim()) errors.name = 'Enter a scheme name.'
  else if (draft.name.trim().length > 150) errors.name = 'Use at most 150 characters.'
  if (draft.description.trim().length > 2000) errors.description = 'Use at most 2,000 characters.'
  if (!draft.gpaMethod) errors.gpaMethod = 'Choose how the GPA is calculated.'
  for (const row of draft.rows) {
    const point = parsePoint(row.gradePoint)
    const key = `row-${row.gradeCode}` as SchemeField
    if (point.error) errors[key] = point.error
    else if (row.countsInGpa && point.value == null) errors[key] = 'A grade that counts in GPA needs a grade point.'
    else if (row.earnsCredit && !row.passing) errors[key] = 'Only a passing grade can award credit.'
  }
  return errors
}

/** What the browser can already tell about activation; the server's activationIssues stay authoritative. */
export function localActivationIssues(rows: GradeRowDraft[]): string[] {
  const issues: string[] = []
  let previous: { code: string; value: number } | null = null
  for (const row of rows) {
    const point = parsePoint(row.gradePoint)
    if (point.value == null) { issues.push(`Grade ${row.gradeCode} has no grade point.`); continue }
    if (previous && point.value >= previous.value) issues.push(`Grade ${row.gradeCode} must have fewer grade points than grade ${previous.code}.`)
    previous = { code: row.gradeCode, value: point.value }
  }
  return issues
}

export function definitionsPayload(rows: GradeRowDraft[]) {
  return rows.map(row => ({ gradeCode: row.gradeCode, gradePoint: parsePoint(row.gradePoint).value, countsInGpa: row.countsInGpa, earnsCredit: row.earnsCredit, passing: row.passing }))
}
export function schemeCreatePayload(draft: SchemeDraft) {
  return { schemeCode: draft.code.trim(), schemeName: draft.name.trim(), description: draft.description.trim() || null, repeatAttemptPolicy: draft.repeatPolicy || null, gpaMethod: draft.gpaMethod || null, definitions: definitionsPayload(draft.rows) }
}
export function schemeUpdatePayload(draft: SchemeDraft) {
  return { schemeName: draft.name.trim(), description: draft.description.trim() || null, repeatAttemptPolicy: draft.repeatPolicy || null, gpaMethod: draft.gpaMethod || null, definitions: definitionsPayload(draft.rows) }
}
export const pointsEntered = (scheme: GradingScheme) => scheme.definitions.filter(row => row.active && row.gradePoint != null).length

// ---- Course results ----

export const emptyResultFilters: ResultFilters = { studentId: '', enrollmentId: '', semesterId: '', status: '' }
const ID = /^[1-9]\d*$/
/** Zero-based page and size plus only the filters that have a value; the API rejects search, sort and empty values. */
export function resultListParams(filters: Partial<ResultFilters>, page: number, size: number) {
  const params: Record<string, string | number> = { page, size }
  for (const key of ['studentId', 'enrollmentId', 'semesterId'] as const) {
    const value = (filters[key] ?? '').trim()
    if (!value) continue
    if (!ID.test(value)) throw new Error('Invalid filter.')
    params[key] = Number(value)
  }
  if (filters.status) params.status = filters.status
  return params
}
export function validateCorrection(reason: string) {
  const text = reason.trim()
  if (!text) return 'Enter the reason for the correction.'
  if (text.length > 500) return 'Use at most 500 characters.'
  return ''
}
/** Enrollment statuses that can carry a course result. */
export const resultEnrollmentStatuses = ['ACTIVE', 'WITHDRAWN'] as const
export const gradeOptions = (grades: GradeDefinition[]) => grades.map(grade => ({ value: grade.id, label: `${grade.gradeCode} (${formatPoint(grade.gradePoint)})` }))
export type PickedStudent = { id: string; code: string; name: string; programId: string | null }
export const pickedStudentOf = (row: { id: number; studentCode: string; firstName: string; lastName: string; programId?: number | null }): PickedStudent =>
  ({ id: String(row.id), code: row.studentCode, name: `${row.firstName} ${row.lastName}`.trim(), programId: row.programId ? String(row.programId) : null })

// ---- Curriculum versions ----

export const emptyCurriculumDraft = (programId = ''): CurriculumDraft => ({ programId, versionCode: '', versionName: '', academicYearLabel: '', description: '', effectiveFrom: '', effectiveTo: '' })
export function curriculumDraftOf(row: CurriculumVersion): CurriculumDraft {
  return { programId: row.programId, versionCode: row.versionCode, versionName: row.versionName, academicYearLabel: displayYear(row.academicYearLabel), description: row.description ?? '', effectiveFrom: row.effectiveFrom ?? '', effectiveTo: row.effectiveTo ?? '' }
}
const DATE = /^\d{4}-\d{2}-\d{2}$/
const validDate = (value: string) => DATE.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`)) && new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value
export type CurriculumField = keyof CurriculumDraft
export function validateCurriculum(draft: CurriculumDraft, creating: boolean): Partial<Record<CurriculumField, string>> {
  const errors: Partial<Record<CurriculumField, string>> = {}
  if (creating && !ID.test(draft.programId)) errors.programId = 'Select a program.'
  if (!draft.versionCode.trim()) errors.versionCode = 'Enter a version code.'
  else if (draft.versionCode.trim().length > 50) errors.versionCode = 'Use at most 50 characters.'
  if (!draft.versionName.trim()) errors.versionName = 'Enter a version name.'
  else if (draft.versionName.trim().length > 200) errors.versionName = 'Use at most 200 characters.'
  if (!normalizeAcademicYear(draft.academicYearLabel)) errors.academicYearLabel = 'Use two consecutive years, e.g. 2025-2026.'
  if (draft.description.trim().length > 5000) errors.description = 'Use at most 5,000 characters.'
  if (draft.effectiveFrom && !validDate(draft.effectiveFrom)) errors.effectiveFrom = 'Enter a valid date.'
  if (draft.effectiveTo && !validDate(draft.effectiveTo)) errors.effectiveTo = 'Enter a valid date.'
  if (!errors.effectiveFrom && !errors.effectiveTo && draft.effectiveFrom && draft.effectiveTo && draft.effectiveTo < draft.effectiveFrom) errors.effectiveTo = 'The end date cannot be before the start date.'
  return errors
}
export function curriculumPayload(draft: CurriculumDraft, creating: boolean) {
  const fields = {
    versionCode: draft.versionCode.trim(), versionName: draft.versionName.trim(), academicYearLabel: normalizeAcademicYear(draft.academicYearLabel) ?? draft.academicYearLabel.trim(),
    description: draft.description.trim() || null, effectiveFrom: draft.effectiveFrom || null, effectiveTo: draft.effectiveTo || null,
  }
  return creating ? { programId: Number(draft.programId), ...fields } : fields
}
export function curriculumListParams(filters: { query?: string; programId?: string; status?: string }, page: number, size: number) {
  const params: Record<string, string | number> = { page, size }
  const search = (filters.query ?? '').trim()
  if (search) params.search = search.slice(0, 200)
  if (filters.programId) { if (!ID.test(filters.programId)) throw new Error('Invalid program.'); params.programId = Number(filters.programId) }
  if (filters.status) params.status = filters.status
  return params
}
export const curriculumTitle = (row: { versionCode: string; versionName: string }) => `${row.versionCode} — ${row.versionName}`

// ---- Planning rules: response → editable draft → PlanningDraftRequest ----

let keySeed = 0
const nextKey = () => `k${++keySeed}`
const sourceDraft = (source: SourceRef | null): SourceDraft => ({ page: source?.page != null ? String(source.page) : '', section: source?.section ?? '' })
const textOf = (value: string | number | null | undefined) => value == null ? '' : String(value)

export function draftFromRules(rules: PlanningRules): PlanningDraft {
  return {
    maxCreditsPerTerm: textOf(rules.maxCreditsPerTerm), maxCreditsSource: sourceDraft(rules.maxCreditsSource),
    programTotalCredits: textOf(rules.programTotalCredits), programTotalSource: sourceDraft(rules.programTotalSource),
    groups: rules.groups.map(group => ({
      key: nextKey(), code: textOf(group.code), name: textOf(group.name), type: textOf(group.type), targetType: textOf(group.targetType),
      targetValue: textOf(group.targetValue), source: sourceDraft(group.source),
      courses: group.courses.map(course => ({ key: nextKey(), courseId: course.courseId, courseCode: textOf(course.courseCode), courseName: course.courseName, printedCode: textOf(course.printedCode), source: sourceDraft(course.source) })),
    })),
    prerequisites: rules.prerequisites.map(rule => ({
      key: nextKey(), courseId: rule.courseId, courseCode: textOf(rule.courseCode), kind: textOf(rule.kind), prerequisiteCourseId: rule.prerequisiteCourseId,
      prerequisiteCourseCode: textOf(rule.prerequisiteCourseCode), minimumGrade: textOf(rule.minimumGrade), rawText: textOf(rule.rawText), source: sourceDraft(rule.source),
    })),
    studyPlan: rules.studyPlan.map(entry => ({
      key: nextKey(), year: textOf(entry.year), term: textOf(entry.term), kind: entry.groupCode ? 'SLOT' as const : 'COURSE' as const, courseId: entry.courseId,
      courseCode: textOf(entry.courseCode ?? entry.printedCode), courseName: entry.courseName, groupCode: textOf(entry.groupCode),
      printedTitle: textOf(entry.printedTitle), printedCredits: textOf(entry.printedCredits), source: sourceDraft(entry.source),
    })),
  }
}

export const emptySource = (): SourceDraft => ({ page: '', section: '' })
export const newGroup = (): GroupDraft => ({ key: nextKey(), code: '', name: '', type: 'MAJOR_REQUIRED', targetType: 'ALL_COURSES', targetValue: '', source: emptySource(), courses: [] })
export const newCourse = (): CourseDraft => ({ key: nextKey(), courseId: null, courseCode: '', courseName: null, printedCode: '', source: emptySource() })
export const newStudyPlanRow = (kind: StudyPlanRowKind = 'COURSE'): StudyPlanDraft => ({ key: nextKey(), year: '', term: '1', kind, courseId: null, courseCode: '', courseName: null, groupCode: '', printedTitle: '', printedCredits: '', source: emptySource() })
export const planTermLabels: Record<string, string> = { '1': 'Semester 1', '2': 'Semester 2', S: 'Summer' }
export const newPrerequisite = (): PrerequisiteDraft => ({ key: nextKey(), courseId: null, courseCode: '', kind: 'REQUIRES', prerequisiteCourseId: null, prerequisiteCourseCode: '', minimumGrade: '', rawText: '', source: emptySource() })

const blankToNull = (value: string) => value.trim() ? value.trim() : null
const wholeOrNull = (value: string) => { const text = value.trim(); return /^\d+$/.test(text) ? Number(text) : null }
function sourcePayload(source: SourceDraft) {
  const page = wholeOrNull(source.page), section = blankToNull(source.section)
  return page == null && section == null ? null : { page, section }
}

/** Explicit mapping to PlanningDraftRequest. Unresolved printed codes, source pages and sections are kept as they are. */
export function draftPayload(draft: PlanningDraft, revision: number) {
  return {
    revision,
    maxCreditsPerTerm: wholeOrNull(draft.maxCreditsPerTerm), maxCreditsSource: sourcePayload(draft.maxCreditsSource),
    programTotalCredits: wholeOrNull(draft.programTotalCredits), programTotalSource: sourcePayload(draft.programTotalSource),
    groups: draft.groups.map(group => ({
      code: blankToNull(group.code), name: blankToNull(group.name), type: blankToNull(group.type), targetType: blankToNull(group.targetType),
      targetValue: wholeOrNull(group.targetValue), source: sourcePayload(group.source),
      courses: group.courses.map(course => ({ courseId: course.courseId, courseCode: blankToNull(course.courseCode), printedCode: blankToNull(course.printedCode), source: sourcePayload(course.source) })),
    })),
    prerequisites: draft.prerequisites.map(rule => ({
      courseId: rule.courseId, courseCode: blankToNull(rule.courseCode), kind: blankToNull(rule.kind),
      prerequisiteCourseId: rule.kind === 'REQUIRES' ? rule.prerequisiteCourseId : null, prerequisiteCourseCode: rule.kind === 'REQUIRES' ? blankToNull(rule.prerequisiteCourseCode) : null,
      minimumGrade: rule.kind === 'REQUIRES' ? blankToNull(rule.minimumGrade) : null, rawText: blankToNull(rule.rawText), source: sourcePayload(rule.source),
    })),
    // D102: always sent, so a removed row is removed; an empty list removes the study plan.
    studyPlan: draft.studyPlan.map(entry => entry.kind === 'SLOT'
      ? { year: wholeOrNull(entry.year), term: blankToNull(entry.term), courseId: null, courseCode: null, groupCode: blankToNull(entry.groupCode),
          printedTitle: blankToNull(entry.printedTitle), printedCredits: wholeOrNull(entry.printedCredits), source: sourcePayload(entry.source) }
      : { year: wholeOrNull(entry.year), term: blankToNull(entry.term), courseId: entry.courseId, courseCode: blankToNull(entry.courseCode), groupCode: null,
          printedTitle: null, printedCredits: null, source: sourcePayload(entry.source) }),
  }
}

/** Two drafts are the same request (keys of rows are ignored). */
export const sameDraft = (a: PlanningDraft, b: PlanningDraft) => JSON.stringify(draftPayload(a, 0)) === JSON.stringify(draftPayload(b, 0))

/** Simple checks before a save; the server validates the rules and answers with issues. */
export function draftProblems(draft: PlanningDraft): string[] {
  const problems: string[] = []
  const number = (value: string, label: string) => { if (value.trim() && !/^\d+$/.test(value.trim())) problems.push(`${label} must be a whole number.`) }
  number(draft.maxCreditsPerTerm, 'Maximum credits per term')
  number(draft.programTotalCredits, 'Program total credits')
  if (draft.groups.length > 50) problems.push('Use at most 50 requirement groups.')
  if (draft.prerequisites.length > 1000) problems.push('Use at most 1,000 prerequisite rules.')
  draft.groups.forEach((group, index) => {
    number(group.targetValue, `Group ${index + 1} target value`)
    if (group.courses.length > 500) problems.push(`Group ${index + 1} has more than 500 courses.`)
    for (const source of [group.source, ...group.courses.map(course => course.source)]) number(source.page, `A source page in group ${index + 1}`)
  })
  draft.prerequisites.forEach((rule, index) => number(rule.source.page, `Prerequisite ${index + 1} source page`))
  if (draft.studyPlan.length > 300) problems.push('Use at most 300 study plan rows.')
  draft.studyPlan.forEach((entry, index) => {
    const label = `Study plan row ${index + 1}`
    const year = entry.year.trim()
    if (!/^\d+$/.test(year) || Number(year) < 1 || Number(year) > 10) problems.push(`${label} needs a year from 1 to 10.`)
    if (!(PLAN_TERMS as readonly string[]).includes(entry.term)) problems.push(`${label} needs semester 1, 2 or Summer.`)
    if (entry.kind === 'SLOT' && !entry.groupCode.trim()) problems.push(`${label} needs the elective pool of the slot.`)
    if (entry.kind === 'COURSE' && !entry.courseCode.trim()) problems.push(`${label} needs a course code.`)
    number(entry.printedCredits, `${label} credits`)
    number(entry.source.page, `${label} source page`)
  })
  return [...new Set(problems)]
}

export function issueCounts(issues: PlanningIssue[]) {
  return { errors: issues.filter(issue => issue.severity === 'ERROR').length, warnings: issues.filter(issue => issue.severity === 'WARNING').length, info: issues.filter(issue => issue.severity === 'INFO').length }
}
export function issueLocation(issue: PlanningIssue) {
  return [issue.page != null ? `page ${issue.page}` : '', issue.section ? `“${issue.section}”` : '', issue.printedCode ? `printed code ${issue.printedCode}` : ''].filter(Boolean).join(', ')
}
/** Field paths such as groups[0].courses[2].courseCode in words. */
export function fieldLabel(field: string | null) {
  if (!field) return ''
  return field.replace(/groups\[(\d+)\]/g, (_, n) => `Group ${Number(n) + 1}`).replace(/courses\[(\d+)\]/g, (_, n) => `course ${Number(n) + 1}`)
    .replace(/prerequisites\[(\d+)\]/g, (_, n) => `Prerequisite ${Number(n) + 1}`)
    .replace(/studyPlan\[(\d+)\]/g, (_, n) => `Study plan row ${Number(n) + 1}`).replace(/\./g, ' › ')
}

// ---- Errors ----

interface ApiErrorShape { response?: { status?: number; data?: { code?: string; message?: string } } }
const planningMessages: Record<string, string> = {
  GRADING_SCHEME_NOT_FOUND: 'This grading scheme no longer exists. Reload the list.',
  GRADING_SCHEME_CODE_EXISTS: 'A grading scheme with this code already exists.',
  GRADING_SCHEME_IN_USE: 'Finalized results use this grading scheme, so it can no longer be changed. Create a new scheme instead.',
  GRADE_LABEL_NOT_APPROVED: 'Only the approved grades A, B+, B, C+, C, D and F can be configured.',
  GRADE_DEFINITION_NOT_FOUND: 'The selected grade no longer exists. Reload the grade choices.',
  GRADE_DEFINITION_NOT_USABLE: 'The selected grade belongs to a scheme that is not active any more. Reload the grade choices.',
  COURSE_RESULT_NOT_FOUND: 'This course result no longer exists. Reload the list.',
  COURSE_RESULT_ALREADY_EXISTS: 'This enrollment already has a course result.',
  COURSE_RESULT_ALREADY_FINALIZED: 'This course result is already finalized.',
  COURSE_RESULT_ENROLLMENT_NOT_ELIGIBLE: 'Only an active or withdrawn enrollment can carry a course result.',
  CORRECTION_REASON_REQUIRED: 'A finalized result can be corrected only with a reason.',
  CURRICULUM_NOT_FOUND: 'This curriculum version no longer exists. Reload the list.',
  CURRICULUM_VERSION_DUPLICATE: 'This version code already exists for the program.',
  CURRICULUM_ALREADY_ACTIVE: 'This curriculum version is already active.',
  CURRICULUM_INVALID_PROGRAM: 'The program does not exist or is inactive.',
  CURRICULUM_INVALID_STATUS_TRANSITION: 'The curriculum version cannot change to this status. Reload the list.',
  DOCUMENT_NOT_FOUND: 'The knowledge document no longer exists.',
  PLANNING_DOCUMENT_NOT_LINKED: 'The document is not linked to this curriculum version, or it is archived.',
  PLANNING_SOURCE_NOT_SET: 'Choose a planning document first.',
  PLANNING_SOURCE_NOT_ELIGIBLE: 'The planning document was deleted, archived, unlinked or has no file. Choose another document.',
  PLANNING_REVISION_STALE: 'The planning rules changed on the server or their file was replaced.',
  PLANNING_RULES_NOT_VALID: 'The planning rules still have errors. Correct the draft, save it and publish again.',
  CURRICULUM_PROGRAM_MISMATCH: "This curriculum version does not belong to the student's program.",
  STUDENT_NOT_FOUND: 'The student no longer exists.',
  ENROLLMENT_NOT_FOUND: 'The enrollment no longer exists.',
}
/** Backend messages that are safe and specific (they name the grade or the rule), shown as they are. */
const serverWorded = new Set(['VALIDATION_ERROR', 'GRADING_SCHEME_NOT_COMPLETE', 'GRADE_POINT_OUT_OF_RANGE'])

export const errorCode = (error: unknown) => (error as ApiErrorShape)?.response?.data?.code ?? ''
export const errorStatus = (error: unknown) => (error as ApiErrorShape)?.response?.status
export const isForbidden = (error: unknown) => errorStatus(error) === 403

export function planningError(error: unknown, fallback = 'The request could not be completed. Try again.') {
  const response = (error as ApiErrorShape)?.response
  if (!response) return error instanceof Error && error.message && !/network/i.test(error.message) ? error.message : 'The server could not be reached. Check your connection and try again.'
  const { status, data } = response
  if (status === 401) return 'Your session expired. Sign in again.'
  if (status === 403) return 'You do not have permission for this. Ask a Super Admin or an Admin if you need it.'
  if (data?.code && planningMessages[data.code]) return planningMessages[data.code]
  if (data?.code && serverWorded.has(data.code) && typeof data.message === 'string' && data.message.length < 600) return data.message
  if (status === 400) return 'The request is invalid. Check the entered values.'
  if (status === 404) return 'The record no longer exists. Reload and try again.'
  if (status === 409) return 'The record changed in the meantime. Reload and try again.'
  return fallback
}
