import type { Permission, PermissionDraft, RoleDraft } from '../types/role'
import { moduleLabels } from '../types/role'

// Spec 47, section 5.3: checks before the backend (which checks again).
export const ROLE_CODE = /^[A-Z][A-Z0-9_]{2,49}$/
export const PERMISSION_CODE = /^[A-Z][A-Z0-9_]{2,59}$/
export const MODULE_CODE = /^[A-Z][A-Z0-9_]{1,49}$/

export type RoleErrors = Partial<Record<'code' | 'name' | 'description', string>>
export type PermissionErrors = Partial<Record<'code' | 'name' | 'description' | 'moduleCode', string>>

// Upper case, spaces and dashes become underscores, other characters go.
export function toCode(value: string): string {
  return value.toUpperCase().replace(/[\s-]+/g, '_').replace(/[^A-Z0-9_]/g, '')
}

export function validateRole(draft: RoleDraft, creating: boolean): RoleErrors {
  const errors: RoleErrors = {}
  if (creating) {
    if (!draft.code.trim()) errors.code = 'Code is required.'
    else if (!ROLE_CODE.test(draft.code.trim())) errors.code = 'Use 3 to 50 characters: A-Z, 0-9 and _, starting with a letter.'
  }
  const name = draft.name.trim()
  if (!name) errors.name = 'Name is required.'
  else if (name.length < 2 || name.length > 100) errors.name = 'Use 2 to 100 characters.'
  if (draft.description.trim().length > 500) errors.description = 'Use at most 500 characters.'
  return errors
}

export function validatePermission(draft: PermissionDraft, creating: boolean): PermissionErrors {
  const errors: PermissionErrors = {}
  if (creating) {
    if (!draft.code.trim()) errors.code = 'Code is required.'
    else if (!PERMISSION_CODE.test(draft.code.trim())) errors.code = 'Use 3 to 60 characters: A-Z, 0-9 and _, starting with a letter.'
  }
  const name = draft.name.trim()
  if (!name) errors.name = 'Name is required.'
  else if (name.length < 2 || name.length > 100) errors.name = 'Use 2 to 100 characters.'
  if (draft.description.trim().length > 500) errors.description = 'Use at most 500 characters.'
  if (!draft.moduleCode.trim()) errors.moduleCode = 'Group is required.'
  else if (!MODULE_CODE.test(draft.moduleCode.trim())) errors.moduleCode = 'Use 2 to 50 characters: A-Z, 0-9 and _, starting with a letter.'
  return errors
}

export function moduleLabel(code: string): string {
  return moduleLabels[code] ?? code
}

// Permissions grouped by module, in catalog order.
export function groupByModule<T extends { moduleCode: string }>(items: readonly T[]): { moduleCode: string; label: string; items: T[] }[] {
  const groups = new Map<string, T[]>()
  for (const item of items) groups.set(item.moduleCode, [...(groups.get(item.moduleCode) ?? []), item])
  return [...groups.entries()].map(([moduleCode, list]) => ({ moduleCode, label: moduleLabel(moduleCode), items: list }))
}

// Spec 47, section 5.3: a user who is not a Super Admin cannot grant a
// permission they do not hold; those boxes are locked (unless already granted,
// so they can be removed).
export function lockedPermissionIds(catalog: readonly Permission[], held: readonly string[], superAdmin: boolean, granted: readonly number[]): Set<number> {
  if (superAdmin) return new Set()
  const owned = new Set(held)
  const current = new Set(granted)
  return new Set(catalog.filter(p => !owned.has(p.code) && !current.has(p.id)).map(p => p.id))
}

export function sameIds(a: readonly number[], b: readonly number[]): boolean {
  if (a.length !== b.length) return false
  const set = new Set(a)
  return b.every(id => set.has(id))
}
