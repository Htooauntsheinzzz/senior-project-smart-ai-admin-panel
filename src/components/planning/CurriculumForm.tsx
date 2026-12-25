import { useId, useRef, useState, type FormEvent } from 'react'
import Drawer from '../ui/Drawer'
import Modal from '../ui/Modal'
import type { ApiProgram } from '../../services/programService'
import type { CurriculumDraft, CurriculumVersion } from '../../types/enrollmentPlanning'
import { createCurriculum, updateCurriculum } from '../../services/curriculumService'
import { curriculumDraftOf, emptyCurriculumDraft, errorCode, planningError, validateCurriculum, type CurriculumField } from '../../utils/enrollmentPlanning'
import { Field, SelectInput, TextArea, TextInput } from '../campus/CampusUi'
import { ErrorText, darkModalButton, drawerButton, modalButton } from './PlanningUi'

// Create / edit drawer of Curriculum Versions (spec 48, section 4). Create sends programId; edit sends the same
// fields without it (the program is fixed at creation). Dates are YYYY-MM-DD.

export default function CurriculumForm({ curriculum, programs, programError, defaultProgramId, onClose, onSaved }: {
  curriculum?: CurriculumVersion; programs: ApiProgram[]; programError: string; defaultProgramId: string
  onClose: () => void; onSaved: (saved: CurriculumVersion, operation: 'created' | 'updated') => void
}) {
  const formId = useId()
  const [start] = useState<CurriculumDraft>(() => curriculum ? curriculumDraftOf(curriculum) : emptyCurriculumDraft(defaultProgramId))
  const [value, setValue] = useState(start)
  const [errors, setErrors] = useState<Partial<Record<CurriculumField, string>>>({})
  const [failure, setFailure] = useState('')
  const [pending, setPending] = useState(false)
  const [discard, setDiscard] = useState(false)
  const lock = useRef(false)
  const id = (field: CurriculumField) => `${formId}-${field}`

  function set(field: CurriculumField, next: string) {
    setValue(previous => ({ ...previous, [field]: next }))
    setErrors(previous => { if (!previous[field]) return previous; const copy = { ...previous }; delete copy[field]; return copy })
    setFailure('')
  }
  function requestClose() {
    if (lock.current) return
    if ((Object.keys(start) as CurriculumField[]).every(key => start[key] === value[key])) onClose(); else setDiscard(true)
  }
  const focusInvalid = () => requestAnimationFrame(() => document.getElementById(formId)?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus())

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (lock.current) return
    const found = validateCurriculum(value, !curriculum)
    setErrors(found); setFailure('')
    if (Object.keys(found).length) { focusInvalid(); return }
    lock.current = true; setPending(true)
    try {
      const saved = curriculum ? await updateCurriculum(curriculum.id, value) : await createCurriculum(value)
      onSaved(saved, curriculum ? 'updated' : 'created')
    } catch (error) {
      const code = errorCode(error)
      if (code === 'CURRICULUM_VERSION_DUPLICATE') { setErrors({ versionCode: planningError(error) }); focusInvalid() }
      else if (code === 'CURRICULUM_INVALID_PROGRAM') { setErrors({ programId: planningError(error) }); focusInvalid() }
      else setFailure(planningError(error))
      lock.current = false; setPending(false)
    }
  }

  const programOptions = programs.filter(program => program.status === 'active' || program.id === value.programId).map(program => ({ value: program.id, label: `${program.code} — ${program.name}` }))
  return <>
    <Drawer width={480} title={curriculum ? 'Edit Curriculum Version' : 'Add Curriculum Version'} busy={pending} onClose={requestClose}
      description={curriculum ? `Program: ${curriculum.programCode} — ${curriculum.programName}. The program cannot change.` : 'A program’s first version starts Active. Later versions start Archived until you activate them.'}
      footer={<>
        <button type="submit" form={formId} disabled={pending} className={`${drawerButton} bg-linear-[165deg,#273238,#1a2329] text-white`}><img src="/assets/figma/faculty-check.svg" width="14" height="14" alt="" />{pending ? 'Saving…' : curriculum ? 'Save Changes' : 'Add Version'}</button>
        <button type="button" disabled={pending} onClick={requestClose} className={`${drawerButton} border-[1.25px] border-[#e5e8f0]`}>Cancel</button>
      </>}>
      <ErrorText>{failure}</ErrorText>
      <form id={formId} onSubmit={submit} noValidate className="mt-1">
        <fieldset disabled={pending} className="grid min-w-0 grid-cols-1 gap-4 min-[400px]:grid-cols-2">
          {!curriculum && <Field id={id('programId')} label="Program" required error={errors.programId}>
            <SelectInput id={id('programId')} value={value.programId} onChange={next => set('programId', next)} required error={errors.programId}
              placeholder={programs.length ? 'Select a program…' : programError ? 'Programs unavailable' : 'Loading programs…'} options={programOptions} />
            {programError && !programs.length && <p className="mt-1 text-xs text-[#d80255]">{programError}</p>}
          </Field>}
          <Field id={id('versionCode')} label="Version Code" required full={false} error={errors.versionCode} hint="e.g. CS-2026">
            <TextInput id={id('versionCode')} value={value.versionCode} onChange={next => set('versionCode', next)} placeholder="CS-2026" error={errors.versionCode} required />
          </Field>
          <Field id={id('academicYearLabel')} label="Academic Year" required full={false} error={errors.academicYearLabel} hint="e.g. 2026–2027">
            <TextInput id={id('academicYearLabel')} value={value.academicYearLabel} onChange={next => set('academicYearLabel', next)} placeholder="2026–2027" error={errors.academicYearLabel} required />
          </Field>
          <Field id={id('versionName')} label="Version Name" required error={errors.versionName}>
            <TextInput id={id('versionName')} value={value.versionName} onChange={next => set('versionName', next)} placeholder="e.g. B.Sc. Computer Science curriculum 2026" error={errors.versionName} required />
          </Field>
          <Field id={id('effectiveFrom')} label="Effective From" full={false} error={errors.effectiveFrom}>
            <TextInput id={id('effectiveFrom')} type="date" value={value.effectiveFrom} onChange={next => set('effectiveFrom', next)} error={errors.effectiveFrom} />
          </Field>
          <Field id={id('effectiveTo')} label="Effective To" full={false} error={errors.effectiveTo}>
            <TextInput id={id('effectiveTo')} type="date" value={value.effectiveTo} onChange={next => set('effectiveTo', next)} error={errors.effectiveTo} />
          </Field>
          <Field id={id('description')} label="Description" error={errors.description} hint="Optional, up to 5,000 characters.">
            <TextArea id={id('description')} value={value.description} onChange={next => set('description', next)} error={errors.description} />
          </Field>
        </fieldset>
      </form>
    </Drawer>
    {discard && <Modal title="Discard changes?" onClose={() => setDiscard(false)}><p className="text-sm leading-6 text-[#68728a]">Your unsaved changes to this curriculum version will be lost.</p><div className="mt-6 flex justify-end gap-3"><button type="button" className={modalButton} onClick={() => setDiscard(false)}>Keep editing</button><button type="button" className={darkModalButton} onClick={onClose}>Discard</button></div></Modal>}
  </>
}
