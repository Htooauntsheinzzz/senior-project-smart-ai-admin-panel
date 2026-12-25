import apiClient from '../api/apiClient'
import type {
  CurriculumDraft, CurriculumFilters, CurriculumStatus, CurriculumVersion, ImportStatus, Paged, PlanningCourse, PlanningDraft, PlanningGroup, PlanningIssue,
  PlanningPrerequisite, PlanningRules, PlanningSource, PlanningStudyPlanEntry, SourceRef, StudentCurriculum,
} from '../types/enrollmentPlanning'
import { IMPORT_STATUSES } from '../types/enrollmentPlanning'
import { curriculumListParams, curriculumPayload, draftPayload } from '../utils/enrollmentPlanning'

// Curriculum versions, their planning rules and a student's curriculum assignment (spec 48, sections 4 to 6).
// Base /api/v1/admin. Responses are checked and mapped here.

type Row = Record<string, unknown>
const bad = () => new Error('Unexpected curriculum response.')
const object = (value: unknown): Row => { if (!value || typeof value !== 'object' || Array.isArray(value)) throw bad(); return value as Row }
const id = (value: unknown) => { if (!Number.isSafeInteger(value) || Number(value) <= 0) throw bad(); return String(value) }
const optionalId = (value: unknown) => value == null ? null : id(value)
const text = (value: unknown) => { if (typeof value !== 'string') throw bad(); return value }
const optionalText = (value: unknown) => typeof value === 'string' ? value : null
const count = (value: unknown) => Number.isSafeInteger(value) && Number(value) >= 0 ? Number(value) : 0
const optionalNumber = (value: unknown) => typeof value === 'number' && Number.isFinite(value) ? value : null
const pathId = (value: string) => { if (!/^[1-9]\d*$/.test(value) || !Number.isSafeInteger(Number(value))) throw new Error('Invalid ID.'); return value }

export function mapCurriculum(value: unknown): CurriculumVersion {
  const row = object(value)
  if (row.status !== 'ACTIVE' && row.status !== 'ARCHIVED') throw bad()
  return {
    id: id(row.id), programId: id(row.programId), programCode: optionalText(row.programCode) ?? '', programName: optionalText(row.programName) ?? '',
    departmentName: optionalText(row.departmentName), versionCode: text(row.versionCode), versionName: text(row.versionName),
    academicYearLabel: text(row.academicYearLabel), description: optionalText(row.description), effectiveFrom: optionalText(row.effectiveFrom),
    effectiveTo: optionalText(row.effectiveTo), status: row.status as CurriculumStatus, documentCount: count(row.documentCount),
    createdAt: optionalText(row.createdAt), updatedAt: optionalText(row.updatedAt),
  }
}

export async function getCurriculums(filters: Partial<CurriculumFilters>, page: number, size: number, signal?: AbortSignal): Promise<Paged<CurriculumVersion>> {
  const { data } = await apiClient.get('/curriculums', { params: curriculumListParams(filters, page, size), signal })
  const body = object(data)
  if (!Array.isArray(body.content)) throw bad()
  return { rows: body.content.map(mapCurriculum), page: count(body.page), totalElements: count(body.totalElements), totalPages: count(body.totalPages) }
}
/** Every version of one program (active and archived), for the student assignment picker. */
export async function getProgramCurriculums(programId: string, signal?: AbortSignal) {
  const rows: CurriculumVersion[] = []
  for (let page = 0; page < 10; page++) {
    const result = await getCurriculums({ programId }, page, 100, signal)
    rows.push(...result.rows)
    if (page + 1 >= result.totalPages) break
  }
  return rows
}
/** The program's active version other than `exceptId`, which an activation archives. */
export async function getActiveCurriculum(programId: string, exceptId?: string, signal?: AbortSignal) {
  const result = await getCurriculums({ programId, status: 'ACTIVE' }, 0, 5, signal)
  return result.rows.find(row => row.id !== exceptId) ?? null
}
export async function getCurriculum(curriculumId: string, signal?: AbortSignal) {
  const { data } = await apiClient.get(`/curriculums/${pathId(curriculumId)}`, { signal })
  return mapCurriculum(data)
}
export async function createCurriculum(draft: CurriculumDraft) {
  const { data } = await apiClient.post('/curriculums', curriculumPayload(draft, true))
  return mapCurriculum(data)
}
export async function updateCurriculum(curriculumId: string, draft: CurriculumDraft) {
  const { data } = await apiClient.put(`/curriculums/${pathId(curriculumId)}`, curriculumPayload(draft, false))
  return mapCurriculum(data)
}
export async function setCurriculumStatus(curriculumId: string, action: 'activate' | 'archive') {
  const { data } = await apiClient.patch(`/curriculums/${pathId(curriculumId)}/${action}`)
  return mapCurriculum(data)
}

// ---- Planning rules ----

