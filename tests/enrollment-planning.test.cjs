const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const ts = require('typescript')

// Spec 48, AI enrollment planning: src/utils/enrollmentPlanning.ts helpers and the requests of
// src/services/academicResultService.ts, curriculumService.ts and the curriculum additions of knowledgeService.ts.
// Same harness as the other service tests (TypeScript transpiled, apiClient stubbed).
function harness() {
  const calls = [], cache = new Map()
  let handler = async () => ({ data: undefined })
  const api = Object.fromEntries(['get', 'post', 'put', 'patch', 'delete'].map(method => [method, async (...args) => { calls.push({ method, args }); return handler(method, ...args) }]))
  function load(file) {
    file = path.resolve(__dirname, '..', file)
    if (!path.extname(file)) file += '.ts'
    if (cache.has(file)) return cache.get(file).exports
    const module = { exports: {} }; cache.set(file, module)
    const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText
    const localRequire = name => name.includes('apiClient') ? { __esModule: true, default: api } : name === 'lucide-react' ? new Proxy({}, { get: () => () => null }) : load(path.resolve(path.dirname(file), name))
    vm.runInThisContext(`(function(require,module,exports){${code}\n})`)(localRequire, module, module.exports)
    return module.exports
  }
  return { calls, load, respond: next => { handler = next } }
}
const err = (status, code, message) => Object.assign(new Error('x'), { response: { status, data: { code, message } } })
const rows = (draft, points) => draft.rows.map((row, i) => ({ ...row, gradePoint: points[i] }))

test('grade points: 0.00–4.00, two decimals, zero kept, GPA grades need points, credit needs a pass', () => {
  const u = harness().load('src/utils/enrollmentPlanning')
  assert.deepEqual(u.parsePoint(''), { value: null })
  assert.deepEqual(u.parsePoint('0'), { value: 0 })
  assert.deepEqual(u.parsePoint('3.25'), { value: 3.25 })
  assert.ok(u.parsePoint('4.01').error)
  assert.ok(u.parsePoint('3.333').error)
  assert.ok(u.parsePoint('-1').error)
  const draft = u.emptySchemeDraft()
  assert.deepEqual(draft.rows.map(row => row.gradeCode), ['A', 'B+', 'B', 'C+', 'C', 'D', 'F'])
  const errors = u.validateScheme({ ...draft, code: 'bad code', name: '' }, true)
  assert.ok(errors.code && errors.name && errors['row-A'], 'empty GPA points are rejected')
  assert.equal(draft.gpaMethod, '', 'a new scheme starts without a GPA method')
  assert.match(u.validateScheme(draft, true).gpaMethod, /GPA/)
  const full = { ...draft, code: 'TST-2026', name: 'TST grading', gpaMethod: 'SUBJECT_AVERAGE', rows: rows(draft, ['4', '3.5', '3', '2.5', '2', '1', '0']) }
  assert.deepEqual(u.validateScheme(full, true), {})
  assert.deepEqual(u.localActivationIssues(full.rows), [])
  const creditWithoutPass = { ...full, rows: full.rows.map(row => row.gradeCode === 'F' ? { ...row, earnsCredit: true, passing: false } : row) }
  assert.match(u.validateScheme(creditWithoutPass, true)['row-F'], /passing/)
  assert.deepEqual(u.localActivationIssues(rows(draft, ['4', '3.5', '3.5', '2.5', '2', '1', ''])), ['Grade B must have fewer grade points than grade B+.', 'Grade F has no grade point.'])
  const payload = u.schemeCreatePayload(full)
  assert.equal(payload.definitions[6].gradePoint, 0, 'zero stays a number, not null')
  assert.equal(payload.repeatAttemptPolicy, null, 'an unset policy is sent as null')
  assert.equal(payload.gpaMethod, 'SUBJECT_AVERAGE')
  assert.deepEqual(Object.keys(u.schemeUpdatePayload(full)).sort(), ['definitions', 'description', 'gpaMethod', 'repeatAttemptPolicy', 'schemeName'])
  assert.equal(u.schemeUpdatePayload({ ...full, gpaMethod: 'CREDIT_WEIGHTED' }).gpaMethod, 'CREDIT_WEIGHTED')
})

