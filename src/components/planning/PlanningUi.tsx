import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ShieldOff } from 'lucide-react'
import Modal from '../ui/Modal'

// Small building blocks shared by the Enrollment Planning pages (spec 48). Tables, filters, toasts and drawers come
// from CampusUi / ui so these pages look like the other management screens.

export const modalButton = 'rounded-xl border border-[#e5e8f0] px-4 py-2 text-sm font-semibold focus-visible:outline-2 disabled:opacity-50'
export const darkModalButton = `${modalButton} border-[#273238] bg-[#273238] text-white`
export const drawerButton = 'inline-flex items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-[13.5px] leading-[20.25px] font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-60'
export const smallButton = 'rounded-lg border-[1.25px] border-[#e5e8f0] bg-white px-3 py-1.5 text-xs font-semibold text-[#17213c] hover:bg-[#f7f8fc] focus-visible:outline-2 disabled:cursor-not-allowed disabled:opacity-50'
export const darkSmallButton = 'rounded-lg border-[1.25px] border-[#273238] bg-[#273238] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#1a2329] focus-visible:outline-2 disabled:cursor-not-allowed disabled:opacity-50'
export const inputClass = 'w-full rounded-xl border-[1.25px] border-[#e5e8f0] bg-white px-3 py-2 text-[13px] text-[#17213c] placeholder:text-[#68728a]/70 focus-visible:outline-2 aria-[invalid=true]:border-[#d80255] disabled:bg-[#f7f8fc]'

/** A white card with a heading, used for the parts of the planning rules page and the student panel. */
export function Panel({ title, description, actions, children, id }: { title: string; description?: ReactNode; actions?: ReactNode; children: ReactNode; id?: string }) {
  return <section aria-labelledby={id} className="rounded-xl border-[1.25px] border-[#e5e8f0] bg-white">
    <header className="flex flex-wrap items-start justify-between gap-3 border-b-[1.25px] border-[#e5e8f0] px-4 py-3">
      <div className="min-w-0"><h2 id={id} className="font-display text-sm leading-[21px] font-bold text-[#17213c]">{title}</h2>{description && <p className="mt-0.5 text-xs leading-[18px] text-[#68728a]">{description}</p>}</div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
    <div className="px-4 py-3">{children}</div>
  </section>
}

export function DefinitionList({ rows, columns = 1 }: { rows: [string, ReactNode][]; columns?: 1 | 2 }) {
  return <dl className={`grid gap-x-6 gap-y-2.5 text-sm ${columns === 2 ? 'sm:grid-cols-2' : ''}`}>{rows.map(([label, value]) => <div key={label} className="grid grid-cols-[140px_1fr] gap-3"><dt className="text-[#68728a]">{label}</dt><dd className="min-w-0 break-words text-[#17213c]">{value ?? '—'}</dd></div>)}</dl>
}

/** A refusal of the role rules, shown instead of an empty table. */
export function PermissionNotice({ text }: { text: string }) {
  return <div role="alert" className="flex items-start gap-3 rounded-xl border border-[#e5e8f0] bg-[#f7f8fc] px-4 py-3 text-[13px] leading-5 text-[#68728a]"><ShieldOff size={16} aria-hidden="true" className="mt-0.5 shrink-0" /><p>{text}</p></div>
}

export function ErrorText({ children }: { children: ReactNode }) {
  if (!children) return null
  return <p role="alert" className="mt-3 rounded-xl border border-[#fecdd3] bg-[#fff1f2] px-3.5 py-2.5 text-[13px] text-[#be123c]">{children}</p>
}

/** A confirmation dialog for a step that changes server data. busy keeps it open while the request runs. */
export function ConfirmModal({ title, children, confirmLabel, busyLabel, busy, error, onConfirm, onClose, disabled }: { title: string; children: ReactNode; confirmLabel: string; busyLabel: string; busy: boolean; error?: string; onConfirm: () => void; onClose: () => void; disabled?: boolean }) {
  return <Modal title={title} busy={busy} onClose={onClose}>
    <div className="text-sm leading-6 text-[#68728a]">{children}</div>
    <ErrorText>{error}</ErrorText>
    <div className="mt-6 flex flex-wrap justify-end gap-3"><button type="button" disabled={busy} className={modalButton} onClick={onClose}>Cancel</button><button type="button" disabled={busy || disabled} className={darkModalButton} onClick={onConfirm}>{busy ? busyLabel : confirmLabel}</button></div>
  </Modal>
}

export function TextLink({ to, children }: { to: string; children: ReactNode }) {
  return <Link to={to} className="font-semibold text-[#273238] underline focus-visible:outline-2">{children}</Link>
}
