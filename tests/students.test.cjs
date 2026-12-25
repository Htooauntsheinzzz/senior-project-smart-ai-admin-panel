const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const ts = require('typescript')
function harness() {
  const calls = []
  let handler = async () => ({ status: 204 })
  const api = Object.fromEntries(['get', 'post', 'put', 'delete'].map(method => [method, async (...args) => { calls.push({ method, args }); return handler(...args) }]))
  const module = { exports: {} }
  const code = ts.transpileModule(fs.readFileSync('src/services/studentService.ts', 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText
  new Function('require', 'module', 'exports', code)(() => ({ __esModule: true, default: api }), module, module.exports)
  return { s: module.exports, calls, respond: fn => { handler = fn } }
}
const draft = { studentCode: ' S1 ', universityEmail: ' A@RSU.AC.TH ', firstName: ' First ', lastName: 'Last', facultyId: '1', departmentId: '2', programId: '3', semesterId: '', academicYear: '2026', enrollmentYear: '', accountStatus: 'ACTIVE', temporaryPassword: 'long-password-12345', confirmPassword: 'long-password-12345', forcePasswordChange: 'false' }
const row = { id: 1, studentCode: 'S1', universityEmail: 'a@rsu.ac.th', firstName: 'First', lastName: 'Last', facultyId: 1, facultyNameEn: 'Faculty', departmentId: 2, departmentName: 'Department', programId: 3, programName: 'Program', semesterId: null, semesterNameEn: null, academicYear: 2026, enrollmentYear: null, accountStatus: 'ACTIVE' }
test('student writes use exact DTO fields and preserve nulls and false; update excludes credentials', async () => {
  const { s, calls } = harness()
  await s.saveStudent({ ...draft, id: '99', createdBy: '88' })
  await s.saveStudent(draft, '1')
  assert.equal(calls[0].args[0], '/students')
  const payload = calls[0].args[1]
  assert.equal(payload.facultyId, 1); assert.equal(payload.academicYear, 2026)
  assert.equal(payload.semesterId, null); assert.equal(payload.enrollmentYear, null)
  assert.equal(payload.forcePasswordChange, false); assert.equal(payload.universityEmail, 'a@rsu.ac.th')
  assert.equal(payload.createdBy, undefined); assert.equal(payload.id, undefined)
  assert.equal(calls[1].method, 'put'); assert.equal(calls[1].args[0], '/students/1')
  for (const key of ['temporaryPassword', 'confirmPassword', 'forcePasswordChange']) assert.equal(calls[1].args[1][key], undefined)
})
test('invalid IDs, pending creation, dates and password byte limits never write', async () => {
  const { s, calls } = harness()
  for (const id of ['0', '../1', '9007199254740992']) await assert.rejects(s.deleteStudent(id))
  await assert.rejects(s.saveStudent({ ...draft, accountStatus: 'PENDING' }))
  await assert.rejects(s.saveStudent({ ...draft, dateOfBirth: '2001-02-30' }))
  await assert.rejects(s.resetStudentPassword('1', { temporaryPassword: 'ก'.repeat(25), confirmPassword: 'ก'.repeat(25) }))
  assert.equal(calls.length, 0)
  await s.deleteStudent('1'); await s.resetStudentPassword('1', draft)
  assert.equal(calls[1].args[0], '/students/1/reset-password')
  assert.deepEqual(Object.keys(calls[1].args[1]).sort(), ['confirmPassword', 'temporaryPassword'])
})
test('student paging preserves filters; export rejects duplicate, incomplete and changing pages', async () => {
  const h = harness()
  h.respond(async (_, config) => ({ data: { content: [row], page: config.params.page, size: config.params.size, totalElements: 1, totalPages: 1 } }))
  const result = await h.s.getStudents({ search: 'First', status: 'ACTIVE', programId: '3', semesterId: '' })
  assert.equal(result.content[0].id, 1)
  assert.equal(h.calls[0].args[1].params.programId, '3'); assert.equal(h.calls[0].args[1].params.semesterId, undefined)
  assert.equal((await h.s.exportStudentRows({})).length, 1)
  h.respond(async (_, config) => ({ data: { content: [row, row], page: 0, size: config.params.size, totalElements: 2, totalPages: 1 } }))
  await assert.rejects(h.s.exportStudentRows({}), /Incomplete/)
  h.respond(async (_, config) => ({ data: { content: [], page: 0, size: config.params.size, totalElements: 2, totalPages: 1 } }))
  await assert.rejects(h.s.exportStudentRows({}), /Incomplete/)
})
test('student feedback does not expose raw server exceptions or rejected passwords', () => {
  const { s } = harness()
  assert.match(s.studentError({ response: { status: 409, data: { code: 'STUDENT_EMAIL_ALREADY_EXISTS', message: 'secret' } } }), /email is already/)
  assert.doesNotMatch(s.studentError({ response: { status: 500, data: { message: 'secret' } } }), /secret/)
})
const standing = { studentId: 1, studentCode: 'S1', programId: 3, programName: 'Program', intakeSemester: { id: 7, academicYear: 2025, semesterNameEn: 'Semester 1/2025', semesterNameTh: null },
  currentSemester: { id: 9, academicYear: 2026, semesterNameEn: 'Semester 1/2026', semesterNameTh: null }, currentSemesterSource: 'CALENDAR', calendarSource: 'TERM_IN_PROGRESS',
  academicYear: 2026, studyYear: 2, yearsCalculated: true, academicStatus: 'STUDYING', graduatedAt: null, graduatedBy: null,
  credits: { status: 'VERIFIED', creditsEarned: 36.5, earnedStatus: 'AVAILABLE', creditsRemaining: '95.5', verifiedTotalCredits: 132, currentEnrolledCredits: 18, progressStatus: 'IN_PROGRESS' } }
test('academic standing: GET maps the response, credits may come as strings, a bad shape is rejected', async () => {
  const h = harness()
  h.respond(async () => ({ data: standing }))
  const result = await h.s.getAcademicStanding('1')
  assert.equal(h.calls[0].method, 'get'); assert.equal(h.calls[0].args[0], '/students/1/academic-standing')
  assert.equal(result.intakeSemester.semesterNameEn, 'Semester 1/2025'); assert.equal(result.studyYear, 2)
  assert.equal(result.credits.creditsRemaining, 95.5); assert.equal(result.credits.progressStatus, 'IN_PROGRESS')
  h.respond(async () => ({ data: { ...standing, intakeSemester: null, currentSemester: null, credits: null, studyYear: null, yearsCalculated: false } }))
  const empty = await h.s.getAcademicStanding('1')
  assert.equal(empty.intakeSemester, null); assert.equal(empty.credits, null)
  h.respond(async () => ({ data: { ...standing, academicStatus: 'LEFT' } }))
  await assert.rejects(h.s.getAcademicStanding('1'), /Unexpected/)
  await assert.rejects(h.s.getAcademicStanding('../1'))
})
test('academic standing: PUT always sends both the intake and the status', async () => {
  const h = harness()
  h.respond(async (_, body) => ({ data: { ...standing, intakeSemester: body.intakeSemesterId ? standing.intakeSemester : null, academicStatus: body.academicStatus, graduatedAt: body.academicStatus === 'GRADUATED' ? '2026-12-11T10:00:00Z' : null } }))
  const graduated = await h.s.updateAcademicStanding('1', '7', 'GRADUATED')
  assert.equal(h.calls[0].method, 'put'); assert.equal(h.calls[0].args[0], '/students/1/academic-standing')
  assert.deepEqual(h.calls[0].args[1], { intakeSemesterId: 7, academicStatus: 'GRADUATED' })
  assert.equal(graduated.graduatedAt, '2026-12-11T10:00:00Z')
  await h.s.updateAcademicStanding('1', null, 'STUDYING')
  assert.deepEqual(h.calls[1].args[1], { intakeSemesterId: null, academicStatus: 'STUDYING' })
  await assert.rejects(h.s.updateAcademicStanding('1', '7', 'LEFT'))
  await assert.rejects(h.s.updateAcademicStanding('1', '0', 'STUDYING'))
  assert.equal(h.calls.length, 2, 'invalid values never write')
})
test('student rows keep the intake and academic status for the table', async () => {
  const h = harness()
  h.respond(async (_, config) => ({ data: { content: [{ ...row, intakeSemesterId: 7, intakeSemesterNameEn: 'Semester 1/2025', academicStatus: 'GRADUATED' }], page: config.params.page, size: config.params.size, totalElements: 1, totalPages: 1 } }))
  const [student] = (await h.s.getStudents({})).content
  assert.equal(student.intakeSemesterNameEn, 'Semester 1/2025'); assert.equal(student.academicStatus, 'GRADUATED')
})
test('restore posts to the restore route of a valid ID only and maps the student', async () => {
  const { s, calls, respond } = harness()
  await assert.rejects(s.restoreStudent('0'))
  assert.equal(calls.length, 0)
  respond(async () => ({ data: { ...row, accountStatus: 'INACTIVE' } }))
  const restored = await s.restoreStudent('1')
  assert.equal(calls[0].method, 'post'); assert.equal(calls[0].args[0], '/students/1/restore')
  assert.equal(restored.accountStatus, 'INACTIVE')
  assert.equal(s.studentError({ response: { status: 409, data: { code: 'STUDENT_NOT_DELETED' } } }), 'This student is not deleted. Reload the list.')
})