test('grading scheme service maps responses in A–F order and calls the documented endpoints', async () => {
  const h = harness()
  const s = h.load('src/services/academicResultService')
  const scheme = { id: 3, schemeCode: 'TST-2026', schemeName: 'TST', description: null, repeatAttemptPolicy: null, status: 'DRAFT', active: false, inUse: false, editable: true, activationIssues: ['Grade A has no grade point.'],
    definitions: [{ id: 12, gradingSchemeId: 3, gradeCode: 'F', gradePoint: 0, countsInGpa: true, earnsCredit: false, passing: false, active: true }, { id: 11, gradingSchemeId: 3, gradeCode: 'A', gradePoint: null, countsInGpa: false, earnsCredit: false, passing: false, active: true }] }
  h.respond(async (method, url) => ({ data: url.endsWith('grading-schemes') && method === 'get' ? [scheme] : scheme }))
  const [mapped] = await s.getGradingSchemes()
  assert.deepEqual(mapped.definitions.map(row => row.gradeCode), ['A', 'F'])
  assert.equal(mapped.definitions[1].gradePoint, 0)
  assert.equal(mapped.repeatPolicy, null)
  assert.equal(mapped.gpaMethod, 'CREDIT_WEIGHTED', 'a response without gpaMethod is the credit-weighted default')
  assert.equal(s.mapScheme({ ...scheme, gpaMethod: 'SUBJECT_AVERAGE' }).gpaMethod, 'SUBJECT_AVERAGE')
  assert.equal(harness().load('src/utils/enrollmentPlanning').schemeDraftOf(s.mapScheme({ ...scheme, gpaMethod: 'SUBJECT_AVERAGE' })).gpaMethod, 'SUBJECT_AVERAGE', 'editing shows the current method')
  await s.setRepeatPolicy('3', 'BEST_ATTEMPT')
  await s.activateGradingScheme('3')
  await s.getActiveGradeDefinitions().catch(() => {})
  assert.deepEqual(h.calls.slice(1, 3).map(call => [call.method, call.args[0], call.args[1]]), [
    ['put', '/academic/grading-schemes/3/repeat-policy', { repeatAttemptPolicy: 'BEST_ATTEMPT' }],
    ['post', '/academic/grading-schemes/3/activate', undefined],
  ])
  await assert.rejects(() => s.getGradingScheme('../1'))
})

test('course results: only non-empty filters, zero-based page, create / correct / finalize bodies', async () => {
  const h = harness()
  const u = h.load('src/utils/enrollmentPlanning')
  assert.deepEqual(u.resultListParams({ studentId: '', enrollmentId: '', semesterId: '4', status: '' }, 0, 10), { page: 0, size: 10, semesterId: 4 })
  assert.throws(() => u.resultListParams({ studentId: 'abc' }, 0, 10))
  assert.equal(u.validateCorrection('  '), 'Enter the reason for the correction.')
  assert.match(u.validateCorrection('x'.repeat(501)), /500/)
  assert.equal(u.validateCorrection('Re-marked'), '')
  const s = h.load('src/services/academicResultService')
  const result = { id: 9, enrollmentId: 41, studentId: 5, studentCode: 'TST-6500001', courseId: 2, courseCode: 'TST101', courseName: 'Intro', courseSectionId: 7, sectionNumber: '01', semesterId: 1, gradingSchemeCode: 'TST-2026', gradeDefinitionId: 11, gradeCode: 'A', gradePoint: 4, creditsAttempted: null, resultStatus: 'DRAFT' }
  h.respond(async (method) => ({ data: method === 'get' ? { content: [result], page: 0, size: 1, totalElements: 1, totalPages: 1 } : result }))
  const found = await s.findResultByEnrollment('41')
  assert.equal(found.id, '9')
  assert.deepEqual(h.calls[0].args[1].params, { page: 0, size: 1, enrollmentId: 41 })
  await s.createCourseResult('41', '11')
  await s.updateCourseResult('9', '12')
  await s.updateCourseResult('9', '13', '  Re-marked  ')
  await s.finalizeCourseResult('9')
  assert.deepEqual(h.calls.slice(1).map(call => [call.method, call.args[0], call.args[1]]), [
    ['post', '/academic/course-results', { enrollmentId: 41, gradeDefinitionId: 11 }],
    ['put', '/academic/course-results/9', { gradeDefinitionId: 12 }],
    ['put', '/academic/course-results/9', { gradeDefinitionId: 13, correctionReason: 'Re-marked' }],
    ['post', '/academic/course-results/9/finalize', undefined],
  ])
})

