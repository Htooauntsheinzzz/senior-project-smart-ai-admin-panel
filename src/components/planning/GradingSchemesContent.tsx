import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Modal from '../ui/Modal'
import TablePagination from '../ui/TablePagination'
import { usePagedRows } from '../../hooks/usePagedRows'
import { useAuth } from '../../hooks/useAuth'
import type { GradingScheme, RepeatPolicy, SchemeStatus } from '../../types/enrollmentPlanning'
import { REPEAT_POLICIES } from '../../types/enrollmentPlanning'
import { activateGradingScheme, getGradingScheme, getGradingSchemes, setRepeatPolicy } from '../../services/academicResultService'
import { formatDateTime, formatPoint, gpaMethodHints, gpaMethodLabels, isForbidden, planningError, pointsEntered, repeatPolicyLabel, repeatPolicyLabels, schemeStatuses } from '../../utils/enrollmentPlanning'
import { ActionMenu, Badge, CampusTable, CodeChip, FilterSelect, PageHeader, SearchInput, SerialChip, SuccessToast, SummaryCards, TableState, primaryButton } from '../campus/CampusUi'
import GradingSchemeForm from './GradingSchemeForm'
import { ConfirmModal, DefinitionList, ErrorText, PermissionNotice, darkModalButton, modalButton } from './PlanningUi'

// Grading Schemes (sidebar: Enrollment Planning › Grading Schemes; spec 48, section 2). The backend returns every
// scheme in one array, so the list is searched and paged here. Reads need ACADEMIC_RESULT_VIEW or _MANAGE; every
// write needs ACADEMIC_RESULT_MANAGE, so the write actions are hidden without it.

const NOT_SET = { bg: '#fef3c7', text: '#b45309' }

