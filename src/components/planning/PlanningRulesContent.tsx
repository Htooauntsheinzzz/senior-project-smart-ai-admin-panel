import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, CircleAlert, Info, RefreshCw, TriangleAlert } from 'lucide-react'
import { useAuth } from '../../hooks/useAuth'
import type { KnowledgeDocument } from '../../types/knowledge'
import type { CurriculumVersion, PlanningDraft, PlanningIssue, PlanningRules } from '../../types/enrollmentPlanning'
import { getCurriculum, getPlanningRules, publishPlanningRules, savePlanningDraft, setPlanningSource } from '../../services/curriculumService'
import { getCourseDirectory, type ApiCourse } from '../../services/courseService'
import { PERMISSIONS } from '../../utils/permissions'
import {
  curriculumStatuses, curriculumTitle, displayYear, draftFromRules, draftProblems, editableStatuses, errorCode, fieldLabel, formatDateTime, importStatuses,
  isForbidden, issueCounts, issueLocation, planningError, pollingStatuses, sameDraft,
} from '../../utils/enrollmentPlanning'
import { Badge, CodeChip, PageHeader, SuccessToast, primaryButton, secondaryButton } from '../campus/CampusUi'
import PlanningDocuments from './PlanningDocuments'
import PlanningDraftEditor from './PlanningDraftEditor'
import { ConfirmModal, DefinitionList, ErrorText, Panel, PermissionNotice, TextLink } from './PlanningUi'

// Planning rules of one curriculum version (route /admin/curriculums/:id/planning; spec 48, section 5).
// GET planning-rules drives the page: NO_SOURCE / SOURCE_NOT_ELIGIBLE → choose a document; SOURCE_PROCESSING /
// IMPORT_PENDING → poll every 5 s (stopped on navigation); SOURCE_FAILED → link to the AI Knowledge Base and manual
// entry; REVIEW_REQUIRED → edit, save, publish; PUBLISHED → publication details and whether the planner serves them.
// A draft is saved with the revision it was loaded from. A stale revision keeps the local edits and loads the
// latest rules beside them so the administrator decides.

const POLL_MS = 5000
type Edit = { base: PlanningRules; draft: PlanningDraft; saved: PlanningDraft }
const severityStyle = { ERROR: { icon: CircleAlert, color: '#dc2626', bg: '#fef2f2', label: 'Error' }, WARNING: { icon: TriangleAlert, color: '#b45309', bg: '#fffbeb', label: 'Warning' }, INFO: { icon: Info, color: '#2563eb', bg: '#eff6ff', label: 'Info' } } as const

