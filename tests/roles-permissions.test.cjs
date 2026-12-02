const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const ts = require('typescript')

// Spec 47 (roles and permissions). Runs the real frontend modules without a
// browser or a backend, like admin-registration-approval.test.cjs.
function harness(calls = []) {
  const cache = new Map()
  const client = {
    get: async (url, config) => { calls.push(['get', url, config]); return { data: client.answers[url] ?? [] } },
    post: async (url, body) => { calls.push(['post', url, body]); return { data: { id: 9, ...body } } },
    put: async (url, body) => { calls.push(['put', url, body]); return { data: { id: 9, ...body } } },
    delete: async url => { calls.push(['delete', url]) },
    answers: {},
  }
  function load(file) {
    file = path.resolve(__dirname, '..', file)
    if (!path.extname(file)) file += fs.existsSync(`${file}.ts`) ? '.ts' : fs.existsSync(`${file}.tsx`) ? '.tsx' : '.js'
    if (cache.has(file)) return cache.get(file).exports
    const module = { exports: {} }
    cache.set(file, module)
    const source = fs.readFileSync(file, 'utf8')
    const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX } }).outputText
    const localRequire = name => name.endsWith('api/apiClient') ? { default: client, __esModule: true } : name === 'lucide-react' ? new Proxy({}, { get: () => () => null }) : name.startsWith('.') ? load(path.resolve(path.dirname(file), name)) : require(name)
    vm.runInThisContext(`(function(require,module,exports){${code}\n})`, { filename: file })(localRequire, module, module.exports)
    return module.exports
  }
  load.client = client
  return load
}

const academic = { roles: [{ code: 'ACADEMIC_ADMIN', name: 'Academic Admin' }], permissions: ['USER_VIEW', 'COURSE_VIEW', 'COURSE_MANAGE', 'CAMPUS_VIEW', 'ASSISTANT_USE'] }
const superAdmin = { roles: [{ code: 'SUPER_ADMIN', name: 'Super Admin' }], permissions: [] }

test('a Super Admin passes every check; others need the permission', () => {
  const p = harness()('src/utils/permissions.ts')
  assert.equal(p.hasPermission(superAdmin, 'ROLE_MANAGE'), true)
  assert.equal(p.hasPermission(academic, 'COURSE_VIEW'), true)
  assert.equal(p.hasPermission(academic, 'USER_MANAGE'), false)
  assert.equal(p.hasPermission(null, 'COURSE_VIEW'), false)
  assert.equal(p.hasAnyPermission(academic, []), true)
  assert.equal(p.hasAnyPermission(academic, ['ROLE_VIEW', 'ROLE_MANAGE']), false)
  assert.equal(p.hasAnyPermission({ roles: [], permissions: undefined }, ['COURSE_VIEW']), false)
  assert.equal(p.roleLabel(academic), 'Academic Admin')
  assert.equal(p.roleLabel({}), 'Administrator')
})

test('the menu shows only what the permissions open, and pages are guarded by path', () => {
  const n = harness()('src/data/navigation.ts')
  const ids = items => items.flatMap(item => [item.id, ...(item.children ?? []).map(child => child.id)])
  const shown = ids(n.visibleNavigation(academic))
  for (const id of ['dashboard', 'users', 'courses', 'campus', 'map', 'ai', 'assistant', 'reports']) assert.ok(shown.includes(id), id)
  for (const id of ['students', 'faculties', 'timetable', 'knowledge', 'history']) assert.ok(!shown.includes(id), id)
  // Test AI Knowledge calls POST /assistant/knowledge-test, which needs ASSISTANT_USE.
  assert.ok(shown.includes('test-knowledge'))
  const knowledgeOnly = ids(n.visibleNavigation({ roles: [], permissions: ['KNOWLEDGE_VIEW'] }))
  assert.ok(knowledgeOnly.includes('knowledge') && !knowledgeOnly.includes('test-knowledge'))
  // A group without a visible entry disappears.
  assert.ok(!ids(n.visibleNavigation({ roles: [], permissions: ['USER_VIEW'] })).includes('timetable'))
  assert.equal(ids(n.visibleNavigation(superAdmin)).length, ids(n.navigation).length)
  assert.deepEqual([...n.pagePermissions('/admin/courses/new')], ['COURSE_VIEW', 'COURSE_MANAGE'])
  assert.deepEqual([...n.pagePermissions('/admin/users/12/edit')], ['USER_VIEW', 'USER_MANAGE', 'USER_APPROVE', 'ROLE_VIEW', 'ROLE_MANAGE'])
  assert.deepEqual([...n.pagePermissions('/admin/lecturers')], ['LECTURER_VIEW', 'LECTURER_MANAGE'])
  assert.equal(n.pagePermissions('/admin/dashboard'), undefined)
  assert.equal(n.pagePermissions('/admin/reports'), undefined)
})