export default function GradingSchemesContent({ onDrawerChange }: { onDrawerChange: (open: boolean) => void }) {
  const { hasPermission } = useAuth()
  const canManage = hasPermission('ACADEMIC_RESULT_MANAGE')
  const [version, setVersion] = useState(0)
  const [result, setResult] = useState<{ version: number; rows?: GradingScheme[]; error?: unknown } | null>(null)
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState<SchemeStatus | ''>('')
  const [drawer, setDrawer] = useState<{ scheme?: GradingScheme } | null>(null)
  const [viewing, setViewing] = useState<string | null>(null)
  const [activating, setActivating] = useState<GradingScheme | null>(null)
  const [policyFor, setPolicyFor] = useState<GradingScheme | null>(null)
  const [message, setMessage] = useState('')
  const [actionError, setActionError] = useState('')
  const refresh = () => setVersion(previous => previous + 1)
  const dismiss = useCallback(() => setMessage(''), [setMessage])

  useEffect(() => {
    const controller = new AbortController()
    getGradingSchemes(controller.signal)
      .then(rows => { if (!controller.signal.aborted) setResult({ version, rows }) })
      .catch(error => { if (!controller.signal.aborted) setResult({ version, error }) })
    return () => controller.abort()
  }, [version])

  const current = result?.version === version ? result : null
  const all = useMemo(() => current?.rows ?? [], [current])
  const filtered = useMemo(() => {
    const text = query.trim().toLowerCase()
    return all.filter(row => (!status || row.status === status) && (!text || [row.code, row.name].some(value => value.toLowerCase().includes(text))))
  }, [all, query, status])
  const paged = usePagedRows(filtered, JSON.stringify([query, status]))
  const activeScheme = all.find(row => row.active) ?? null
  const forbidden = current?.error !== undefined && isForbidden(current.error)

  function openDrawer(next: { scheme?: GradingScheme } | null) { setDrawer(next); onDrawerChange(!!next) }
  async function openEdit(schemeId: string) {
    setActionError('')
    try { openDrawer({ scheme: await getGradingScheme(schemeId) }) } catch (error) { setActionError(planningError(error)) }
  }
  const canChangePolicy = (scheme: GradingScheme) => canManage && (scheme.repeatPolicy == null || !scheme.inUse)

  function actions(scheme: GradingScheme) {
    return [
      { label: 'View details', onSelect: () => setViewing(scheme.id) },
      ...(canManage && scheme.editable ? [{ label: 'Edit', onSelect: () => { void openEdit(scheme.id) } }] : []),
      ...(canChangePolicy(scheme) ? [{ label: scheme.repeatPolicy ? 'Change retake policy' : 'Set retake policy', onSelect: () => setPolicyFor(scheme) }] : []),
      ...(canManage && !scheme.active ? [{ label: 'Activate', onSelect: () => setActivating(scheme) }] : []),
    ]
  }

  return <main className="min-w-0 text-[#17213c]">
    <PageHeader title="Grading Schemes" description="The official grade points of A to F and the retake policy. The active scheme supplies the grades for course results, GPA and earned credits."
      actions={canManage ? <button type="button" onClick={() => openDrawer({})} disabled={!!drawer} className={primaryButton}><img src="/assets/figma/faculty-plus.svg" width="15" height="15" alt="" />Add Scheme</button> : undefined}>
      <SummaryCards label="Grading scheme summary" items={[
        { label: 'Total Schemes', value: current?.rows ? all.length : null, tone: 'violet' },
        { label: 'Active', value: current?.rows ? all.filter(row => row.active).length : null, tone: 'green' },
        { label: 'Draft', value: current?.rows ? all.filter(row => row.status === 'DRAFT').length : null, tone: 'amber' },
        { label: 'Retired', value: current?.rows ? all.filter(row => row.status === 'RETIRED').length : null, tone: 'neutral' },
      ]} />
    </PageHeader>
    <div className="flex flex-wrap items-center gap-2.5 border-b-[1.25px] border-[#e5e8f0] bg-white px-4 py-3 sm:px-6">
      <SearchInput label="Search grading schemes" placeholder="Search scheme code or name…" value={query} onChange={setQuery} />
      <FilterSelect label="Scheme status" allLabel="All Statuses" value={status} onChange={value => setStatus(value as SchemeStatus | '')} options={(['ACTIVE', 'DRAFT', 'RETIRED'] as const).map(value => ({ value, label: schemeStatuses[value].label }))} />
      <p className="text-[13px] text-[#68728a] sm:ml-auto">{current?.rows ? `Active scheme: ${activeScheme ? activeScheme.code : 'none'}` : '—'}</p>
    </div>
    <section aria-label="Grading scheme directory" className="px-4 pt-4 pb-6 sm:px-6">
      {actionError && <p role="alert" className="mb-3 text-[13px] text-[#d80255]">{actionError} <button type="button" onClick={() => setActionError('')} className="underline">Dismiss</button></p>}
      {current?.rows && !activeScheme && <p className="mb-3 rounded-xl border border-[#fde68a] bg-[#fffbeb] px-3.5 py-2.5 text-[13px] text-[#92400e]">No grading scheme is active, so course results cannot be entered yet. {canManage ? 'Add a scheme, enter all seven grade points and activate it.' : 'Ask an administrator who manages academic results to activate one.'}</p>}
      {forbidden ? <PermissionNotice text="Your role cannot see grading schemes. Ask a Super Admin or an Admin for the Academic Result permission." /> :
        <CampusTable label="Grading schemes table" caption="Row numbers, scheme codes and names, retake policies, GPA methods, grade points entered, status, use by finalized results and actions" minWidth={1100}
          headers={['No.', 'Scheme', 'Retake Policy', 'GPA Method', 'Grade Points', 'Status', 'In Use', 'Actions']}
          state={<TableState loading={!current} error={current?.error !== undefined ? planningError(current.error) : undefined} empty={!paged.rows.length} loadingText="Loading grading schemes…"
            emptyText={query || status ? 'No grading schemes match your search and filter.' : 'No grading schemes yet. Add the first scheme to start entering course results.'} onRetry={refresh} />}>
          {paged.rows.map((scheme, index) => { const s = schemeStatuses[scheme.status]; return <tr key={scheme.id}>
            <td className="px-3.5 py-3"><SerialChip value={paged.offset + index + 1} /></td>
            <th scope="row" className="px-3.5 py-3 font-semibold"><CodeChip>{scheme.code}</CodeChip><span className="block pt-1">{scheme.name}</span></th>
            <td className="px-3.5 py-3">{scheme.repeatPolicy ? repeatPolicyLabels[scheme.repeatPolicy] : <Badge bg={NOT_SET.bg} text={NOT_SET.text}>Not set</Badge>}</td>
            <td className="px-3.5 py-3">{gpaMethodLabels[scheme.gpaMethod]}</td>
            <td className="px-3.5 py-3 text-[#68728a]">{pointsEntered(scheme)} of 7 entered</td>
            <td className="px-3.5 py-3"><Badge bg={s.bg} text={s.text} dot>{s.label}</Badge></td>
            <td className="px-3.5 py-3 text-[#68728a]">{scheme.inUse ? 'Yes, locked' : 'No'}</td>
            <td className="px-3.5 py-3"><ActionMenu label={`Actions for ${scheme.code}`} disabled={!!drawer} items={actions(scheme)} /></td>
          </tr> })}
        </CampusTable>}
      {!current?.error && <TablePagination label="Grading scheme pagination" noun="schemes" paging={paged} />}
    </section>
    {drawer && <GradingSchemeForm key={drawer.scheme?.id ?? 'new'} scheme={drawer.scheme} onClose={() => openDrawer(null)} onSaved={(saved, operation) => { openDrawer(null); refresh(); setMessage(`${saved.code} was ${operation} successfully.`) }} />}
    {viewing && <SchemeDetails schemeId={viewing} onClose={() => setViewing(null)} canManage={canManage}
      onEdit={scheme => { setViewing(null); openDrawer({ scheme }) }} onActivate={scheme => { setViewing(null); setActivating(scheme) }} onPolicy={scheme => { setViewing(null); setPolicyFor(scheme) }} canChangePolicy={canChangePolicy} />}
    {activating && <ActivateScheme scheme={activating} replaces={activeScheme && activeScheme.id !== activating.id ? activeScheme : null} onClose={() => setActivating(null)}
      onActivated={saved => { setActivating(null); refresh(); setMessage(`${saved.code} is now the active grading scheme. Course results use its grades.`) }} />}
    {policyFor && <RepeatPolicyModal scheme={policyFor} onClose={() => setPolicyFor(null)} onSaved={saved => { setPolicyFor(null); refresh(); setMessage(`Retake policy of ${saved.code}: ${repeatPolicyLabel(saved.repeatPolicy)}.`) }} />}
    <SuccessToast message={message} onDismiss={dismiss} />
  </main>
}