export default function PlanningRulesContent({ curriculumId, onDrawerChange }: { curriculumId: string; onDrawerChange: (open: boolean) => void }) {
  const { hasPermission, hasAnyPermission } = useAuth()
  const canManage = hasPermission('CURRICULUM_MANAGE')
  const canReadDocuments = hasAnyPermission(PERMISSIONS.knowledge)
  const canManageDocuments = hasPermission('KNOWLEDGE_MANAGE')
  const [curriculum, setCurriculum] = useState<{ data?: CurriculumVersion; error?: unknown } | null>(null)
  const [rules, setRules] = useState<PlanningRules | null>(null)
  const [loadError, setLoadError] = useState<unknown>(null)
  const [edit, setEdit] = useState<Edit | null>(null)
  const [stale, setStale] = useState<PlanningRules | null>(null)
  const [courses, setCourses] = useState<ApiCourse[] | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [busy, setBusy] = useState<'' | 'save' | 'publish' | 'source'>('')
  const [actionError, setActionError] = useState('')
  const [confirmPublish, setConfirmPublish] = useState(false)
  const [sourceChoice, setSourceChoice] = useState<KnowledgeDocument | null>(null)
  const [documentsKey, setDocumentsKey] = useState(0)
  const [message, setMessage] = useState('')
  const lock = useRef(false)
  const dismiss = useCallback(() => setMessage(''), [setMessage])

  const adopt = useCallback((next: PlanningRules) => {
    setRules(next); setLoadError(null); setStale(null)
    const draft = draftFromRules(next)
    setEdit({ base: next, draft, saved: draft })
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    getCurriculum(curriculumId, controller.signal).then(data => { if (!controller.signal.aborted) setCurriculum({ data }) }).catch(error => { if (!controller.signal.aborted) setCurriculum({ error }) })
    getPlanningRules(curriculumId, controller.signal).then(data => { if (!controller.signal.aborted) adopt(data) }).catch(error => { if (!controller.signal.aborted) setLoadError(error) })
    return () => controller.abort()
  }, [curriculumId, attempt, adopt])

  // Course codes for resolving imported references (any course; a lookup failure only disables the suggestions).
  useEffect(() => {
    if (!canManage) return
    const controller = new AbortController()
    getCourseDirectory({ query: '', facultyId: '', departmentId: '', programId: '', year: '', term: '', status: '' }, controller.signal)
      .then(rows => { if (!controller.signal.aborted) setCourses(rows) }).catch(() => { /* typed codes are still sent; the server resolves them */ })
    return () => controller.abort()
  }, [canManage])

  // Poll while the source file is processed or imported. The timer and the request stop when the page unmounts.
  const polling = !!rules && pollingStatuses.includes(rules.importStatus)
  useEffect(() => {
    if (!polling) return
    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      getPlanningRules(curriculumId, controller.signal).then(data => { if (!controller.signal.aborted) adopt(data) }).catch(error => { if (!controller.signal.aborted && isForbidden(error)) setLoadError(error) })
    }, POLL_MS)
    return () => { controller.abort(); window.clearTimeout(timer) }
  }, [polling, rules, curriculumId, adopt])

  const dirty = !!edit && !sameDraft(edit.draft, edit.saved)
  const editable = !!rules && editableStatuses.includes(rules.importStatus)
  const issues = edit?.base.issues ?? []
  const counts = issueCounts(issues)
  const canPublish = canManage && editable && !dirty && !stale && !!edit && edit.base.revision > 0 && edit.base.ruleSetStatus === 'REVIEW_REQUIRED' && counts.errors === 0

  async function reloadAfterConflict(error: unknown) {
    const code = errorCode(error)
    try {
      const latest = await getPlanningRules(curriculumId)
      if (code === 'PLANNING_REVISION_STALE' && dirty) { setStale(latest); setRules(latest) }
      else adopt(latest)
    } catch { /* keep the page as it is */ }
  }

  async function save() {
    if (lock.current || !edit) return
    const problems = draftProblems(edit.draft)
    if (problems.length) { setActionError(problems.join(' ')); return }
    lock.current = true; setBusy('save'); setActionError('')
    try {
      const saved = await savePlanningDraft(curriculumId, edit.draft, edit.base.revision)
      adopt(saved)
      const c = issueCounts(saved.issues)
      setMessage(`Draft saved as revision ${saved.revision}. ${c.errors ? `${c.errors} ${c.errors === 1 ? 'error blocks' : 'errors block'} publication.` : 'It can be published.'}`)
    } catch (error) {
      setActionError(planningError(error))
      if (['PLANNING_REVISION_STALE', 'PLANNING_SOURCE_NOT_ELIGIBLE', 'PLANNING_SOURCE_NOT_SET'].includes(errorCode(error))) await reloadAfterConflict(error)
    } finally { lock.current = false; setBusy('') }
  }

  async function publish() {
    if (lock.current || !edit) return
    lock.current = true; setBusy('publish'); setActionError('')
    try {
      await publishPlanningRules(curriculumId, edit.base.revision)
      const latest = await getPlanningRules(curriculumId)
      adopt(latest); setConfirmPublish(false)
      setMessage(`Revision ${edit.base.revision} was published. ${latest.serving ? 'The planner is serving these rules now.' : 'The planner is not serving them yet; check the planning document.'}`)
    } catch (error) {
      setConfirmPublish(false); setActionError(planningError(error))
      await reloadAfterConflict(error)
    } finally { lock.current = false; setBusy('') }
  }

  async function chooseSource(document: KnowledgeDocument) {
    if (lock.current) return
    lock.current = true; setBusy('source'); setActionError('')
    try {
      adopt(await setPlanningSource(curriculumId, document.id))
      setSourceChoice(null); setDocumentsKey(previous => previous + 1)
      setMessage(`${document.title} is now the planning source.`)
    } catch (error) { setSourceChoice(null); setActionError(planningError(error)) } finally { lock.current = false; setBusy('') }
  }

  const c = curriculum?.data
  const status = rules ? importStatuses[rules.importStatus] : null
  const header = <PageHeader title="Planning Rules" description={c ? `${curriculumTitle(c)} · ${c.programCode} ${c.programName} · ${displayYear(c.academicYearLabel)}` : 'Curriculum rules the AI enrollment planner checks: credit limits, requirement groups and prerequisites.'}
    actions={<Link to="/admin/curriculums" className={secondaryButton}><ArrowLeft size={14} aria-hidden="true" />Curriculum Versions</Link>} />

  if (loadError && !rules) return <main className="min-w-0 text-[#17213c]">{header}<div className="px-4 py-6 sm:px-6">
    {isForbidden(loadError) ? <PermissionNotice text="Your role cannot see planning rules. Ask a Super Admin or an Admin for the Curriculum permission." />
      : <div role="alert" className="rounded-xl border border-[#e5e8f0] bg-white px-4 py-10 text-center text-sm text-[#68728a]"><p>{planningError(loadError)}</p><button type="button" onClick={() => setAttempt(previous => previous + 1)} className="mt-3 rounded-xl border border-[#e5e8f0] px-4 py-2 font-semibold focus-visible:outline-2">Retry</button></div>}
  </div></main>

  return <main className="min-w-0 text-[#17213c]">
    {header}
    <div className="space-y-4 px-4 pt-4 pb-6 sm:px-6">
      {!rules || !edit || !status ? <p role="status" className="py-10 text-center text-sm text-[#68728a]">Loading planning rules…</p> : <>
        <Panel id="planning-status" title="Status" actions={<>{polling && <span role="status" className="inline-flex items-center gap-1.5 text-xs text-[#7c3aed]"><RefreshCw size={13} aria-hidden="true" className="animate-spin" />Checking every 5 seconds</span>}<Badge bg={status.bg} text={status.text} dot>{status.label}</Badge></>}
          description={status.help}>
          <DefinitionList columns={2} rows={[
            ['Curriculum', c ? <span key="c"><CodeChip>{c.versionCode}</CodeChip> <Badge bg={curriculumStatuses[c.status].bg} text={curriculumStatuses[c.status].text}>{curriculumStatuses[c.status].label}</Badge></span> : curriculum?.error ? 'Details unavailable' : '…'],
            ['Planner serving', rules.serving ? <Badge key="s" bg="#d1fae5" text="#059669" dot>Yes, students are answered from the published rules</Badge> : <Badge key="s" bg="#f3f4f6" text="#6b7280" dot>No</Badge>],
            ['Planning document', rules.source?.documentTitle ?? 'None chosen'],
            ['File', rules.source?.originalFilename ? `${rules.source.originalFilename}${rules.source.fileRevisionNumber != null ? ` (file revision ${rules.source.fileRevisionNumber})` : ''}` : '—'],
            ['Processing', rules.source?.processingStatus ?? '—'],
            ['Document usable', rules.source ? (rules.source.eligible ? 'Yes' : 'No — deleted, archived, unlinked or without a file') : '—'],
            ['Rule set', rules.revision > 0 ? `Revision ${rules.revision} · ${rules.ruleSetStatus === 'PUBLISHED' ? 'Published' : rules.ruleSetStatus === 'REVIEW_REQUIRED' ? 'Review required' : rules.ruleSetStatus ?? '—'} · ${rules.origin === 'MANUAL' ? 'Entered by an administrator' : rules.origin === 'IMPORT' ? 'Imported from the document' : '—'}` : 'None yet'],
            ['Imported', formatDateTime(rules.importedAt)], ['Reviewed', formatDateTime(rules.reviewedAt)], ['Published', formatDateTime(rules.publishedAt)],
          ]} />
          {rules.importStatus === 'SOURCE_FAILED' && <p className="mt-3 text-[13px] text-[#68728a]">Retry the processing in the AI Knowledge Base{rules.source?.documentTitle ? ` (document “${rules.source.documentTitle}”)` : ''}: {canReadDocuments ? <TextLink to="/admin/ai-knowledge-base">Open AI Knowledge Base</TextLink> : 'ask an administrator with AI Knowledge Base access.'}</p>}
          {curriculum?.error !== undefined && curriculum?.error !== null && <p className="mt-3 text-xs text-[#68728a]">The curriculum details could not be loaded ({planningError(curriculum.error)}). The planning rules below are still shown.</p>}
        </Panel>

        {c && <PlanningDocuments curriculum={c} source={rules.source} canReadDocuments={canReadDocuments} canManageDocuments={canManageDocuments} canSetSource={canManage} refreshKey={documentsKey}
          onDrawerChange={onDrawerChange} onChooseSource={setSourceChoice} onMessage={setMessage} />}

        <ErrorText>{actionError}</ErrorText>
        {stale && <div role="alert" className="rounded-xl border border-[#fde68a] bg-[#fffbeb] px-4 py-3 text-[13px] leading-5 text-[#92400e]">
          <p className="font-semibold">The rules changed on the server (now revision {stale.revision}{stale.source?.fileRevisionNumber != null ? `, file revision ${stale.source.fileRevisionNumber}` : ''}). Your edits are kept below.</p>
          <p className="mt-1">Keep your edits and save them over the latest revision, or discard them and load the latest rules.</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <button type="button" className="rounded-lg bg-[#92400e] px-3 py-1.5 text-xs font-semibold text-white focus-visible:outline-2" onClick={() => { if (edit) setEdit({ base: stale, draft: edit.draft, saved: draftFromRules(stale) }); setStale(null) }}>Keep my edits</button>
            <button type="button" className="rounded-lg border border-[#92400e] px-3 py-1.5 text-xs font-semibold focus-visible:outline-2" onClick={() => adopt(stale)}>Load latest rules</button>
          </div>
        </div>}

        {editable ? <>
          <IssuesPanel issues={issues} />
          <Panel id="planning-draft" title={canManage ? 'Edit planning rules' : 'Planning rules'}
            description={canManage ? (dirty ? 'You have unsaved changes. Save the draft before publishing.' : rules.importStatus === 'PUBLISHED' ? 'Changing the published rules creates a new draft that needs publishing again.' : 'Correct the imported rules or enter them by hand, then save the draft.') : 'Read only. Managing the rules needs the Curriculum Manage permission.'}
            actions={canManage ? <>
              {dirty && <button type="button" className={secondaryButton} disabled={!!busy} onClick={() => setEdit({ ...edit, draft: edit.saved })}>Discard changes</button>}
              <button type="button" className={secondaryButton} disabled={!!busy || !dirty || !!stale} onClick={() => { void save() }}>{busy === 'save' ? 'Saving…' : 'Save draft'}</button>
              <button type="button" className={primaryButton} disabled={!!busy || !canPublish} title={canPublish ? undefined : dirty ? 'Save the draft first.' : counts.errors ? 'Errors block publication.' : edit.base.ruleSetStatus === 'PUBLISHED' ? 'This revision is already published.' : undefined} onClick={() => setConfirmPublish(true)}>Publish</button>
            </> : undefined}>
            <PlanningDraftEditor draft={edit.draft} onChange={draft => setEdit({ ...edit, draft })} readOnly={!canManage || !!busy} courses={courses} />
          </Panel>
        </> : !pollingStatuses.includes(rules.importStatus) && <Panel id="planning-next" title="Next step" description={status.help}>
          <p className="text-[13px] text-[#68728a]">{canManage ? 'Choose a document under “Curriculum documents” with Use as planning source. Upload the curriculum file first if it is not listed.' : 'An administrator with the Curriculum Manage permission chooses the planning document.'}</p>
        </Panel>}
      </>}
    </div>
    {confirmPublish && edit && <ConfirmModal title="Publish planning rules?" confirmLabel="Publish" busyLabel="Publishing…" busy={busy === 'publish'} onClose={() => setConfirmPublish(false)} onConfirm={() => { void publish() }}>
      <p>Publish revision <strong className="text-[#17213c]">{edit.base.revision}</strong> of {c ? <strong className="text-[#17213c]">{curriculumTitle(c)}</strong> : 'this curriculum'}? The AI enrollment planner will check students of this curriculum against these rules.</p>
      {counts.warnings > 0 && <p className="mt-2">{counts.warnings} {counts.warnings === 1 ? 'warning stays' : 'warnings stay'} visible after publishing.</p>}
    </ConfirmModal>}
    {sourceChoice && <ConfirmModal title="Use this document as the planning source?" confirmLabel="Use document" busyLabel="Saving…" busy={busy === 'source'} onClose={() => setSourceChoice(null)} onConfirm={() => { void chooseSource(sourceChoice) }}>
      <p>Read the planning rules from <strong className="text-[#17213c]">{sourceChoice.title}</strong>{sourceChoice.file ? ` (${sourceChoice.file.originalFilename}, file revision ${sourceChoice.file.revisionNumber})` : ''}? Its current file is imported once it is processed.</p>
      {dirty && <p className="mt-2 font-semibold text-[#b45309]">Your unsaved rule changes will be discarded.</p>}
    </ConfirmModal>}
    <SuccessToast message={message} onDismiss={dismiss} />
  </main>
}

