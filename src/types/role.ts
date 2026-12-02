// Backend spec file 63, sections 6 and 7 (admin web spec 47).

export interface PermissionSummary {
  id: number
  code: string
  name: string
  moduleCode: string
}

export interface Role {
  id: number
  code: string
  name: string
  description: string | null
  active: boolean
  system: boolean
  allPermissions: boolean
  userCount: number
  permissions: PermissionSummary[]
  createdAt: string | null
  updatedAt: string | null
}

export interface Permission {
  id: number
  code: string
  name: string
  description: string | null
  moduleCode: string
  system: boolean
  sortOrder: number
  roleCount: number
}

export interface AssignableRole {
  id: number
  code: string
  name: string
  description: string | null
  system: boolean
}

export interface RoleDraft {
  code: string
  name: string
  description: string
  active: boolean
  permissionIds: number[]
}

export interface PermissionDraft {
  code: string
  name: string
  description: string
  moduleCode: string
}

// Names of the permission groups (moduleCode) of the backend catalog. A custom
// module shows its code.
export const moduleLabels: Record<string, string> = {
  USER_MANAGEMENT: 'User Management',
  ROLE_MANAGEMENT: 'Roles & Permissions',
  ACADEMIC: 'Academic Management',
  STUDENT: 'Students & Enrollments',
  CAMPUS: 'Campus Management',
  AI: 'AI Management',
}