const source = (value: unknown): SourceRef | null => {
  if (value == null) return null
  const row = object(value)
  return { page: optionalNumber(row.page), section: optionalText(row.section) }
}
const courseOf = (value: unknown): PlanningCourse => {
  const row = object(value)
  return {
    courseId: optionalNumber(row.courseId), courseCode: optionalText(row.courseCode), courseName: optionalText(row.courseName), creditHours: optionalNumber(row.creditHours),
    printedCode: optionalText(row.printedCode), printedTitle: optionalText(row.printedTitle), printedCredits: optionalNumber(row.printedCredits), source: source(row.source),
  }
}
const groupOf = (value: unknown): PlanningGroup => {
  const row = object(value)
  return {
    id: optionalNumber(row.id), code: optionalText(row.code), name: optionalText(row.name), type: optionalText(row.type), targetType: optionalText(row.targetType),
    targetValue: optionalNumber(row.targetValue), source: source(row.source), courses: Array.isArray(row.courses) ? row.courses.map(courseOf) : [],
  }
}
const prerequisiteOf = (value: unknown): PlanningPrerequisite => {
  const row = object(value)
  return {
    courseId: optionalNumber(row.courseId), courseCode: optionalText(row.courseCode), kind: optionalText(row.kind), prerequisiteCourseId: optionalNumber(row.prerequisiteCourseId),
    prerequisiteCourseCode: optionalText(row.prerequisiteCourseCode), minimumGrade: optionalText(row.minimumGrade), rawText: optionalText(row.rawText), source: source(row.source),
  }
}
const studyPlanOf = (value: unknown): PlanningStudyPlanEntry => {
  const row = object(value)
  return {
    year: optionalNumber(row.year), term: optionalText(row.term), courseId: optionalNumber(row.courseId), courseCode: optionalText(row.courseCode),
    courseName: optionalText(row.courseName), creditHours: optionalNumber(row.creditHours), groupCode: optionalText(row.groupCode),
    printedCode: optionalText(row.printedCode), printedTitle: optionalText(row.printedTitle), printedCredits: optionalNumber(row.printedCredits), source: source(row.source),
  }
}
const issueOf = (value: unknown): PlanningIssue => {
  const row = object(value)
  const severity = row.severity === 'ERROR' || row.severity === 'WARNING' ? row.severity : 'INFO'
  return { code: optionalText(row.code) ?? '', severity, field: optionalText(row.field), message: optionalText(row.message) ?? '', page: optionalNumber(row.page), section: optionalText(row.section), printedCode: optionalText(row.printedCode) }
}
const sourceOf = (value: unknown): PlanningSource | null => {
  if (value == null) return null
  const row = object(value)
  return {
    documentId: optionalId(row.documentId), documentTitle: optionalText(row.documentTitle), eligible: row.eligible === true, fileId: optionalId(row.fileId),
    fileRevisionNumber: optionalNumber(row.fileRevisionNumber), originalFilename: optionalText(row.originalFilename), processingStatus: optionalText(row.processingStatus),
  }
}

export function mapRules(value: unknown): PlanningRules {
  const row = object(value)
  if (!IMPORT_STATUSES.includes(row.importStatus as ImportStatus)) throw bad()
  return {
    curriculumVersionId: id(row.curriculumVersionId), importStatus: row.importStatus as ImportStatus, serving: row.serving === true, source: sourceOf(row.source),
    ruleSetId: optionalId(row.ruleSetId), revision: count(row.revision), ruleSetStatus: optionalText(row.ruleSetStatus), origin: optionalText(row.origin),
    maxCreditsPerTerm: optionalNumber(row.maxCreditsPerTerm), maxCreditsSource: source(row.maxCreditsSource),
    programTotalCredits: optionalNumber(row.programTotalCredits), programTotalSource: source(row.programTotalSource),
    groups: Array.isArray(row.groups) ? row.groups.map(groupOf) : [], prerequisites: Array.isArray(row.prerequisites) ? row.prerequisites.map(prerequisiteOf) : [],
    studyPlan: Array.isArray(row.studyPlan) ? row.studyPlan.map(studyPlanOf) : [],
    issues: Array.isArray(row.issues) ? row.issues.map(issueOf) : [], importedAt: optionalText(row.importedAt), reviewedAt: optionalText(row.reviewedAt), publishedAt: optionalText(row.publishedAt),
  }
}

export async function getPlanningRules(curriculumId: string, signal?: AbortSignal) {
  const { data } = await apiClient.get(`/curriculums/${pathId(curriculumId)}/planning-rules`, { signal })
  return mapRules(data)
}
/** The backend resolves the document's current file revision. */
export async function setPlanningSource(curriculumId: string, documentId: string) {
  const { data } = await apiClient.put(`/curriculums/${pathId(curriculumId)}/planning-source`, { documentId: Number(pathId(documentId)) })
  return mapRules(data)
}
export async function savePlanningDraft(curriculumId: string, draft: PlanningDraft, revision: number) {
  const { data } = await apiClient.put(`/curriculums/${pathId(curriculumId)}/planning-rules/draft`, draftPayload(draft, revision))
  return mapRules(data)
}
export async function publishPlanningRules(curriculumId: string, revision: number) {
  const { data } = await apiClient.post(`/curriculums/${pathId(curriculumId)}/planning-rules/publish`, { revision })
  return mapRules(data)
}

// ---- Student curriculum assignment ----

export function mapAssignment(value: unknown): StudentCurriculum {
  const row = object(value)
  return {
    studentId: id(row.studentId), studentCode: optionalText(row.studentCode) ?? '', programId: optionalId(row.programId), curriculumVersionId: optionalId(row.curriculumVersionId),
    versionCode: optionalText(row.versionCode), versionName: optionalText(row.versionName), academicYearLabel: optionalText(row.academicYearLabel), assignedAt: optionalText(row.assignedAt),
  }
}
export async function getStudentCurriculum(studentId: string, signal?: AbortSignal) {
  const { data } = await apiClient.get(`/students/${pathId(studentId)}/curriculum-version`, { signal })
  return mapAssignment(data)
}
/** null clears the assignment. */
export async function assignStudentCurriculum(studentId: string, curriculumVersionId: string | null) {
  const { data } = await apiClient.put(`/students/${pathId(studentId)}/curriculum-version`, { curriculumVersionId: curriculumVersionId == null ? null : Number(pathId(curriculumVersionId)) })
  return mapAssignment(data)
}