function IssuesPanel({ issues }: { issues: PlanningIssue[] }) {
  const counts = issueCounts(issues)
  const ordered = [...issues].sort((a, b) => ['ERROR', 'WARNING', 'INFO'].indexOf(a.severity) - ['ERROR', 'WARNING', 'INFO'].indexOf(b.severity))
  return <Panel id="planning-issues" title={`Validation (${counts.errors} ${counts.errors === 1 ? 'error' : 'errors'}, ${counts.warnings} ${counts.warnings === 1 ? 'warning' : 'warnings'}, ${counts.info} info)`}
    description={counts.errors ? 'Errors block publication. Warnings and information stay visible but do not block it.' : 'Nothing blocks publication of the saved draft.'}>
    {!issues.length ? <p className="text-[13px] text-[#68728a]">No findings for the saved draft.</p> : <ul className="max-h-80 space-y-1.5 overflow-y-auto pr-1">{ordered.map((issue, index) => {
      const style = severityStyle[issue.severity]
      const Icon = style.icon
      const where = [fieldLabel(issue.field), issueLocation(issue)].filter(Boolean).join(' · ')
      return <li key={`${issue.code}-${index}`} style={{ backgroundColor: style.bg }} className="flex gap-2.5 rounded-lg px-3 py-2 text-[13px]">
        <Icon size={15} aria-hidden="true" style={{ color: style.color }} className="mt-0.5 shrink-0" />
        <div className="min-w-0"><p><span className="sr-only">{style.label}: </span>{issue.message || issue.code}</p>{(where || issue.code) && <p className="text-[11px] text-[#68728a]">{where}{where && issue.code ? ' · ' : ''}<span className="font-mono">{issue.code}</span></p>}</div>
      </li>
    })}</ul>}
  </Panel>
}