function SchemeDetails({ schemeId, onClose, onEdit, onActivate, onPolicy, canManage, canChangePolicy }: { schemeId: string; onClose: () => void; onEdit: (scheme: GradingScheme) => void; onActivate: (scheme: GradingScheme) => void; onPolicy: (scheme: GradingScheme) => void; canManage: boolean; canChangePolicy: (scheme: GradingScheme) => boolean }) {
  const [attempt, setAttempt] = useState(0)
  const [result, setResult] = useState<{ attempt: number; data?: GradingScheme; error?: string } | null>(null)
  useEffect(() => {
    const controller = new AbortController()
    getGradingScheme(schemeId, controller.signal).then(data => { if (!controller.signal.aborted) setResult({ attempt, data }) }).catch(error => { if (!controller.signal.aborted) setResult({ attempt, error: planningError(error) }) })
    return () => controller.abort()
  }, [schemeId, attempt])
  const current = result?.attempt === attempt ? result : null
  const scheme = current?.data
  return <Modal title="Grading Scheme Details" width={620} onClose={onClose}>
    {!current ? <p role="status" className="text-sm text-[#68728a]">Loading…</p> : current.error ? <div role="alert" className="text-sm text-[#68728a]"><p>{current.error}</p><button type="button" className={`${modalButton} mt-4`} onClick={() => setAttempt(previous => previous + 1)}>Retry</button></div> : scheme && <>
      <DefinitionList rows={[
        ['Code', <CodeChip key="code">{scheme.code}</CodeChip>], ['Name', scheme.name], ['Description', scheme.description || '—'],
        ['Retake policy', repeatPolicyLabel(scheme.repeatPolicy)], ['GPA method', `${gpaMethodLabels[scheme.gpaMethod]}. ${gpaMethodHints[scheme.gpaMethod]}`], ['Status', <Badge key="status" bg={schemeStatuses[scheme.status].bg} text={schemeStatuses[scheme.status].text} dot>{schemeStatuses[scheme.status].label}</Badge>],
        ['In use', scheme.inUse ? 'Yes. Finalized results use it, so its grades can no longer change.' : 'No'], ['Activated', formatDateTime(scheme.activatedAt)], ['Last updated', formatDateTime(scheme.updatedAt)],
      ]} />
      <div className="mt-4 overflow-x-auto rounded-xl border-[1.25px] border-[#e5e8f0]"><table className="w-full text-left text-[13px]"><caption className="sr-only">Grade definitions</caption>
        <thead className="bg-[#f7f8fc] text-[11px] font-bold tracking-[0.04em] text-[#68728a] uppercase"><tr>{['Grade', 'Points', 'Counts in GPA', 'Earns credit', 'Passing'].map(label => <th key={label} scope="col" className="px-3 py-2">{label}</th>)}</tr></thead>
        <tbody>{scheme.definitions.map(row => <tr key={row.id} className="border-t-[1.25px] border-[#e5e8f0]"><th scope="row" className="px-3 py-2 font-bold">{row.gradeCode}</th><td className="px-3 py-2">{formatPoint(row.gradePoint)}</td>{[row.countsInGpa, row.earnsCredit, row.passing].map((flag, i) => <td key={i} className="px-3 py-2">{flag ? 'Yes' : 'No'}</td>)}</tr>)}</tbody>
      </table></div>
      {scheme.activationIssues.length > 0 && <div className="mt-4 rounded-xl border border-[#fde68a] bg-[#fffbeb] px-3.5 py-2.5 text-xs leading-5 text-[#92400e]"><p className="font-semibold">Not ready to activate</p><ul className="mt-1 list-disc pl-4">{scheme.activationIssues.map(issue => <li key={issue}>{issue}</li>)}</ul></div>}
      {canManage && <div className="mt-6 flex flex-wrap justify-end gap-3">
        {canChangePolicy(scheme) && <button type="button" className={modalButton} onClick={() => onPolicy(scheme)}>{scheme.repeatPolicy ? 'Change retake policy' : 'Set retake policy'}</button>}
        {scheme.editable && <button type="button" className={modalButton} onClick={() => onEdit(scheme)}>Edit</button>}
        {!scheme.active && <button type="button" className={darkModalButton} onClick={() => onActivate(scheme)}>Activate</button>}
      </div>}
    </>}
  </Modal>
}