test('curriculum versions: validation, payloads without programId on edit, list parameters', async () => {
  const h = harness()
  const u = h.load('src/utils/enrollmentPlanning')
  const draft = { programId: '12', versionCode: 'TST-CS-2026', versionName: 'TST curriculum', academicYearLabel: '2026–2027', description: '', effectiveFrom: '2026-08-01', effectiveTo: '2026-07-01' }
  assert.equal(u.validateCurriculum(draft, true).effectiveTo, 'The end date cannot be before the start date.')
  assert.ok(u.validateCurriculum({ ...draft, academicYearLabel: '2026-2028' }, true).academicYearLabel)
  const ok = { ...draft, effectiveTo: '' }
  assert.deepEqual(u.validateCurriculum(ok, true), {})
  assert.deepEqual(u.curriculumPayload(ok, true), { programId: 12, versionCode: 'TST-CS-2026', versionName: 'TST curriculum', academicYearLabel: '2026-2027', description: null, effectiveFrom: '2026-08-01', effectiveTo: null })
  assert.equal('programId' in u.curriculumPayload(ok, false), false)
  const s = h.load('src/services/curriculumService')
  const row = { id: 5, programId: 12, programCode: 'TST', programName: 'TST Program', versionCode: 'TST-CS-2026', versionName: 'TST curriculum', academicYearLabel: '2026-2027', status: 'ARCHIVED', documentCount: 0 }
  h.respond(async (method) => ({ data: method === 'get' ? { content: [{ ...row, id: 4, status: 'ACTIVE' }], page: 0, size: 5, totalElements: 1, totalPages: 1 } : { ...row, status: 'ACTIVE' } }))
  const active = await s.getActiveCurriculum('12', '5')
  assert.equal(active.id, '4')
  assert.deepEqual(h.calls[0].args[1].params, { page: 0, size: 5, programId: 12, status: 'ACTIVE' })
  const saved = await s.setCurriculumStatus('5', 'activate')
  assert.equal(saved.status, 'ACTIVE')
  assert.deepEqual([h.calls[1].method, h.calls[1].args[0]], ['patch', '/curriculums/5/activate'])
})

test('planning rules round-trip keeps printed codes, sources and untouched rules; drafts send the revision', async () => {
  const h = harness()
  const u = h.load('src/utils/enrollmentPlanning')
  const s = h.load('src/services/curriculumService')
  const response = {
    curriculumVersionId: 5, importStatus: 'REVIEW_REQUIRED', serving: false, source: { documentId: 70, documentTitle: 'TST curriculum book', eligible: true, fileId: 700, fileRevisionNumber: 2, originalFilename: 'tst.pdf', processingStatus: 'READY' },
    ruleSetId: 8, revision: 3, ruleSetStatus: 'REVIEW_REQUIRED', origin: 'IMPORT', maxCreditsPerTerm: 22, maxCreditsSource: { page: 4, section: 'Registration' }, programTotalCredits: null, programTotalSource: null,
    groups: [{ id: 1, code: 'MR', name: 'Major required', type: 'MAJOR_REQUIRED', targetType: 'ALL_COURSES', targetValue: null, source: { page: 10, section: 'Major' }, courses: [
      { courseId: 2, courseCode: 'TST101', courseName: 'Intro', creditHours: 3, printedCode: 'TST 101', source: { page: 10, section: null } },
      { courseId: null, courseCode: null, courseName: null, creditHours: null, printedCode: 'TST 999', source: { page: 11, section: 'Major' } }] }],
    prerequisites: [{ courseId: 3, courseCode: 'TST201', kind: 'REQUIRES', prerequisiteCourseId: 2, prerequisiteCourseCode: 'TST101', minimumGrade: 'C', rawText: 'TST 101 (C)', source: { page: 12, section: null } }],
    issues: [{ code: 'UNRESOLVED_CODE', severity: 'ERROR', field: 'groups[0].courses[1].courseCode', message: 'TST 999 is not a course.', page: 11, section: 'Major', printedCode: 'TST 999' }],
  }
  const rules = s.mapRules(response)
  const draft = u.draftFromRules(rules)
  const payload = u.draftPayload(draft, rules.revision)
  assert.equal(payload.revision, 3)
  assert.deepEqual(payload.maxCreditsSource, { page: 4, section: 'Registration' })
  assert.deepEqual(payload.groups[0].courses[1], { courseId: null, courseCode: null, printedCode: 'TST 999', source: { page: 11, section: 'Major' } })
  assert.deepEqual(payload.prerequisites[0], { courseId: 3, courseCode: 'TST201', kind: 'REQUIRES', prerequisiteCourseId: 2, prerequisiteCourseCode: 'TST101', minimumGrade: 'C', rawText: 'TST 101 (C)', source: { page: 12, section: null } })
  assert.equal(payload.programTotalSource, null)
  assert.ok(u.sameDraft(draft, u.draftFromRules(rules)), 'row keys do not count as changes')
  assert.deepEqual(u.issueCounts(rules.issues), { errors: 1, warnings: 0, info: 0 })
  assert.equal(u.fieldLabel('groups[0].courses[1].courseCode'), 'Group 1 › course 2 › courseCode')
  assert.deepEqual(u.draftProblems({ ...draft, maxCreditsPerTerm: '2x' }), ['Maximum credits per term must be a whole number.'])
  h.respond(async () => ({ data: response }))
  await s.savePlanningDraft('5', draft, 3)
  await s.publishPlanningRules('5', 3)
  await s.setPlanningSource('5', '70')
  assert.deepEqual(h.calls.map(call => [call.method, call.args[0]]), [['put', '/curriculums/5/planning-rules/draft'], ['post', '/curriculums/5/planning-rules/publish'], ['put', '/curriculums/5/planning-source']])
  assert.equal(h.calls[0].args[1].revision, 3)
  assert.deepEqual(h.calls[1].args[1], { revision: 3 })
  assert.deepEqual(h.calls[2].args[1], { documentId: 70 })
  assert.ok(u.pollingStatuses.includes('IMPORT_PENDING') && u.pollingStatuses.includes('SOURCE_PROCESSING'))
})

