import apiClient from '../api/apiClient'
import type { CourseResult, GpaMethod, GradeDefinition, GradingScheme, Paged, RepeatPolicy, ResultFilters, ResultStatus, SchemeDraft, SchemeStatus } from '../types/enrollmentPlanning'
import { GPA_METHODS, REPEAT_POLICIES } from '../types/enrollmentPlanning'
import { orderedDefinitions, resultListParams, schemeCreatePayload, schemeUpdatePayload } from '../utils/enrollmentPlanning'

// Grading schemes and course results (spec 48, sections 2 and 3). Base /api/v1/admin/academic. Every response is
// checked and mapped here; IDs are kept as strings like the other services.

type Row = Record<string, unknown>
const bad = () => new Error('Unexpected academic result response.')
const object = (value: unknown): Row => { if (!value || typeof value !== 'object' || Array.isArray(value)) throw bad(); return value as Row }
const id = (value: unknown) => { if (!Number.isSafeInteger(value) || Number(value) <= 0) throw bad(); return String(value) }
const optionalId = (value: unknown) => value == null ? '' : id(value)
const text = (value: unknown) => { if (typeof value !== 'string') throw bad(); return value }
const optionalText = (value: unknown) => typeof value === 'string' ? value : null
const decimal = (value: unknown) => typeof value === 'number' && Number.isFinite(value) ? value : typeof value === 'string' && value.trim() !== '' && Number.isFinite(Number(value)) ? Number(value) : null
const count = (value: unknown) => Number.isSafeInteger(value) && Number(value) >= 0 ? Number(value) : 0
const pathId = (value: string) => { if (!/^[1-9]\d*$/.test(value) || !Number.isSafeInteger(Number(value))) throw new Error('Invalid ID.'); return value }

export function mapDefinition(value: unknown): GradeDefinition {
  const row = object(value)
  return {
    id: id(row.id), schemeId: optionalId(row.gradingSchemeId), schemeCode: optionalText(row.gradingSchemeCode) ?? '', gradeCode: text(row.gradeCode),
    gradePoint: decimal(row.gradePoint), countsInGpa: row.countsInGpa === true, earnsCredit: row.earnsCredit === true, passing: row.passing === true, active: row.active !== false,
  }
}

const schemeStatuses: SchemeStatus[] = ['DRAFT', 'ACTIVE', 'RETIRED']
export function mapScheme(value: unknown): GradingScheme {
  const row = object(value)
  const status = schemeStatuses.includes(row.status as SchemeStatus) ? row.status as SchemeStatus : row.active === true ? 'ACTIVE' : 'DRAFT'
  return {
    id: id(row.id), code: text(row.schemeCode), name: text(row.schemeName), description: optionalText(row.description),
    repeatPolicy: REPEAT_POLICIES.includes(row.repeatAttemptPolicy as RepeatPolicy) ? row.repeatAttemptPolicy as RepeatPolicy : null,
    // D99: missing (older backend) means the credit-weighted average the backend always used.
    gpaMethod: GPA_METHODS.includes(row.gpaMethod as GpaMethod) ? row.gpaMethod as GpaMethod : 'CREDIT_WEIGHTED',
    status, active: row.active === true, inUse: row.inUse === true, editable: row.editable === true,
    activationIssues: Array.isArray(row.activationIssues) ? row.activationIssues.filter((issue): issue is string => typeof issue === 'string') : [],
    definitions: Array.isArray(row.definitions) ? orderedDefinitions(row.definitions.map(mapDefinition)) : [],
    activatedAt: optionalText(row.activatedAt), updatedAt: optionalText(row.updatedAt),
  }
}

