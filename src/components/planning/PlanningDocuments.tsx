import { useEffect, useRef, useState } from 'react'
import { Link2, Upload } from 'lucide-react'
import Modal from '../ui/Modal'
import Pagination from '../ui/Pagination'
import KnowledgeDocumentForm from '../ai/KnowledgeDocumentForm'
import type { KnowledgeCategory, KnowledgeDocument } from '../../types/knowledge'
import type { CurriculumVersion, PlanningSource } from '../../types/enrollmentPlanning'
import { getCurriculumDocuments, getKnowledgeCategories, getKnowledgeDocuments, linkDocumentToCurriculum } from '../../services/knowledgeService'
import { TABLE_PAGE_SIZE, pageSummary } from '../../utils/pagination'
import { curriculumTitle, isForbidden, planningError } from '../../utils/enrollmentPlanning'
import { knowledgeError } from '../../utils/knowledgeBase'
import { Badge, SearchInput } from '../campus/CampusUi'
import { ConfirmModal, ErrorText, Panel, PermissionNotice, darkSmallButton, modalButton, smallButton } from './PlanningUi'

// "Curriculum documents" of the planning rules page (spec 48, section 5). Lists the knowledge documents linked to the
// curriculum version and lets an administrator (1) upload a new file already linked to it, (2) link a previously
// uploaded university-wide document (PUT with its full current metadata, the curriculum version, and no program or
// department), and (3) choose one as the planning source. Document operations use the AI Knowledge Base permissions.

const scopeLabels: Record<string, string> = { UNIVERSITY: 'University-wide', DEPARTMENT: 'Department', PROGRAM: 'Program', CURRICULUM: 'Curriculum' }
const statusTone = (status: string) => status === 'READY' ? { bg: '#d1fae5', text: '#059669' } : status === 'FAILED' ? { bg: '#fee2e2', text: '#dc2626' } : { bg: '#ede9fe', text: '#7c3aed' }
const title = (value: string) => value.charAt(0) + value.slice(1).toLowerCase()