test('D102 study plan: course rows and elective slots round-trip, an empty plan is sent as [] and bad rows are named', () => {
  const h = harness()
  const u = h.load('src/utils/enrollmentPlanning')
  const s = h.load('src/services/curriculumService')
  const rules = s.mapRules({
    curriculumVersionId: 5, importStatus: 'PUBLISHED', serving: true, revision: 2, groups: [{ code: 'ELECTIVE_POOL_1', name: 'Major Elective', type: 'ELECTIVE_POOL', targetType: 'COURSE_COUNT', targetValue: 5, courses: [] }],
    prerequisites: [], issues: [{ code: 'STUDY_PLAN_INVALID', severity: 'ERROR', field: 'studyPlan[1].term', message: 'x' }],
    studyPlan: [
      { year: 2, term: '1', courseId: 9, courseCode: 'CSC250', courseName: 'Data Structures', creditHours: 3, groupCode: null, printedCode: 'CSC 250', printedTitle: 'Data Structures', printedCredits: 3, source: { page: 6, section: '3 Years Plan' } },
      { year: 2, term: 'S', courseId: null, courseCode: null, courseName: null, creditHours: null, groupCode: 'ELECTIVE_POOL_1', printedCode: null, printedTitle: 'Major Elective III', printedCredits: 3, source: { page: 6, section: null } },
    ],
  })
  assert.equal(rules.studyPlan.length, 2)
  const draft = u.draftFromRules(rules)
  assert.deepEqual(draft.studyPlan.map(row => row.kind), ['COURSE', 'SLOT'])
  const payload = u.draftPayload(draft, rules.revision)
  assert.deepEqual(payload.studyPlan[0], { year: 2, term: '1', courseId: 9, courseCode: 'CSC250', groupCode: null, printedTitle: null, printedCredits: null, source: { page: 6, section: '3 Years Plan' } })
  assert.deepEqual(payload.studyPlan[1], { year: 2, term: 'S', courseId: null, courseCode: null, groupCode: 'ELECTIVE_POOL_1', printedTitle: 'Major Elective III', printedCredits: 3, source: { page: 6, section: null } })
  assert.deepEqual(u.draftPayload({ ...draft, studyPlan: [] }, 2).studyPlan, [])
  assert.deepEqual(u.draftPayload(u.draftFromRules(s.mapRules({ curriculumVersionId: 5, importStatus: 'NO_SOURCE', revision: 0 })), 0).studyPlan, [])
  const bad = { ...draft, studyPlan: [{ ...u.newStudyPlanRow('SLOT'), year: '11', term: '3' }] }
  assert.deepEqual(u.draftProblems(bad), ['Study plan row 1 needs a year from 1 to 10.', 'Study plan row 1 needs semester 1, 2 or Summer.', 'Study plan row 1 needs the elective pool of the slot.'])
  assert.equal(u.fieldLabel('studyPlan[1].term'), 'Study plan row 2 › term')
})