function ActivateScheme({ scheme, replaces, onClose, onActivated }: { scheme: GradingScheme; replaces: GradingScheme | null; onClose: () => void; onActivated: (saved: GradingScheme) => void }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const lock = useRef(false)
  async function confirm() {
    if (lock.current) return
    lock.current = true; setBusy(true); setError('')
    try { onActivated(await activateGradingScheme(scheme.id)) } catch (failure) { setError(planningError(failure)); lock.current = false; setBusy(false) }
  }
  const blocked = scheme.activationIssues.length > 0
  return <ConfirmModal title="Activate grading scheme?" confirmLabel="Activate" busyLabel="Activating…" busy={busy} error={error} onConfirm={() => { void confirm() }} onClose={onClose} disabled={blocked}>
    <p>Activate <strong className="text-[#17213c]">{scheme.code} — {scheme.name}</strong>? New course results will use its grades.</p>
    {replaces && <p className="mt-2">The active scheme <strong className="text-[#17213c]">{replaces.code}</strong> will be retired. Results that already use it keep their grades.</p>}
    {blocked && <div className="mt-3 rounded-xl border border-[#fde68a] bg-[#fffbeb] px-3.5 py-2.5 text-xs leading-5 text-[#92400e]"><p className="font-semibold">Complete the scheme first</p><ul className="mt-1 list-disc pl-4">{scheme.activationIssues.map(issue => <li key={issue}>{issue}</li>)}</ul></div>}
  </ConfirmModal>
}

function RepeatPolicyModal({ scheme, onClose, onSaved }: { scheme: GradingScheme; onClose: () => void; onSaved: (saved: GradingScheme) => void }) {
  const [value, setValue] = useState<RepeatPolicy | ''>(scheme.repeatPolicy ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const lock = useRef(false)
  async function save() {
    if (lock.current) return
    if (scheme.inUse && !value) { setError('Choose a policy.'); return }
    lock.current = true; setBusy(true); setError('')
    try { onSaved(await setRepeatPolicy(scheme.id, value || null)) } catch (failure) { setError(planningError(failure)); lock.current = false; setBusy(false) }
  }
  return <Modal title={scheme.repeatPolicy ? 'Change retake policy' : 'Set retake policy'} busy={busy} onClose={onClose}>
    <p className="text-sm leading-6 text-[#68728a]">How repeated attempts of one course count for <strong className="text-[#17213c]">{scheme.code}</strong>.{scheme.inUse && ' Finalized results use this scheme, so the policy can be set once and not changed afterwards.'}</p>
    <fieldset className="mt-4 space-y-2"><legend className="sr-only">Retake policy</legend>
      {REPEAT_POLICIES.map(policy => <label key={policy} className="flex items-center gap-2.5 rounded-xl border-[1.25px] border-[#e5e8f0] px-3.5 py-2.5 text-[13px] font-semibold"><input type="radio" name="repeat-policy" checked={value === policy} onChange={() => setValue(policy)} className="size-4 accent-[#273238]" />{repeatPolicyLabels[policy]}</label>)}
      {!scheme.inUse && <label className="flex items-center gap-2.5 rounded-xl border-[1.25px] border-[#e5e8f0] px-3.5 py-2.5 text-[13px] font-semibold text-[#68728a]"><input type="radio" name="repeat-policy" checked={value === ''} onChange={() => setValue('')} className="size-4 accent-[#273238]" />Not set yet</label>}
    </fieldset>
    <ErrorText>{error}</ErrorText>
    <div className="mt-6 flex justify-end gap-3"><button type="button" disabled={busy} className={modalButton} onClick={onClose}>Cancel</button><button type="button" disabled={busy || value === (scheme.repeatPolicy ?? '')} className={darkModalButton} onClick={() => { void save() }}>{busy ? 'Saving…' : 'Save'}</button></div>
  </Modal>
}
