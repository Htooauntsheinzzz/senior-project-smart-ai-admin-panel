// AI enrollment planning (spec 48): grading schemes, course results, curriculum versions, planning rules and the
// student's curriculum assignment. Shapes of /api/v1/admin/academic/**, /curriculums/** and
// /students/{id}/curriculum-version as the pages use them; the services map and check the raw responses.

export const GRADE_LABELS = ['A', 'B+', 'B', 'C+', 'C', 'D', 'F'] as const
export type GradeLabel = typeof GRADE_LABELS[number]

export const REPEAT_POLICIES = ['ALL_ATTEMPTS', 'LATEST_ATTEMPT', 'BEST_ATTEMPT'] as const
export type RepeatPolicy = typeof REPEAT_POLICIES[number]
/** D99: SUBJECT_AVERAGE = sum of grade points / subjects; CREDIT_WEIGHTED = sum of points x credits / credits. */
export const GPA_METHODS = ['SUBJECT_AVERAGE', 'CREDIT_WEIGHTED'] as const
export type GpaMethod = typeof GPA_METHODS[number]
export type SchemeStatus = 'DRAFT' | 'ACTIVE' | 'RETIRED'

export interface GradeDefinition {
  id: string
  schemeId: string
  schemeCode: string
  gradeCode: string
  /** null = not entered yet (a draft scheme). 0 is a real value. */
  gradePoint: number | null
  countsInGpa: boolean
  earnsCredit: boolean
  passing: boolean
  active: boolean
}

export interface GradingScheme {
  id: string
  code: string
  name: string
  description: string | null
  /** null = the official retake rule is not configured yet. */
  repeatPolicy: RepeatPolicy | null
  /** D99; schemes saved before it are CREDIT_WEIGHTED. */
  gpaMethod: GpaMethod
  status: SchemeStatus
  active: boolean
  inUse: boolean
  editable: boolean
  activationIssues: string[]
  definitions: GradeDefinition[]
  activatedAt: string | null
  updatedAt: string | null
}

/** One editable row of the grade table. gradePoint is the typed text ('' = not entered). */
export interface GradeRowDraft {
  gradeCode: GradeLabel
  gradePoint: string
  countsInGpa: boolean
  earnsCredit: boolean
  passing: boolean
}

export interface SchemeDraft {
  code: string
  name: string
  description: string
  repeatPolicy: RepeatPolicy | ''
  /** '' only on a new scheme until the administrator chooses. */
  gpaMethod: GpaMethod | ''
  rows: GradeRowDraft[]
}

export type ResultStatus = 'DRAFT' | 'FINALIZED'

export interface CourseResult {
  id: string
  enrollmentId: string
  studentId: string
  studentCode: string
  courseId: string
  courseCode: string
  courseName: string
  sectionId: string
  sectionNumber: string
  semesterId: string
  schemeCode: string
  gradeDefinitionId: string
  gradeCode: string
  gradePoint: number | null
  creditsAttempted: number | null
  status: ResultStatus
  finalizedAt: string | null
  updatedAt: string | null
}

export interface ResultFilters {
  studentId: string
  enrollmentId: string
  semesterId: string
  status: ResultStatus | ''
}

export interface Paged<T> { rows: T[]; page: number; totalElements: number; totalPages: number }

export type CurriculumStatus = 'ACTIVE' | 'ARCHIVED'

export interface CurriculumVersion {
  id: string
  programId: string
  programCode: string
  programName: string
  departmentName: string | null
  versionCode: string
  versionName: string
  academicYearLabel: string
  description: string | null
  effectiveFrom: string | null
  effectiveTo: string | null
  status: CurriculumStatus
  documentCount: number
  createdAt: string | null
  updatedAt: string | null
}

export interface CurriculumDraft {
  programId: string
  versionCode: string
  versionName: string
  academicYearLabel: string
  description: string
  effectiveFrom: string
  effectiveTo: string
}

export interface CurriculumFilters { query: string; programId: string; status: CurriculumStatus | '' }