test('role and permission forms are checked before the backend', () => {
  const r = harness()('src/utils/roles.ts')
  assert.equal(r.toCode('exam officer-2'), 'EXAM_OFFICER_2')
  const draft = { code: 'EXAM_OFFICER', name: 'Exam officer', description: '', active: true, permissionIds: [] }
  assert.deepEqual(r.validateRole(draft, true), {})
  assert.ok(r.validateRole({ ...draft, code: '1AB' }, true).code)
  assert.ok(r.validateRole({ ...draft, code: '' }, true).code)
  assert.deepEqual(r.validateRole({ ...draft, code: '' }, false), {})
  assert.ok(r.validateRole({ ...draft, name: ' x ' }, true).name)
  assert.ok(r.validateRole({ ...draft, description: 'x'.repeat(501) }, true).description)
  const permission = { code: 'REPORT_VIEW', name: 'View reports', description: '', moduleCode: 'REPORTS' }
  assert.deepEqual(r.validatePermission(permission, true), {})
  assert.ok(r.validatePermission({ ...permission, moduleCode: 'r' }, true).moduleCode)
  assert.ok(r.validatePermission({ ...permission, code: 'AB' }, true).code)
})

test('a non Super Admin cannot tick a permission they do not hold, but can remove one', () => {
  const r = harness()('src/utils/roles.ts')
  const catalog = [{ id: 1, code: 'COURSE_VIEW', moduleCode: 'ACADEMIC' }, { id: 2, code: 'USER_MANAGE', moduleCode: 'USER_MANAGEMENT' }, { id: 3, code: 'ROLE_MANAGE', moduleCode: 'ROLE_MANAGEMENT' }]
  assert.deepEqual([...r.lockedPermissionIds(catalog, ['COURSE_VIEW'], false, [3])], [2])
  assert.deepEqual([...r.lockedPermissionIds(catalog, [], true, [])], [])
  assert.deepEqual(r.groupByModule(catalog).map(group => group.label), ['Academic Management', 'User Management', 'Roles & Permissions'])
  assert.equal(r.moduleLabel('REPORTS'), 'REPORTS')
  assert.equal(r.sameIds([1, 2], [2, 1]), true)
  assert.equal(r.sameIds([1, 2], [1]), false)
})

test('the role service calls the backend contract of spec file 63', async () => {
  const calls = []
  const load = harness(calls)
  const s = load('src/services/roleService.ts')
  load.client.answers['/roles'] = [{ id: 3, code: 'ACADEMIC_ADMIN', name: 'Academic Admin', active: true, system: true, allPermissions: false, userCount: 2, permissions: [{ id: 1, code: 'USER_VIEW', name: 'View admin users', moduleCode: 'USER_MANAGEMENT' }] }]
  load.client.answers['/users/roles'] = [{ id: 2, code: 'ADMIN', name: 'Admin', system: true }]
  const [role] = await s.getRoles()
  assert.equal(role.system, true)
  assert.equal(role.permissions[0].code, 'USER_VIEW')
  assert.equal(role.description, null)
  assert.deepEqual((await s.getAssignableRoles()).map(item => item.code), ['ADMIN'])
  await s.createRole({ code: ' EXAM ', name: ' Exam ', description: ' ', active: true, permissionIds: [1, 2] })
  await s.updateRole(4, { name: 'Exam', description: 'Exams', active: false })
  await s.updateRolePermissions(4, [5])
  await s.deleteRole(4)
  await s.createPermission({ code: 'REPORT_VIEW', name: 'View reports', description: '', moduleCode: 'REPORTS' })
  await s.updatePermission(7, { name: 'Read reports', description: '', moduleCode: 'REPORTS' })
  await s.deletePermission(7)
  assert.deepEqual(calls.filter(call => call[0] !== 'get').map(call => [call[0], call[1], call[2]]), [
    ['post', '/roles', { code: 'EXAM', name: 'Exam', description: null, active: true, permissionIds: [1, 2] }],
    ['put', '/roles/4', { name: 'Exam', description: 'Exams', active: false }],
    ['put', '/roles/4/permissions', { permissionIds: [5] }],
    ['delete', '/roles/4', undefined],
    ['post', '/permissions', { code: 'REPORT_VIEW', name: 'View reports', description: null, moduleCode: 'REPORTS' }],
    ['put', '/permissions/7', { name: 'Read reports', description: null, moduleCode: 'REPORTS' }],
    ['delete', '/permissions/7', undefined],
  ])
  await assert.rejects(() => s.deleteRole(0), /Invalid ID/)
})

test('role errors get fixed texts, never the server message', () => {
  const e = harness()('src/utils/apiError.ts')
  const failure = (status, code) => ({ response: { status, data: { code, message: 'SQL internal details' } } })
  assert.equal(e.apiErrorMessage(failure(409, 'ROLE_IN_USE'), 'x'), 'This role is assigned to admin users. Give them another role first.')
  assert.equal(e.apiErrorMessage(failure(409, 'SYSTEM_ROLE_LOCKED'), 'x'), 'This system role cannot be changed this way.')
  assert.equal(e.apiErrorMessage(failure(403, 'SUPER_ADMIN_REQUIRED'), 'x'), 'Only a Super Admin can do this.')
  assert.equal(e.apiErrorMessage(failure(403, 'PERMISSION_NOT_HELD'), 'x'), 'You cannot give a permission that you do not have yourself.')
  assert.equal(e.apiErrorMessage(failure(403, 'ACCESS_DENIED'), 'x'), 'You do not have permission to perform this action.')
  assert.equal(e.apiErrorMessage(failure(500, 'ROLE_IN_USE'), 'fallback'), 'fallback')
})
