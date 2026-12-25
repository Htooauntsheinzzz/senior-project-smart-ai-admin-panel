import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import Pagination from '../ui/Pagination'
import { useAuth } from '../../hooks/useAuth'
import type { CurriculumStatus, CurriculumVersion } from '../../types/enrollmentPlanning'
import { getActiveCurriculum, getCurriculum, getCurriculums, setCurriculumStatus } from '../../services/curriculumService'
import { getProgramDirectory, type ApiProgram } from '../../services/programService'
import { TABLE_PAGE_SIZE, pageSummary } from '../../utils/pagination'
import { curriculumStatuses, curriculumTitle, displayYear, formatDateTime, formatDay, isForbidden, planningError } from '../../utils/enrollmentPlanning'
import { ActionMenu, Badge, CampusTable, CodeChip, DetailsModal, FilterSelect, PageHeader, SearchInput, SerialChip, SuccessToast, TableState, primaryButton } from '../campus/CampusUi'
import CurriculumForm from './CurriculumForm'
import { ConfirmModal, PermissionNotice } from './PlanningUi'

// Curriculum Versions (sidebar: Enrollment Planning › Curriculum Versions; spec 48, section 4). Server-paged list
// (10 rows) filtered by program, status and search. Only one version per program is active: activating another
// archives it, and the confirmation names the version that will be archived.

const describe = (error: unknown) => planningError(error)