export const IMPORT_STATUSES = ['NO_SOURCE', 'SOURCE_NOT_ELIGIBLE', 'SOURCE_PROCESSING', 'SOURCE_FAILED', 'IMPORT_PENDING', 'REVIEW_REQUIRED', 'PUBLISHED'] as const
export type ImportStatus = typeof IMPORT_STATUSES[number]
export const GROUP_TYPES = ['MAJOR_REQUIRED', 'ELECTIVE_POOL', 'UNSUPPORTED'] as const
export type GroupType = typeof GROUP_TYPES[number]
export const TARGET_TYPES = ['ALL_COURSES', 'CREDITS', 'COURSE_COUNT', 'NONE'] as const
export type TargetType = typeof TARGET_TYPES[number]
export const PREREQUISITE_KINDS = ['NONE', 'REQUIRES', 'UNSUPPORTED'] as const
export type PrerequisiteKind = typeof PREREQUISITE_KINDS[number]
/** D102: the semesters of a study plan row: 1, 2 or S (summer). */
export const PLAN_TERMS = ['1', '2', 'S'] as const
export type PlanTerm = typeof PLAN_TERMS[number]

export interface SourceRef { page: number | null; section: string | null }

export interface PlanningCourse {
  courseId: number | null
  courseCode: string | null
  courseName: string | null
  creditHours: number | null
  printedCode: string | null
  printedTitle: string | null
  printedCredits: number | null
  source: SourceRef | null
}

export interface PlanningGroup {
  id: number | null
  code: string | null
  name: string | null
  type: string | null
  targetType: string | null
  targetValue: number | null
  source: SourceRef | null
  courses: PlanningCourse[]
}

export interface PlanningPrerequisite {
  courseId: number | null
  courseCode: string | null
  kind: string | null
  prerequisiteCourseId: number | null
  prerequisiteCourseCode: string | null
  minimumGrade: string | null
  rawText: string | null
  source: SourceRef | null
}

/**
 * D102: one row of the curriculum's study plan ("3 Years Plan"): a course (courseId) or an elective slot of a pool
 * (groupCode, with the slot's printed credits). The assistant uses it as the order of the courses, not as a limit.
 */
export interface PlanningStudyPlanEntry {
  year: number | null
  term: string | null
  courseId: number | null
  courseCode: string | null
  courseName: string | null
  creditHours: number | null
  groupCode: string | null
  printedCode: string | null
  printedTitle: string | null
  printedCredits: number | null
  source: SourceRef | null
}

export interface PlanningIssue {
  code: string
  severity: 'ERROR' | 'WARNING' | 'INFO'
  field: string | null
  message: string
  page: number | null
  section: string | null
  printedCode: string | null
}

export interface PlanningSource {
  documentId: string | null
  documentTitle: string | null
  eligible: boolean
  fileId: string | null
  fileRevisionNumber: number | null
  originalFilename: string | null
  processingStatus: string | null
}

export interface PlanningRules {
  curriculumVersionId: string
  importStatus: ImportStatus
  serving: boolean
  source: PlanningSource | null
  ruleSetId: string | null
  revision: number
  ruleSetStatus: string | null
  origin: string | null
  maxCreditsPerTerm: number | null
  maxCreditsSource: SourceRef | null
  programTotalCredits: number | null
  programTotalSource: SourceRef | null
  groups: PlanningGroup[]
  prerequisites: PlanningPrerequisite[]
  studyPlan: PlanningStudyPlanEntry[]
  issues: PlanningIssue[]
  importedAt: string | null
  reviewedAt: string | null
  publishedAt: string | null
}

// ---- Editable draft (strings for inputs; mapped explicitly to PlanningDraftRequest) ----

export interface SourceDraft { page: string; section: string }
export interface CourseDraft { key: string; courseId: number | null; courseCode: string; courseName: string | null; printedCode: string; source: SourceDraft }
export interface GroupDraft { key: string; code: string; name: string; type: string; targetType: string; targetValue: string; source: SourceDraft; courses: CourseDraft[] }
export interface PrerequisiteDraft {
  key: string; courseId: number | null; courseCode: string; kind: string; prerequisiteCourseId: number | null; prerequisiteCourseCode: string
  minimumGrade: string; rawText: string; source: SourceDraft
}
export type StudyPlanRowKind = 'COURSE' | 'SLOT'
export interface StudyPlanDraft {
  key: string; year: string; term: string; kind: StudyPlanRowKind; courseId: number | null; courseCode: string; courseName: string | null
  groupCode: string; printedTitle: string; printedCredits: string; source: SourceDraft
}
export interface PlanningDraft {
  maxCreditsPerTerm: string
  maxCreditsSource: SourceDraft
  programTotalCredits: string
  programTotalSource: SourceDraft
  groups: GroupDraft[]
  prerequisites: PrerequisiteDraft[]
  studyPlan: StudyPlanDraft[]
}

export interface StudentCurriculum {
  studentId: string
  studentCode: string
  programId: string | null
  curriculumVersionId: string | null
  versionCode: string | null
  versionName: string | null
  academicYearLabel: string | null
  assignedAt: string | null
}