test('curriculum documents: upload carries curriculumVersionId, linking sends full metadata with cleared program and department', async () => {
  const h = harness()
  const k = h.load('src/services/knowledgeService')
  const form = k.uploadFormData({ title: 'TST curriculum book', categoryId: '3', academicYearLabel: '2026–2027', description: '' }, new Blob(['x']), '5')
  assert.equal(form.get('curriculumVersionId'), '5')
  assert.equal(k.uploadFormData({ title: 'T', categoryId: '3', academicYearLabel: '2026-2027', description: '' }, new Blob(['x'])).has('curriculumVersionId'), false)
  const document = { id: 70, title: 'TST curriculum book', description: 'Old', category: { id: 3, code: 'C', name: 'Curriculum', isActive: true }, academicYearLabel: '2026-2027',
    scope: { type: 'UNIVERSITY' }, file: null, uploadedBy: null, processingStatus: 'READY', isActive: true }
  h.respond(async () => ({ data: document }))
  await k.linkDocumentToCurriculum('70', '5')
  assert.deepEqual(h.calls[1].args, ['/knowledge/documents/70', { title: 'TST curriculum book', description: 'Old', categoryId: 3, academicYearLabel: '2026-2027', curriculumVersionId: 5, programId: null, departmentId: null }])
  h.respond(async () => ({ data: { content: [], totalElements: 0, totalPages: 0 } }))
  await k.getCurriculumDocuments('5', 0, 10)
  assert.deepEqual(h.calls[2].args[1].params, { curriculumVersionId: 5, page: 0, size: 10, sort: 'createdAt,desc' })
})

test('student curriculum assignment: assign, clear, and the mismatch message', async () => {
  const h = harness()
  const s = h.load('src/services/curriculumService')
  const u = h.load('src/utils/enrollmentPlanning')
  h.respond(async () => ({ data: { studentId: 5, studentCode: 'TST-6500001', programId: 12, curriculumVersionId: null } }))
  await s.assignStudentCurriculum('5', '7')
  await s.assignStudentCurriculum('5', null)
  assert.deepEqual(h.calls.map(call => call.args[1]), [{ curriculumVersionId: 7 }, { curriculumVersionId: null }])
  assert.equal(h.calls[0].args[0], '/students/5/curriculum-version')
  assert.match(u.planningError(err(409, 'CURRICULUM_PROGRAM_MISMATCH')), /program/)
  assert.match(u.planningError(err(400, 'VALIDATION_ERROR', 'Grade B: only a passing grade can award credit.')), /Grade B/)
  assert.match(u.planningError(err(403, 'ACCESS_DENIED')), /permission/)
  assert.ok(u.isForbidden(err(403, 'ACCESS_DENIED')))
})

test('routes and menu: planning pages need their permissions; the planning rules route inherits Curriculum Versions', () => {
  const { load } = harness()
  const n = load('src/data/navigation.ts')
  assert.deepEqual([...n.pagePermissions('/admin/grading-schemes')], ['ACADEMIC_RESULT_VIEW', 'ACADEMIC_RESULT_MANAGE'])
  assert.deepEqual([...n.pagePermissions('/admin/course-results')], ['ACADEMIC_RESULT_VIEW', 'ACADEMIC_RESULT_MANAGE'])
  assert.deepEqual([...n.pagePermissions('/admin/curriculums/5/planning')], ['CURRICULUM_VIEW', 'CURRICULUM_MANAGE'])
  const viewer = { roles: [{ code: 'ACADEMIC_ADMIN' }], permissions: ['CURRICULUM_VIEW'] }
  const planning = n.visibleNavigation(viewer).find(item => item.id === 'planning')
  assert.deepEqual(planning.children.map(child => child.id), ['curriculums'])
  const routes = fs.readFileSync(path.resolve(__dirname, '../src/routes/AppRoutes.jsx'), 'utf8')
  for (const route of ['grading-schemes', 'course-results', 'curriculums', 'curriculums/:id/planning']) assert.ok(routes.includes(`path="${route}"`), route)
})