export default function CurriculumsContent({ onDrawerChange }: { onDrawerChange: (open: boolean) => void }) {
  const navigate = useNavigate()
  const { hasPermission } = useAuth()
  const canManage = hasPermission('CURRICULUM_MANAGE')
  const [query, setQuery] = useState('')
  const [programId, setProgramId] = useState('')
  const [status, setStatus] = useState<CurriculumStatus | ''>('')
  const [page, setPage] = useState(1)
  const [version, setVersion] = useState(0)
  const [result, setResult] = useState<{ key: string; rows?: CurriculumVersion[]; total?: number; pages?: number; error?: unknown } | null>(null)
  const [programs, setPrograms] = useState<ApiProgram[]>([])
  const [programError, setProgramError] = useState('')
  const [drawer, setDrawer] = useState<{ curriculum?: CurriculumVersion } | null>(null)
  const [viewing, setViewing] = useState<string | null>(null)
  const [changing, setChanging] = useState<{ curriculum: CurriculumVersion; action: 'activate' | 'archive' } | null>(null)
  const [message, setMessage] = useState('')
  const [actionError, setActionError] = useState('')
  const refresh = () => setVersion(previous => previous + 1)
  const dismiss = useCallback(() => setMessage(''), [setMessage])
  const key = JSON.stringify([query.trim(), programId, status, page, version])

  useEffect(() => {
    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      getCurriculums({ query, programId, status }, page - 1, TABLE_PAGE_SIZE, controller.signal)
        .then(data => {
          if (controller.signal.aborted) return
          if (page > Math.max(1, data.totalPages)) { setPage(Math.max(1, data.totalPages)); return }
          setResult({ key, rows: data.rows, total: data.totalElements, pages: data.totalPages })
        })
        .catch(error => { if (!controller.signal.aborted) setResult({ key, error }) })
    }, 250)
    return () => { controller.abort(); window.clearTimeout(timer) }
    // key carries every input of the request.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])

  useEffect(() => {
    const controller = new AbortController()
    getProgramDirectory({ query: '', facultyId: '', departmentId: '', degreeId: '', status: '' }, controller.signal)
      .then(rows => { if (!controller.signal.aborted) { setPrograms(rows); setProgramError('') } })
      .catch(error => { if (!controller.signal.aborted) setProgramError(isForbidden(error) ? 'Your role cannot list programs, so the program choices are not available.' : `Programs could not be loaded. ${planningError(error)}`) })
    return () => controller.abort()
  }, [])

  const current = result?.key === key ? result : null
  const rows = current?.rows ?? []
  const forbidden = current?.error !== undefined && isForbidden(current.error)
  function openDrawer(next: { curriculum?: CurriculumVersion } | null) { setDrawer(next); onDrawerChange(!!next) }
  function change(apply: () => void) { apply(); setPage(1) }
  async function openEdit(curriculumId: string) {
    setActionError('')
    try { openDrawer({ curriculum: await getCurriculum(curriculumId) }) } catch (error) { setActionError(planningError(error)) }
  }
  const planningPath = (row: CurriculumVersion) => `/admin/curriculums/${row.id}/planning`

  return <main className="min-w-0 text-[#17213c]">
    <PageHeader title="Curriculum Versions" description="The curriculum of each program by cohort. The AI enrollment planner reads the published planning rules of the version assigned to a student."
      actions={canManage ? <button type="button" disabled={!!drawer} onClick={() => openDrawer({})} className={primaryButton}><img src="/assets/figma/faculty-plus.svg" width="15" height="15" alt="" />Add Version</button> : undefined} />
    <div className="flex flex-wrap items-center gap-2.5 border-b-[1.25px] border-[#e5e8f0] bg-white px-4 py-3 sm:px-6">
      <SearchInput label="Search curriculum versions" placeholder="Search version code or name…" value={query} onChange={value => change(() => setQuery(value))} />
      <FilterSelect label="Program" allLabel="All Programs" value={programId} onChange={value => change(() => setProgramId(value))} options={programs.map(program => ({ value: program.id, label: `${program.code} — ${program.name}` }))} />
      <FilterSelect label="Version status" allLabel="All Statuses" value={status} onChange={value => change(() => setStatus(value as CurriculumStatus | ''))} options={(['ACTIVE', 'ARCHIVED'] as const).map(value => ({ value, label: curriculumStatuses[value].label }))} />
      <p className="text-[13px] text-[#68728a] sm:ml-auto">{current?.rows ? `${current.total} ${current.total === 1 ? 'version' : 'versions'}` : '—'}</p>
    </div>
    <section aria-label="Curriculum version directory" className="px-4 pt-4 pb-6 sm:px-6">
      {actionError && <p role="alert" className="mb-3 text-[13px] text-[#d80255]">{actionError} <button type="button" onClick={() => setActionError('')} className="underline">Dismiss</button></p>}
      {programError && <p role="alert" className="mb-3 text-xs text-[#68728a]">{programError}</p>}
      {forbidden ? <PermissionNotice text="Your role cannot see curriculum versions. Ask a Super Admin or an Admin for the Curriculum permission." /> :
        <CampusTable label="Curriculum versions table" caption="Row numbers, versions, programs, academic years, effective dates, status, linked documents and actions" minWidth={1100}
          headers={['No.', 'Version', 'Program', 'Academic Year', 'Effective', 'Status', 'Documents', 'Actions']}
          state={<TableState loading={!current} error={current?.error !== undefined ? planningError(current.error) : undefined} empty={!rows.length} loadingText="Loading curriculum versions…"
            emptyText={query || programId || status ? 'No curriculum versions match your search and filters.' : 'No curriculum versions yet. Add the first version of a program.'} onRetry={refresh} />}>
          {rows.map((row, index) => { const s = curriculumStatuses[row.status]; return <tr key={row.id}>
            <td className="px-3.5 py-3"><SerialChip value={(page - 1) * TABLE_PAGE_SIZE + index + 1} /></td>
            <th scope="row" className="px-3.5 py-3 font-semibold"><CodeChip>{row.versionCode}</CodeChip><span className="block pt-1">{row.versionName}</span></th>
            <td className="px-3.5 py-3"><span className="font-semibold">{row.programCode}</span><span className="block text-[11.5px] text-[#68728a]">{row.programName}</span></td>
            <td className="px-3.5 py-3">{displayYear(row.academicYearLabel)}</td>
            <td className="px-3.5 py-3 whitespace-nowrap text-[#68728a]">{row.effectiveFrom || row.effectiveTo ? `${formatDay(row.effectiveFrom)} – ${formatDay(row.effectiveTo)}` : '—'}</td>
            <td className="px-3.5 py-3"><Badge bg={s.bg} text={s.text} dot>{s.label}</Badge></td>
            <td className="px-3.5 py-3">{row.documentCount}</td>
            <td className="px-3.5 py-3"><ActionMenu label={`Actions for ${row.versionCode}`} disabled={!!drawer} items={[
              { label: 'View details', onSelect: () => setViewing(row.id) },
              { label: 'Open planning rules', onSelect: () => navigate(planningPath(row)) },
              ...(canManage ? [{ label: 'Edit', onSelect: () => { void openEdit(row.id) } }] : []),
              ...(canManage && row.status === 'ARCHIVED' ? [{ label: 'Activate', onSelect: () => setChanging({ curriculum: row, action: 'activate' }) }] : []),
              ...(canManage && row.status === 'ACTIVE' ? [{ label: 'Archive', onSelect: () => setChanging({ curriculum: row, action: 'archive' }) }] : []),
            ]} /></td>
          </tr> })}
        </CampusTable>}
      {current?.rows && current.total! > 0 && <Pagination label="Curriculum version pagination" page={page} pageCount={Math.max(1, current.pages ?? 1)} onPage={setPage} summary={pageSummary((page - 1) * TABLE_PAGE_SIZE, rows.length, current.total ?? 0, 'versions')} />}
    </section>
    {drawer && <CurriculumForm key={drawer.curriculum?.id ?? 'new'} curriculum={drawer.curriculum} programs={programs} programError={programError} defaultProgramId={programId}
      onClose={() => openDrawer(null)} onSaved={(saved, operation) => { openDrawer(null); refresh(); setMessage(`${saved.versionCode} was ${operation} successfully${operation === 'created' ? ` as ${curriculumStatuses[saved.status].label.toLowerCase()}` : ''}.`) }} />}
    {viewing && <DetailsModal<CurriculumVersion> title="Curriculum Version Details" describeError={describe} load={signal => getCurriculum(viewing, signal)} onClose={() => setViewing(null)}
      onEdit={canManage ? data => { setViewing(null); openDrawer({ curriculum: data }) } : undefined}
      rows={c => [['Version code', <CodeChip key="code">{c.versionCode}</CodeChip>], ['Version name', c.versionName], ['Program', `${c.programCode} — ${c.programName}`], ['Department', c.departmentName ?? '—'],
        ['Academic year', displayYear(c.academicYearLabel)], ['Effective from', formatDay(c.effectiveFrom)], ['Effective to', formatDay(c.effectiveTo)],
        ['Status', <Badge key="status" bg={curriculumStatuses[c.status].bg} text={curriculumStatuses[c.status].text} dot>{curriculumStatuses[c.status].label}</Badge>],
        ['Documents', c.documentCount], ['Description', c.description || '—'], ['Last updated', formatDateTime(c.updatedAt ?? c.createdAt)],
        ['Planning rules', <button key="planning" type="button" onClick={() => navigate(planningPath(c))} className="font-semibold text-[#273238] underline focus-visible:outline-2">Open planning rules</button>]]} />}
    {changing && <ChangeStatus curriculum={changing.curriculum} action={changing.action} onClose={() => setChanging(null)}
      onDone={(saved, archived) => { setChanging(null); refresh(); setMessage(changing.action === 'activate' ? `${saved.versionCode} is now active${archived ? `; ${archived.versionCode} was archived` : ''}.` : `${saved.versionCode} was archived.`) }} />}
    <SuccessToast message={message} onDismiss={dismiss} />
  </main>
}