export async function getGradingSchemes(signal?: AbortSignal): Promise<GradingScheme[]> {
  const { data } = await apiClient.get('/academic/grading-schemes', { signal })
  if (!Array.isArray(data)) throw bad()
  return data.map(mapScheme)
}
export async function getGradingScheme(schemeId: string, signal?: AbortSignal) {
  const { data } = await apiClient.get(`/academic/grading-schemes/${pathId(schemeId)}`, { signal })
  return mapScheme(data)
}
export async function createGradingScheme(draft: SchemeDraft) {
  const { data } = await apiClient.post('/academic/grading-schemes', schemeCreatePayload(draft))
  return mapScheme(data)
}
export async function updateGradingScheme(schemeId: string, draft: SchemeDraft) {
  const { data } = await apiClient.put(`/academic/grading-schemes/${pathId(schemeId)}`, schemeUpdatePayload(draft))
  return mapScheme(data)
}
/** The one change a scheme in use accepts: supplying its missing retake rule. */
export async function setRepeatPolicy(schemeId: string, policy: RepeatPolicy | null) {
  const { data } = await apiClient.put(`/academic/grading-schemes/${pathId(schemeId)}/repeat-policy`, { repeatAttemptPolicy: policy })
  return mapScheme(data)
}
export async function activateGradingScheme(schemeId: string) {
  const { data } = await apiClient.post(`/academic/grading-schemes/${pathId(schemeId)}/activate`)
  return mapScheme(data)
}
/** The grades of the active scheme, A to F. Result entry sends their IDs. */
export async function getActiveGradeDefinitions(signal?: AbortSignal): Promise<GradeDefinition[]> {
  const { data } = await apiClient.get('/academic/grading-schemes/active-definitions', { signal })
  if (!Array.isArray(data)) throw bad()
  return orderedDefinitions(data.map(mapDefinition))
}

const resultStatuses: ResultStatus[] = ['DRAFT', 'FINALIZED']
export function mapResult(value: unknown): CourseResult {
  const row = object(value)
  if (!resultStatuses.includes(row.resultStatus as ResultStatus)) throw bad()
  return {
    id: id(row.id), enrollmentId: id(row.enrollmentId), studentId: id(row.studentId), studentCode: text(row.studentCode),
    courseId: optionalId(row.courseId), courseCode: optionalText(row.courseCode) ?? '', courseName: optionalText(row.courseName) ?? '',
    sectionId: optionalId(row.courseSectionId), sectionNumber: optionalText(row.sectionNumber) ?? '', semesterId: optionalId(row.semesterId),
    schemeCode: optionalText(row.gradingSchemeCode) ?? '', gradeDefinitionId: id(row.gradeDefinitionId), gradeCode: text(row.gradeCode),
    gradePoint: decimal(row.gradePoint), creditsAttempted: decimal(row.creditsAttempted), status: row.resultStatus as ResultStatus,
    finalizedAt: optionalText(row.finalizedAt), updatedAt: optionalText(row.updatedAt),
  }
}

export async function getCourseResults(filters: Partial<ResultFilters>, page: number, size: number, signal?: AbortSignal): Promise<Paged<CourseResult>> {
  const { data } = await apiClient.get('/academic/course-results', { params: resultListParams(filters, page, size), signal })
  const body = object(data)
  if (!Array.isArray(body.content)) throw bad()
  return { rows: body.content.map(mapResult), page: count(body.page), totalElements: count(body.totalElements), totalPages: count(body.totalPages) }
}
/** The result of one enrollment, or null. Asked before creating one, and after a duplicate conflict. */
export async function findResultByEnrollment(enrollmentId: string, signal?: AbortSignal) {
  const page = await getCourseResults({ enrollmentId }, 0, 1, signal)
  return page.rows[0] ?? null
}
export async function createCourseResult(enrollmentId: string, gradeDefinitionId: string) {
  const { data } = await apiClient.post('/academic/course-results', { enrollmentId: Number(pathId(enrollmentId)), gradeDefinitionId: Number(pathId(gradeDefinitionId)) })
  return mapResult(data)
}
export async function updateCourseResult(resultId: string, gradeDefinitionId: string, correctionReason?: string) {
  const body: Record<string, unknown> = { gradeDefinitionId: Number(pathId(gradeDefinitionId)) }
  if (correctionReason !== undefined) body.correctionReason = correctionReason.trim()
  const { data } = await apiClient.put(`/academic/course-results/${pathId(resultId)}`, body)
  return mapResult(data)
}
export async function finalizeCourseResult(resultId: string) {
  const { data } = await apiClient.post(`/academic/course-results/${pathId(resultId)}/finalize`)
  return mapResult(data)
}