export default function PlanningDocuments({ curriculum, source, canReadDocuments, canManageDocuments, canSetSource, onDrawerChange, onChooseSource, onMessage, refreshKey }: {
  curriculum: CurriculumVersion; source: PlanningSource | null; canReadDocuments: boolean; canManageDocuments: boolean; canSetSource: boolean
  onDrawerChange: (open: boolean) => void; onChooseSource: (document: KnowledgeDocument) => void; onMessage: (text: string) => void; refreshKey: number
}) {
  const [page, setPage] = useState(1)
  const [version, setVersion] = useState(0)
  const [result, setResult] = useState<{ key: string; rows?: KnowledgeDocument[]; total?: number; pages?: number; error?: unknown } | null>(null)
  const [uploading, setUploading] = useState(false)
  const [linking, setLinking] = useState(false)
  const [categories, setCategories] = useState<KnowledgeCategory[] | null>(null)
  const [categoryError, setCategoryError] = useState('')
  const [categoryAttempt, setCategoryAttempt] = useState(0)
  const key = JSON.stringify([page, version, refreshKey])
  const label = curriculumTitle(curriculum)

  useEffect(() => {
    if (!canReadDocuments) return
    const controller = new AbortController()
    getCurriculumDocuments(curriculum.id, page - 1, TABLE_PAGE_SIZE, controller.signal)
      .then(data => { if (!controller.signal.aborted) setResult({ key, rows: data.rows, total: data.totalElements, pages: data.totalPages }) })
      .catch(error => { if (!controller.signal.aborted) setResult({ key, error }) })
    return () => controller.abort()
    // key carries page, version and refreshKey.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, canReadDocuments, curriculum.id])

  useEffect(() => {
    if (!uploading) return
    const controller = new AbortController()
    getKnowledgeCategories(controller.signal).then(rows => { if (!controller.signal.aborted) { setCategories(rows); setCategoryError('') } }).catch(error => { if (!controller.signal.aborted) setCategoryError(knowledgeError(error)) })
    return () => controller.abort()
  }, [uploading, categoryAttempt])

  const current = result?.key === key ? result : null
  const rows = current?.rows ?? []
  const refresh = () => setVersion(previous => previous + 1)
  function openUpload(open: boolean) { setUploading(open); onDrawerChange(open) }

  return <Panel id="planning-documents" title="Curriculum documents" description="Knowledge documents linked to this curriculum version. One of them is the planning source the rules are imported from."
    actions={canManageDocuments ? <>
      <button type="button" className={smallButton} onClick={() => setLinking(true)}><Link2 size={13} aria-hidden="true" className="mr-1 inline" />Link existing document</button>
      <button type="button" className={darkSmallButton} disabled={uploading} onClick={() => openUpload(true)}><Upload size={13} aria-hidden="true" className="mr-1 inline" />Upload document</button>
    </> : undefined}>
    {!canReadDocuments ? <PermissionNotice text="Your role cannot open the AI Knowledge Base, so the linked documents are not listed. The planning rules below stay available." />
      : !current ? <p role="status" className="py-3 text-sm text-[#68728a]">Loading documents…</p>
        : current.error !== undefined ? (isForbidden(current.error) ? <PermissionNotice text="Your role cannot list knowledge documents. The planning rules below stay available." />
          : <div role="alert" className="py-3 text-sm text-[#68728a]">{knowledgeError(current.error)} <button type="button" className="underline" onClick={refresh}>Retry</button></div>)
          : !rows.length ? <p role="status" className="py-3 text-sm text-[#68728a]">No documents are linked to this curriculum version yet.{canManageDocuments ? ' Upload the curriculum file, or link one that was uploaded before.' : ''}</p>
            : <>
              <ul className="divide-y-[1.25px] divide-[#e5e8f0]">{rows.map(document => {
                const isSource = source?.documentId === document.id
                const tone = statusTone(document.processingStatus)
                return <li key={document.id} className="flex flex-wrap items-center gap-3 py-2.5">
                  <div className="min-w-0 flex-1"><p className="text-[13px] font-semibold">{document.title} {isSource && <Badge bg="#273238" text="#ffffff">Planning source</Badge>} {!document.isActive && <Badge bg="#f3f4f6" text="#6b7280">Archived</Badge>}</p>
                    <p className="text-[11.5px] text-[#68728a]">{document.file ? `${document.file.originalFilename} · revision ${document.file.revisionNumber}` : 'No file'}</p></div>
                  <Badge bg={tone.bg} text={tone.text} dot>{title(document.processingStatus)}</Badge>
                  {canSetSource && !isSource && <button type="button" className={smallButton} disabled={!document.isActive || !document.file} onClick={() => onChooseSource(document)}>Use as planning source</button>}
                </li>
              })}</ul>
              {(current.total ?? 0) > TABLE_PAGE_SIZE && <Pagination label="Curriculum document pagination" page={page} pageCount={Math.max(1, current.pages ?? 1)} onPage={setPage} summary={pageSummary((page - 1) * TABLE_PAGE_SIZE, rows.length, current.total ?? 0, 'documents')} />}
            </>}
    {uploading && <KnowledgeDocumentForm curriculum={{ id: curriculum.id, label }} categories={categories} categoryError={categoryError} onRetryCategories={() => setCategoryAttempt(previous => previous + 1)}
      onClose={() => openUpload(false)} onSaved={documentTitle => { openUpload(false); setPage(1); refresh(); onMessage(`${documentTitle} was uploaded and linked to ${curriculum.versionCode}. Choose it as the planning source once it is listed.`) }} />}
    {linking && <LinkExistingDocument curriculum={curriculum} onClose={() => setLinking(false)} onLinked={document => { setLinking(false); setPage(1); refresh(); onMessage(`${document.title} is now linked to ${curriculum.versionCode}.`) }} />}
  </Panel>
}

/** Search the AI Knowledge Base, pick a university-wide (unscoped) document, confirm the scope change, PUT it. */
function LinkExistingDocument({ curriculum, onClose, onLinked }: { curriculum: CurriculumVersion; onClose: () => void; onLinked: (document: KnowledgeDocument) => void }) {
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(1)
  const [result, setResult] = useState<{ key: string; rows?: KnowledgeDocument[]; total?: number; pages?: number; error?: string } | null>(null)
  const [chosen, setChosen] = useState<KnowledgeDocument | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const lock = useRef(false)
  const key = JSON.stringify([query.trim(), page])

  useEffect(() => {
    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      getKnowledgeDocuments({ query, categoryId: '', academicYear: '', status: '' }, page, 8, controller.signal)
        .then(data => { if (!controller.signal.aborted) setResult({ key, rows: data.rows, total: data.totalElements, pages: data.totalPages }) })
        .catch(failure => { if (!controller.signal.aborted) setResult({ key, error: knowledgeError(failure) }) })
    }, 300)
    return () => { controller.abort(); window.clearTimeout(timer) }
    // key carries query and page.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])

  async function link() {
    if (lock.current || !chosen) return
    lock.current = true; setBusy(true); setError('')
    try { onLinked(await linkDocumentToCurriculum(chosen.id, curriculum.id)) } catch (failure) { setError(failure instanceof Error && !(failure as { response?: unknown }).response ? failure.message : knowledgeError(failure, planningError(failure))); lock.current = false; setBusy(false) }
  }

  if (chosen) return <ConfirmModal title="Link document to this curriculum?" confirmLabel="Link document" busyLabel="Linking…" busy={busy} error={error} onClose={() => { setChosen(null); setError('') }} onConfirm={() => { void link() }}>
    <p>Change the scope of <strong className="text-[#17213c]">{chosen.title}</strong> from <strong className="text-[#17213c]">{scopeLabels[chosen.scope.type]}</strong> to the curriculum version <strong className="text-[#17213c]">{curriculumTitle(curriculum)}</strong>?</p>
    <p className="mt-2">Its title, category, academic year and description stay as they are. The AI Assistant will use it for students of this curriculum only.</p>
  </ConfirmModal>

  const current = result?.key === key ? result : null
  return <Modal title="Link an uploaded document" width={620} onClose={onClose}>
    <p className="mb-3 text-sm leading-6 text-[#68728a]">Choose a university-wide document from the AI Knowledge Base. Documents already scoped to a program, department or curriculum cannot be moved here.</p>
    <SearchInput label="Search knowledge documents" placeholder="Search document title…" value={query} className="w-full" onChange={value => { setQuery(value); setPage(1) }} />
    <div className="mt-3 min-h-[120px]">
      {!current ? <p role="status" className="text-sm text-[#68728a]">Loading documents…</p>
        : current.error ? <p role="alert" className="text-sm text-[#d80255]">{current.error}</p>
          : !current.rows?.length ? <p role="status" className="text-sm text-[#68728a]">No documents match your search.</p>
            : <ul className="divide-y-[1.25px] divide-[#e5e8f0] rounded-xl border-[1.25px] border-[#e5e8f0]">{current.rows.map(document => {
              const unscoped = document.scope.type === 'UNIVERSITY'
              const here = document.scope.type === 'CURRICULUM' && document.scope.curriculumVersionId === curriculum.id
              return <li key={document.id} className="flex flex-wrap items-center gap-3 px-3 py-2.5">
                <div className="min-w-0 flex-1"><p className="text-[13px] font-semibold">{document.title}</p><p className="text-[11.5px] text-[#68728a]">{scopeLabels[document.scope.type]}{document.scope.curriculumVersionCode ? ` · ${document.scope.curriculumVersionCode}` : document.scope.programName ? ` · ${document.scope.programName}` : ''} · {document.file?.originalFilename ?? 'No file'}</p></div>
                {here ? <span className="text-xs text-[#059669]">Already linked</span> : <button type="button" className={smallButton} disabled={!unscoped} title={unscoped ? undefined : 'Only university-wide documents can be linked here.'} onClick={() => setChosen(document)}>Choose</button>}
              </li>
            })}</ul>}
    </div>
    {current?.rows && (current.pages ?? 0) > 1 && <Pagination label="Knowledge document pagination" page={page} pageCount={current.pages ?? 1} onPage={setPage} summary={pageSummary((page - 1) * 8, current.rows.length, current.total ?? 0, 'documents')} />}
    <ErrorText>{error}</ErrorText>
    <div className="mt-5 flex justify-end gap-3"><button type="button" className={modalButton} onClick={onClose}>Close</button></div>
  </Modal>
}

