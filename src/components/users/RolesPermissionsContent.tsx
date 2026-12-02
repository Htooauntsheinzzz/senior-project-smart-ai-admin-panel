import { useEffect, useMemo, useState } from 'react'
import { KeyRound, Pencil, Plus, Search, ShieldCheck, Trash2 } from 'lucide-react'
import Modal from '../ui/Modal'
import RoleDrawer from './RoleDrawer'
import PermissionDrawer from './PermissionDrawer'
import { useAuth } from '../../hooks/useAuth'
import { isSuperAdmin } from '../../utils/permissions'
import { apiErrorMessage } from '../../utils/apiError'
import { groupByModule } from '../../utils/roles'
import { deletePermission, deleteRole, getPermissions, getRoles } from '../../services/roleService'
import type { Permission, Role } from '../../types/role'

const button = 'inline-flex h-10 items-center justify-center gap-2 rounded-xl px-4 text-xs font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-50'
const icon = 'inline-flex size-8 items-center justify-center rounded-lg text-[#68728a] hover:bg-[#f7f8fc] focus-visible:outline-2 disabled:opacity-40'
const badge = 'inline-flex items-center rounded-full px-2 py-0.5 text-[10.5px] font-semibold'

// Spec 47, section 5.3: the Roles & Permissions tab of User Management.
export default function RolesPermissionsContent() {
  const { user, hasPermission, refreshUser } = useAuth()
  const canManage = hasPermission('ROLE_MANAGE')
  const superAdmin = isSuperAdmin(user)
  const [section, setSection] = useState<'roles' | 'permissions'>('roles')
  const [roles, setRoles] = useState<Role[]>([])
  const [catalog, setCatalog] = useState<Permission[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [reload, setReload] = useState(0)
  const [search, setSearch] = useState('')
  const [message, setMessage] = useState('')
  const [roleDrawer, setRoleDrawer] = useState<{ role: Role | null } | null>(null)
  const [permissionDrawer, setPermissionDrawer] = useState<{ permission: Permission | null } | null>(null)
  const [confirm, setConfirm] = useState<{ kind: 'role'; item: Role } | { kind: 'permission'; item: Permission } | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState('')

  useEffect(() => {
    let cancelled = false
    Promise.all([getRoles(), getPermissions()])
      .then(([nextRoles, nextCatalog]) => { if (!cancelled) { setRoles(nextRoles); setCatalog(nextCatalog); setError('') } })
      .catch(failure => { if (!cancelled) setError(apiErrorMessage(failure, 'Unable to load roles and permissions. Please try again.')) })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [reload])

  const needle = search.trim().toLowerCase()
  const shownRoles = useMemo(() => roles.filter(role => !needle || role.name.toLowerCase().includes(needle) || role.code.toLowerCase().includes(needle)), [roles, needle])
  const shownPermissions = useMemo(() => catalog.filter(p => !needle || p.name.toLowerCase().includes(needle) || p.code.toLowerCase().includes(needle)), [catalog, needle])
  const modules = useMemo(() => [...new Set(catalog.map(p => p.moduleCode))], [catalog])
  const ownRoleCodes = (user?.roles ?? []).map(role => role.code)

  function done(text: string) {
    setMessage(text)
    setReload(value => value + 1)
    // A change may touch the signed-in user's own rights (menu and buttons).
    refreshUser().catch(() => undefined)
  }

  async function confirmDelete() {
    if (!confirm || deleting) return
    setDeleting(true)
    setDeleteError('')
    try {
      if (confirm.kind === 'role') await deleteRole(confirm.item.id)
      else await deletePermission(confirm.item.id)
      setConfirm(null)
      done(confirm.kind === 'role' ? `Role "${confirm.item.name}" was deleted.` : `Permission "${confirm.item.name}" was deleted.`)
    } catch (failure) {
      const fallback = 'Unable to delete. Please try again.'
      const code = (failure as { response?: { data?: { code?: string } } })?.response?.data?.code
      setDeleteError(confirm.kind === 'role' && code === 'ROLE_IN_USE'
        ? `This role is assigned to ${confirm.item.userCount} ${confirm.item.userCount === 1 ? 'user' : 'users'}. Give them another role first.`
        : apiErrorMessage(failure, fallback))
    } finally {
      setDeleting(false)
    }
  }

  return <div className="space-y-5">
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#e5e8f0] bg-white p-4">
      <div role="radiogroup" aria-label="Show" className="inline-flex rounded-xl bg-[#f7f8fc] p-1">
        {([{ id: 'roles', label: 'Roles', Icon: ShieldCheck }, { id: 'permissions', label: 'Permissions', Icon: KeyRound }] as const).map(({ id, label, Icon }) =>
          <button key={id} type="button" role="radio" aria-checked={section === id} onClick={() => setSection(id)}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold focus-visible:outline-2 ${section === id ? 'bg-white text-[#17213c] shadow-sm' : 'text-[#68728a]'}`}><Icon size={14} aria-hidden="true" />{label}</button>)}
      </div>
      <div className="flex min-w-0 flex-1 flex-wrap justify-end gap-2.5">
        <div className="relative min-w-48 flex-1 sm:max-w-72"><Search size={15} aria-hidden="true" className="pointer-events-none absolute top-3 left-4 text-[#9ca3af]" />
          <input type="search" aria-label={section === 'roles' ? 'Search roles' : 'Search permissions'} placeholder={section === 'roles' ? 'Search roles...' : 'Search permissions...'} value={search} onChange={event => setSearch(event.target.value)}
            className="h-10 w-full rounded-xl border border-[#e5e8f0] bg-[#f7f8fc] pr-3 pl-10 text-xs text-[#17213c] placeholder:text-[#8992a6] focus-visible:outline-2 focus-visible:outline-[#68728a]" /></div>
        {canManage && <button type="button" onClick={() => { setMessage(''); if (section === 'roles') setRoleDrawer({ role: null }); else setPermissionDrawer({ permission: null }) }}
          className={`${button} bg-[#273238] text-white shadow-[0_4px_10px_#27323833] hover:bg-[#1a2329]`}><Plus size={15} />{section === 'roles' ? 'Add Role' : 'Add Permission'}</button>}
      </div>
    </div>
    {message && <p role="status" className="rounded-xl border border-[#bbf7d0] bg-[#f0fdf4] px-4 py-2.5 text-xs text-[#166534]">{message}</p>}
    {loading ? <p role="status" className="rounded-2xl border border-[#e5e8f0] bg-white px-6 py-10 text-center text-sm text-[#68728a]">Loading roles and permissions…</p>
      : error ? <div role="alert" className="rounded-2xl border border-[#fecaca] bg-white px-6 py-10 text-center text-sm text-[#b91c1c]">{error}
        <button type="button" onClick={() => { setLoading(true); setReload(value => value + 1) }} className="ml-2 font-semibold underline">Try again</button></div>
        : section === 'roles' ? <div className="overflow-x-auto rounded-2xl border border-[#e5e8f0] bg-white">
          <table className="w-full min-w-[720px] text-left text-xs">
            <thead className="border-b border-[#e5e8f0] text-[11px] tracking-wide text-[#9ca3af] uppercase"><tr>
              <th scope="col" className="px-4 py-3 font-semibold">Role</th><th scope="col" className="px-4 py-3 font-semibold">Description</th>
              <th scope="col" className="px-4 py-3 font-semibold">Users</th><th scope="col" className="px-4 py-3 font-semibold">Permissions</th>
              <th scope="col" className="px-4 py-3 font-semibold">Status</th><th scope="col" className="px-4 py-3 text-right font-semibold">Actions</th></tr></thead>
            <tbody>{shownRoles.length ? shownRoles.map(role => <tr key={role.id} className="border-b border-[#f1f3f8] last:border-0">
              <td className="px-4 py-3"><p className="font-semibold text-[#17213c]">{role.name} {role.system && <span className={`${badge} ml-1 bg-[#eef2ff] text-[#3730a3]`}>System</span>}</p><p className="mt-0.5 font-mono text-[10.5px] text-[#9ca3af]">{role.code}</p></td>
              <td className="max-w-64 px-4 py-3 text-[#68728a]">{role.description || '—'}</td>
              <td className="px-4 py-3 text-[#17213c]">{role.userCount}</td>
              <td className="px-4 py-3 text-[#17213c]">{role.allPermissions ? 'All' : `${role.permissions.length} of ${catalog.length}`}</td>
              <td className="px-4 py-3"><span className={`${badge} ${role.active ? 'bg-[#dcfce7] text-[#166534]' : 'bg-[#f1f3f8] text-[#68728a]'}`}>{role.active ? 'Active' : 'Inactive'}</span></td>
              <td className="px-4 py-3"><div className="flex justify-end gap-1">
                <button type="button" aria-label={`${canManage && !role.allPermissions ? 'Edit' : 'View'} ${role.name}`} title={canManage && !role.allPermissions ? 'Edit' : 'View'} onClick={() => { setMessage(''); setRoleDrawer({ role }) }} className={icon}><Pencil size={15} /></button>
                {canManage && !role.system && <button type="button" aria-label={`Delete ${role.name}`} title="Delete" onClick={() => { setDeleteError(''); setConfirm({ kind: 'role', item: role }) }} className={icon}><Trash2 size={15} /></button>}
              </div></td>
            </tr>) : <tr><td colSpan={6} className="px-4 py-10 text-center text-[#68728a]">No roles match the search.</td></tr>}</tbody>
          </table>
        </div>
          : <div className="space-y-4">{groupByModule(shownPermissions).map(group => <section key={group.moduleCode} aria-label={group.label} className="overflow-x-auto rounded-2xl border border-[#e5e8f0] bg-white">
            <h3 className="border-b border-[#e5e8f0] px-4 py-3 font-display text-[13px] font-bold text-[#17213c]">{group.label} <span className="font-normal text-[#9ca3af]">({group.items.length})</span></h3>
            <table className="w-full min-w-[640px] text-left text-xs"><tbody>{group.items.map(permission => <tr key={permission.id} className="border-b border-[#f1f3f8] last:border-0">
              <td className="w-[38%] px-4 py-3"><p className="font-semibold text-[#17213c]">{permission.name} {permission.system ? <span className={`${badge} ml-1 bg-[#eef2ff] text-[#3730a3]`}>System</span> : <span className={`${badge} ml-1 bg-[#fef3c7] text-[#92400e]`}>Custom</span>}</p><p className="mt-0.5 font-mono text-[10.5px] text-[#9ca3af]">{permission.code}</p></td>
              <td className="px-4 py-3 text-[#68728a]">{permission.description || '—'}</td>
              <td className="w-24 px-4 py-3 text-[#17213c]">{permission.roleCount} {permission.roleCount === 1 ? 'role' : 'roles'}</td>
              <td className="w-24 px-4 py-3"><div className="flex justify-end gap-1">{canManage && <>
                <button type="button" aria-label={`Edit ${permission.name}`} title="Edit" onClick={() => { setMessage(''); setPermissionDrawer({ permission }) }} className={icon}><Pencil size={15} /></button>
                {!permission.system && <button type="button" aria-label={`Delete ${permission.name}`} title="Delete" onClick={() => { setDeleteError(''); setConfirm({ kind: 'permission', item: permission }) }} className={icon}><Trash2 size={15} /></button>}
              </>}</div></td>
            </tr>)}</tbody></table>
          </section>)}{!shownPermissions.length && <p className="rounded-2xl border border-[#e5e8f0] bg-white px-6 py-10 text-center text-sm text-[#68728a]">No permissions match the search.</p>}</div>}

    {roleDrawer && <RoleDrawer role={roleDrawer.role} catalog={catalog} canManage={canManage} superAdmin={superAdmin}
      heldPermissions={user?.permissions ?? []} ownRoleCodes={ownRoleCodes} onClose={() => setRoleDrawer(null)}
      onSaved={(role, created) => { setRoleDrawer(null); done(created ? `Role "${role.name}" was added.` : `Role "${role.name}" was saved.`) }} />}
    {permissionDrawer && <PermissionDrawer permission={permissionDrawer.permission} modules={modules} onClose={() => setPermissionDrawer(null)}
      onSaved={(permission, created) => { setPermissionDrawer(null); done(created ? `Permission "${permission.name}" was added.` : `Permission "${permission.name}" was saved.`) }} />}
    {confirm && <Modal title={confirm.kind === 'role' ? 'Delete role?' : 'Delete permission?'} busy={deleting} onClose={() => { if (!deleting) setConfirm(null) }}>
      <p className="text-sm leading-6 text-[#68728a]">{confirm.kind === 'role'
        ? <>The role <strong className="text-[#17213c]">{confirm.item.name}</strong> will be deleted. Its code and name stay reserved.</>
        : <>The permission <strong className="text-[#17213c]">{confirm.item.name}</strong> will be deleted and removed from {confirm.item.roleCount} {confirm.item.roleCount === 1 ? 'role' : 'roles'}.</>}</p>
      {deleteError && <p role="alert" className="mt-3 rounded-xl border border-[#fecaca] bg-[#fef2f2] px-3.5 py-2.5 text-xs leading-5 text-[#b91c1c]">{deleteError}</p>}
      <div className="mt-6 flex justify-end gap-2.5">
        <button type="button" onClick={() => setConfirm(null)} disabled={deleting} className={`${button} border border-[#e5e8f0] text-[#17213c] hover:bg-white`}>Cancel</button>
        <button type="button" onClick={confirmDelete} disabled={deleting} className={`${button} bg-[#b91c1c] text-white hover:bg-[#991b1b]`}>{deleting ? 'Deleting…' : 'Delete'}</button>
      </div>
    </Modal>}
  </div>
}
