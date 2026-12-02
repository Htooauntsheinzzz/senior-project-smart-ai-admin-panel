import { useState, type FormEvent } from 'react'
import Drawer from '../ui/Drawer'
import type { Permission, PermissionDraft } from '../../types/role'
import { moduleLabel, toCode, validatePermission, type PermissionErrors } from '../../utils/roles'
import { apiErrorMessage } from '../../utils/apiError'
import { createPermission, updatePermission } from '../../services/roleService'

const input = 'h-10 w-full rounded-xl border border-[#e5e8f0] bg-white px-3 text-[13px] text-[#17213c] placeholder:text-[#9ca3af] focus-visible:outline-2 focus-visible:outline-[#68728a] disabled:bg-[#f7f8fc] disabled:text-[#68728a]'
const button = 'inline-flex h-10 items-center justify-center gap-2 rounded-xl px-4 text-xs font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-50'

// Spec 47, section 5.3: add or edit one permission. A system permission keeps
// its code and group.
export default function PermissionDrawer({ permission, modules, onClose, onSaved }: { permission: Permission | null; modules: string[]; onClose: () => void; onSaved: (permission: Permission, created: boolean) => void }) {
  const creating = permission == null
  const [draft, setDraft] = useState<PermissionDraft>(() => ({
    code: permission?.code ?? '', name: permission?.name ?? '', description: permission?.description ?? '', moduleCode: permission?.moduleCode ?? '',
  }))
  const [errors, setErrors] = useState<PermissionErrors>({})
  const [failure, setFailure] = useState('')
  const [pending, setPending] = useState(false)
  const system = permission?.system === true

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (pending) return
    const found = validatePermission(draft, creating)
    setErrors(found)
    setFailure('')
    if (Object.keys(found).length) return
    setPending(true)
    try {
      onSaved(creating ? await createPermission(draft) : await updatePermission(permission.id, draft), creating)
    } catch (error) {
      setFailure(apiErrorMessage(error, 'Unable to save the permission. Please try again.'))
    } finally {
      setPending(false)
    }
  }

  return <Drawer title={creating ? 'Add Permission' : 'Edit Permission'}
    description={creating ? 'A new permission does not open any page until a feature uses it.' : system ? 'A system permission is checked by the backend. Only its name and description can change.' : 'Change this permission.'}
    onClose={onClose} busy={pending}
    footer={<>
      <button type="submit" form="permission-form" disabled={pending} className={`${button} bg-[#273238] text-white hover:bg-[#1a2329]`}>{pending ? 'Saving…' : creating ? 'Add Permission' : 'Save Changes'}</button>
      <button type="button" onClick={onClose} disabled={pending} className={`${button} border border-[#e5e8f0] text-[#17213c] hover:bg-[#f7f8fc]`}>Cancel</button>
    </>}>
    <form id="permission-form" noValidate onSubmit={submit} className="space-y-4">
      {failure && <p role="alert" className="rounded-xl border border-[#fecaca] bg-[#fef2f2] px-3.5 py-2.5 text-xs leading-5 text-[#b91c1c]">{failure}</p>}
      <label className="block text-xs font-semibold text-[#17213c]">Code
        <input className={`${input} mt-1.5 font-mono`} value={draft.code} disabled={!creating} maxLength={60} placeholder="REPORT_VIEW"
          aria-invalid={Boolean(errors.code)} onChange={event => setDraft({ ...draft, code: toCode(event.target.value) })} />
        {errors.code && <span className="mt-1 block font-normal text-[#b91c1c]">{errors.code}</span>}
      </label>
      <label className="block text-xs font-semibold text-[#17213c]">Name
        <input className={`${input} mt-1.5`} value={draft.name} maxLength={100} aria-invalid={Boolean(errors.name)}
          onChange={event => setDraft({ ...draft, name: event.target.value })} />
        {errors.name && <span className="mt-1 block font-normal text-[#b91c1c]">{errors.name}</span>}
      </label>
      <label className="block text-xs font-semibold text-[#17213c]">Description
        <textarea className={`${input} mt-1.5 h-20 py-2`} value={draft.description} maxLength={500} aria-invalid={Boolean(errors.description)}
          onChange={event => setDraft({ ...draft, description: event.target.value })} />
        {errors.description && <span className="mt-1 block font-normal text-[#b91c1c]">{errors.description}</span>}
      </label>
      <label className="block text-xs font-semibold text-[#17213c]">Group
        <input className={`${input} mt-1.5 font-mono`} value={draft.moduleCode} disabled={system} maxLength={50} list="permission-modules"
          placeholder="REPORTS" aria-invalid={Boolean(errors.moduleCode)} onChange={event => setDraft({ ...draft, moduleCode: toCode(event.target.value) })} />
        <datalist id="permission-modules">{modules.map(code => <option key={code} value={code}>{moduleLabel(code)}</option>)}</datalist>
        {errors.moduleCode ? <span className="mt-1 block font-normal text-[#b91c1c]">{errors.moduleCode}</span>
          : <span className="mt-1 block font-normal text-[#9ca3af]">Permissions of the same group are shown together.</span>}
      </label>
    </form>
  </Drawer>
}
