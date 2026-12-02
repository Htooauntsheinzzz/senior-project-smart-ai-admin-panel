import { Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import { pagePermissions } from '../data/navigation'
import NoAccessPage from '../pages/errors/NoAccessPage'

// Spec 47, section 4: a page the user's permissions do not open shows the
// "no access" panel; the URL stays. The backend checks every call anyway.
export default function RequirePermission() {
  const { pathname } = useLocation()
  const { hasAnyPermission } = useAuth()
  return hasAnyPermission(pagePermissions(pathname)) ? <Outlet /> : <NoAccessPage />
}
