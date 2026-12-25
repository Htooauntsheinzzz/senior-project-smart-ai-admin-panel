// Spec 47, section 3. The backend sends the effective permission codes of the
// signed-in user in user.permissions (backend spec file 63). A Super Admin
// passes every check, also before a backend that sends no permissions.

export interface PermissionUser {
  roles?: { code?: string; name?: string }[] | null
  permissions?: string[] | null
}

export function isSuperAdmin(user: PermissionUser | null | undefined): boolean {
  return Array.isArray(user?.roles) && user!.roles!.some(role => role?.code === 'SUPER_ADMIN')
}

export function hasPermission(user: PermissionUser | null | undefined, code: string): boolean {
  if (!user) return false
  if (isSuperAdmin(user)) return true
  return Array.isArray(user.permissions) && user.permissions.includes(code)
}

// An empty list means "no permission needed" (pages without backend data).
export function hasAnyPermission(user: PermissionUser | null | undefined, codes: readonly string[] | undefined): boolean {
  if (!user) return false
  if (!codes || codes.length === 0) return true
  return codes.some(code => hasPermission(user, code))
}

const pair = (module: string) => [`${module}_VIEW`, `${module}_MANAGE`]

export const PERMISSIONS = {
  users: ['USER_VIEW', 'USER_MANAGE', 'USER_APPROVE'],
  roles: ['ROLE_VIEW', 'ROLE_MANAGE'],
  userManagement: ['USER_VIEW', 'USER_MANAGE', 'USER_APPROVE', 'ROLE_VIEW', 'ROLE_MANAGE'],
  students: pair('STUDENT'),
  semesters: pair('SEMESTER'),
  faculties: pair('FACULTY'),
  departments: pair('DEPARTMENT'),
  lecturers: pair('LECTURER'),
  programs: pair('PROGRAM'),
  courses: pair('COURSE'),
  sections: pair('COURSE_SECTION'),
  enrollments: pair('ENROLLMENT'),
  timetable: pair('TIMETABLE'),
  activities: pair('ACADEMIC_ACTIVITY'),
  campus: ['CAMPUS_VIEW', 'CAMPUS_MANAGE', 'CAMPUS_INFRASTRUCTURE_MANAGE'],
  knowledge: pair('KNOWLEDGE'),
  assistant: ['ASSISTANT_USE'],
  history: ['ASSISTANT_HISTORY_VIEW', 'ASSISTANT_FEEDBACK_MANAGE'],
  // Spec 48: AI enrollment planning.
  academicResults: pair('ACADEMIC_RESULT'),
  curriculums: pair('CURRICULUM'),
} as const

// The role name shown under the user in the menu and the account panel.
export function roleLabel(user: PermissionUser | null | undefined): string {
  const role = Array.isArray(user?.roles) ? user!.roles!.find(item => item?.name) : undefined
  return role?.name || 'Administrator'
}
