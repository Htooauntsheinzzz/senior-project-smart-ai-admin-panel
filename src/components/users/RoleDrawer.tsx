import { useMemo, useState, type FormEvent } from 'react'
import Drawer from '../ui/Drawer'
import type { Permission, Role, RoleDraft } from '../../types/role'
import { groupByModule, lockedPermissionIds, sameIds, toCode, validateRole, type RoleErrors } from '../../utils/roles'
import { apiErrorMessage } from '../../utils/apiError'
import { createRole, updateRole, updateRolePermissions } from '../../services/roleService'

const input = 'h-10 w-full rounded-xl border border-[#e5e8f0] bg-white px-3 text-[13px] text-[#17213c] placeholder:text-[#9ca3af] focus-visible:outline-2 focus-visible:outline-[#68728a] disabled:bg-[#f7f8fc] disabled:text-[#68728a]'
const button = 'inline-flex h-10 items-center justify-center gap-2 rounded-xl px-4 text-xs font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-50'

type Props = {
  role: Role | null
  catalog: Permission[]
  canManage: boolean
  superAdmin: boolean
  heldPermissions: readonly string[]
  ownRoleCodes: readonly string[]
  onClose: () => void
  onSaved: (role: Role, created: boolean) => void
}

// Spec 47, section 5.3: add, edit or view one role and its permissions.
export default function RoleDrawer({ role, catalog, canManage, superAdmin, heldPermissions, ownRoleCodes, onClose, onSaved }: Props) {
  const creating = role == null
  const initialIds = useMemo(() => role ? role.permissions.map(p => p.id) : [], [role])
  const [draft, setDraft] = useState<RoleDraft>(() => ({
    code: role?.code ?? '', name: role?.name ?? '', description: role?.description ?? '', active: role?.active ?? true,
    permissionIds: initialIds,
  }))
  const [errors, setErrors] = useState<RoleErrors>({})
  const [failure, setFailure] = useState('')
  const [pending, setPending] = useState(false)
  const superRole = role?.allPermissions === true
  const ownRole = !superAdmin && role != null && ownRoleCodes.includes(role.code)
  const readOnly = !canManage || superRole
  const permissionsLocked = readOnly || ownRole
  const locked = useMemo(() => lockedPermissionIds(catalog, heldPermissions, superAdmin, initialIds), [catalog, heldPermissions, superAdmin, initialIds])
  const selected = new Set(superRole ? catalog.map(p => p.id) : draft.permissionIds)
  const groups = groupByModule(catalog)

  function toggle(ids: number[], on: boolean) {
    setDraft(previous => {
      const next = new Set(previous.permissionIds)
      for (const id of ids) {
        if (locked.has(id)) continue
        if (on) next.add(id); else next.delete(id)
      }
      return { ...previous, permissionIds: [...next] }
    })
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (readOnly || pending) return
    const found = validateRole(draft, creating)
    setErrors(found)
    setFailure('')
    if (Object.keys(found).length) return
    setPending(true)
    try {
      if (creating) {
        onSaved(await createRole(draft), true)
        return
      }
      let saved = role
      const detailsChanged = draft.name.trim() !== role.name || (draft.description.trim() || null) !== role.description || draft.active !== role.active
      if (detailsChanged) saved = await updateRole(role.id, draft)
      if (!permissionsLocked && !sameIds(draft.permissionIds, initialIds)) saved = await updateRolePermissions(role.id, draft.permissionIds)
      onSaved(saved, false)
    } catch (error) {
      setFailure(apiErrorMessage(error, 'Unable to save the role. Please try again.'))
    } finally {
      setPending(false)
    }
  }

  const title = creating ? 'Add Role' : readOnly ? role.name : 'Edit Role'
  const description = creating ? 'A role groups permissions. Give it to admin users on the Admin Users tab.'
    : superRole ? 'Super Admin always has every permission. This role cannot be changed.'
      : readOnly ? 'Your role can see roles but not change them.' : 'Change the name, the status or the permissions of this role.'
  return <Drawer title={title} description={description} onClose={onClose} busy={pending} width={480}
    footer={readOnly ? <button type="button" onClick={onClose} className={`${button} border border-[#e5e8f0] text-[#17213c] hover:bg-[#f7f8fc]`}>Close</button> : <>
      <button type="submit" form="role-form" disabled={pending} className={`${button} bg-[#273238] text-white hover:bg-[#1a2329]`}>{pending ? 'Saving…' : creating ? 'Add Role' : 'Save Changes'}</button>
      <button type="button" onClick={onClose} disabled={pending} className={`${button} border border-[#e5e8f0] text-[#17213c] hover:bg-[#f7f8fc]`}>Cancel</button>
    </>}>
    <form id="role-form" noValidate onSubmit={submit} className="space-y-4">
      {failure && <p role="alert" className="rounded-xl border border-[#fecaca] bg-[#fef2f2] px-3.5 py-2.5 text-xs leading-5 text-[#b91c1c]">{failure}</p>}
      <label className="block text-xs font-semibold text-[#17213c]">Code
        <input className={`${input} mt-1.5 font-mono`} value={draft.code} disabled={!creating || readOnly} maxLength={50}
          aria-invalid={Boolean(errors.code)} placeholder="EXAMPLE_ROLE"
          onChange={event => setDraft({ ...draft, code: toCode(event.target.value) })} />
        {errors.code ? <span className="mt-1 block font-normal text-[#b91c1c]">{errors.code}</span>
          : <span className="mt-1 block font-normal text-[#9ca3af]">{creating ? 'Capital letters, digits and _. The code cannot change later.' : 'The code cannot change.'}</span>}
      </label>
      <label className="block text-xs font-semibold text-[#17213c]">Name
        <input className={`${input} mt-1.5`} value={draft.name} disabled={readOnly} maxLength={100} aria-invalid={Boolean(errors.name)}
          onChange={event => setDraft({ ...draft, name: event.target.value })} />
        {errors.name && <span className="mt-1 block font-normal text-[#b91c1c]">{errors.name}</span>}
      </label>
      <label className="block text-xs font-semibold text-[#17213c]">Description
        <textarea className={`${input} mt-1.5 h-20 py-2`} value={draft.description} disabled={readOnly} maxLength={500}
          aria-invalid={Boolean(errors.description)} onChange={event => setDraft({ ...draft, description: event.target.value })} />
        {errors.description && <span className="mt-1 block font-normal text-[#b91c1c]">{errors.description}</span>}
      </label>
      <label className="flex items-center gap-2.5 text-xs font-semibold text-[#17213c]">
        <input type="checkbox" className="size-4 accent-[#273238]" checked={draft.active} disabled={readOnly || Boolean(role?.system) || ownRole}
          onChange={event => setDraft({ ...draft, active: event.target.checked })} />
        Active
        {(role?.system || ownRole) && <span className="font-normal text-[#9ca3af]">{role?.system ? '(a system role stays active)' : '(you have this role)'}</span>}
      </label>
      <fieldset className="space-y-3">
        <legend className="text-xs font-semibold text-[#17213c]">Permissions <span className="font-normal text-[#9ca3af]">({selected.size} of {catalog.length})</span></legend>
        {ownRole && !readOnly && <p className="rounded-xl border border-[#fde68a] bg-[#fffbeb] px-3.5 py-2.5 text-xs leading-5 text-[#92400e]">You have this role, so you cannot change its permissions. Ask a Super Admin.</p>}
        {!superAdmin && !permissionsLocked && locked.size > 0 && <p className="text-xs leading-5 text-[#68728a]">Permissions you do not have yourself are locked.</p>}
        {groups.map(group => {
          const ids = group.items.map(p => p.id)
          const all = ids.every(id => selected.has(id))
          return <div key={group.moduleCode} className="rounded-xl border border-[#e5e8f0] p-3">
            <div className="mb-2 flex items-center justify-between gap-2">
              <p className="text-xs font-semibold text-[#17213c]">{group.label}</p>
              {!permissionsLocked && <button type="button" onClick={() => toggle(ids, !all)} className="rounded-md px-2 py-1 text-[11px] font-semibold text-[#68728a] hover:bg-[#f7f8fc] focus-visible:outline-2">{all ? 'Clear all' : 'Select all'}</button>}
            </div>
            <ul className="space-y-1.5">{group.items.map(permission => <li key={permission.id}>
              <label className="flex items-start gap-2.5 text-xs text-[#17213c]">
                <input type="checkbox" className="mt-0.5 size-4 shrink-0 accent-[#273238]" checked={selected.has(permission.id)}
                  disabled={permissionsLocked || locked.has(permission.id)} onChange={event => toggle([permission.id], event.target.checked)} />
                <span><span className="font-medium">{permission.name}</span> <span className="font-mono text-[10.5px] text-[#9ca3af]">{permission.code}</span>
                  {permission.description && <span className="block text-[11.5px] leading-4 text-[#68728a]">{permission.description}</span>}</span>
              </label>
            </li>)}</ul>
          </div>
        })}
      </fieldset>
    </form>
  </Drawer>
}
