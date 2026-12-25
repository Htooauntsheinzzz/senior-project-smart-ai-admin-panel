import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../../hooks/useAuth'
import AdminLayout from '../../layouts/AdminLayout'

// Shared frame of the Enrollment Planning pages (spec 48): admin layout, sign-out, and room for the non-modal
// create/edit drawer on wide screens. `render` receives the setter the content calls when its drawer opens.
export default function PlanningPageFrame({ render }) {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const [isLoggingOut, setIsLoggingOut] = useState(false)
  const [drawerOpen, setDrawerOpen] = useState(false)
  async function handleLogout() {
    if (isLoggingOut) return
    setIsLoggingOut(true)
    try { await logout() } catch {
      // AuthProvider clears the local session even if server logout fails.
    } finally { setIsLoggingOut(false); navigate('/login', { replace: true }) }
  }
  return <div className={drawerOpen ? 'xl:pr-[480px]' : undefined}>
    <AdminLayout onLogout={handleLogout} isLoggingOut={isLoggingOut} email={user?.email}>{render(setDrawerOpen)}</AdminLayout>
  </div>
}