function ChangeStatus({ curriculum, action, onClose, onDone }: { curriculum: CurriculumVersion; action: 'activate' | 'archive'; onClose: () => void; onDone: (saved: CurriculumVersion, archived: CurriculumVersion | null) => void }) {
  const [replaced, setReplaced] = useState<{ row?: CurriculumVersion | null; error?: string } | null>(action === 'archive' ? { row: null } : null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const lock = useRef(false)
  useEffect(() => {
    if (action !== 'activate') return
    const controller = new AbortController()
    getActiveCurriculum(curriculum.programId, curriculum.id, controller.signal)
      .then(row => { if (!controller.signal.aborted) setReplaced({ row }) })
      .catch(failure => { if (!controller.signal.aborted) setReplaced({ error: planningError(failure) }) })
    return () => controller.abort()
  }, [action, curriculum])
  async function confirm() {
    if (lock.current) return
    lock.current = true; setBusy(true); setError('')
    try { onDone(await setCurriculumStatus(curriculum.id, action), replaced?.row ?? null) } catch (failure) { setError(planningError(failure)); lock.current = false; setBusy(false) }
  }
  return <ConfirmModal title={action === 'activate' ? 'Activate curriculum version?' : 'Archive curriculum version?'} confirmLabel={action === 'activate' ? 'Activate' : 'Archive'} busyLabel={action === 'activate' ? 'Activating…' : 'Archiving…'}
    busy={busy} error={error} onClose={onClose} onConfirm={() => { void confirm() }} disabled={!replaced}>
    <p>{action === 'activate' ? 'Activate' : 'Archive'} <strong className="text-[#17213c]">{curriculumTitle(curriculum)}</strong> of {curriculum.programCode}?</p>
    {action === 'activate' && (!replaced ? <p role="status" className="mt-2">Checking the program’s active version…</p>
      : replaced.error ? <p className="mt-2">The current active version could not be checked ({replaced.error}). Any active version of this program will be archived.</p>
        : replaced.row ? <p className="mt-2">The current active version <strong className="text-[#17213c]">{curriculumTitle(replaced.row)}</strong> will be archived. Students assigned to it keep their assignment.</p>
          : <p className="mt-2">The program has no other active version.</p>)}
    {action === 'archive' && <p className="mt-2">The program will have no active version until you activate one. Students assigned to this version keep their assignment.</p>}
  </ConfirmModal>
}
