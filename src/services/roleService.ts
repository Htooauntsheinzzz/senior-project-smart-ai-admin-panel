import apiClient from '../api/apiClient'
import type { AssignableRole, Permission, PermissionDraft, Role, RoleDraft } from '../types/role'

// Backend spec file 63: /api/v1/admin/roles and /api/v1/admin/permissions.

function idPath(base: string, id: number) {
  if (!Number.isSafeInteger(id) || id <= 0) throw new Error('Invalid ID.')
  return `${base}/${id}`
}

const text = (value: unknown) => typeof value === 'string' ? value : ''
const optional = (value: unknown) => typeof value === 'string' && value ? value : null
const number = (value: unknown) => typeof value === 'number' && Number.isFinite(value) ? value : 0

export function toRole(row: Record<string, unknown>): Role {
  return {
    id: number(row.id), code: text(row.code), name: text(row.name), description: optional(row.description),
    active: row.active === true, system: row.system === true, allPermissions: row.allPermissions === true,
    userCount: number(row.userCount),
    permissions: Array.isArray(row.permissions) ? row.permissions.map((p: Record<string, unknown>) => ({
      id: number(p.id), code: text(p.code), name: text(p.name), moduleCode: text(p.moduleCode),
    })) : [],
    createdAt: optional(row.createdAt), updatedAt: optional(row.updatedAt),
  }
}

export function toPermission(row: Record<string, unknown>): Permission {
  return {
    id: number(row.id), code: text(row.code), name: text(row.name), description: optional(row.description),
    moduleCode: text(row.moduleCode), system: row.system === true, sortOrder: number(row.sortOrder),
    roleCount: number(row.roleCount),
  }
}

export async function getRoles(params: { search?: string; active?: boolean } = {}): Promise<Role[]> {
  const response = await apiClient.get('/roles', { params })
  return Array.isArray(response.data) ? response.data.map(toRole) : []
}

export async function createRole(draft: RoleDraft): Promise<Role> {
  const response = await apiClient.post('/roles', {
    code: draft.code.trim(), name: draft.name.trim(), description: draft.description.trim() || null,
    active: draft.active, permissionIds: draft.permissionIds,
  })
  return toRole(response.data)
}

export async function updateRole(id: number, draft: Pick<RoleDraft, 'name' | 'description' | 'active'>): Promise<Role> {
  const response = await apiClient.put(idPath('/roles', id), {
    name: draft.name.trim(), description: draft.description.trim() || null, active: draft.active,
  })
  return toRole(response.data)
}

export async function updateRolePermissions(id: number, permissionIds: number[]): Promise<Role> {
  const response = await apiClient.put(`${idPath('/roles', id)}/permissions`, { permissionIds })
  return toRole(response.data)
}

export async function deleteRole(id: number): Promise<void> {
  await apiClient.delete(idPath('/roles', id))
}

export async function getPermissions(): Promise<Permission[]> {
  const response = await apiClient.get('/permissions')
  return Array.isArray(response.data) ? response.data.map(toPermission) : []
}

export async function createPermission(draft: PermissionDraft): Promise<Permission> {
  const response = await apiClient.post('/permissions', {
    code: draft.code.trim(), name: draft.name.trim(), description: draft.description.trim() || null,
    moduleCode: draft.moduleCode.trim(),
  })
  return toPermission(response.data)
}

export async function updatePermission(id: number, draft: Omit<PermissionDraft, 'code'>): Promise<Permission> {
  const response = await apiClient.put(idPath('/permissions', id), {
    name: draft.name.trim(), description: draft.description.trim() || null, moduleCode: draft.moduleCode.trim(),
  })
  return toPermission(response.data)
}

export async function deletePermission(id: number): Promise<void> {
  await apiClient.delete(idPath('/permissions', id))
}

// Spec 47, section 5.2: the roles the user form and the role filter offer.
export async function getAssignableRoles(): Promise<AssignableRole[]> {
  const response = await apiClient.get('/users/roles')
  return Array.isArray(response.data) ? response.data.map((row: Record<string, unknown>) => ({
    id: number(row.id), code: text(row.code), name: text(row.name), description: optional(row.description),
    system: row.system === true,
  })) : []
}
