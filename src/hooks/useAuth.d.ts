import type { PermissionUser } from '../utils/permissions'

export interface AuthUser extends PermissionUser {
  id?: number
  firstName?: string
  lastName?: string
  email?: string
  roles?: { code: string; name: string }[]
  permissions?: string[]
}

export interface AuthValue {
  user: AuthUser | null
  accessToken: string | null
  isAuthenticated: boolean
  isAuthLoading: boolean
  forcePasswordChange: boolean
  permissions: string[]
  hasPermission: (code: string) => boolean
  hasAnyPermission: (codes: readonly string[] | undefined) => boolean
  refreshUser: () => Promise<AuthUser | null>
  logout: () => Promise<void>
  clearAuthentication: () => void
}

export function useAuth(): AuthValue
