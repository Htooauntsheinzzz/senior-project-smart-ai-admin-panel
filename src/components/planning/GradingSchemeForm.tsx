import { useId, useRef, useState, type FormEvent } from 'react'
import Drawer from '../ui/Drawer'
import Modal from '../ui/Modal'
import type { GpaMethod, GradeRowDraft, GradingScheme, RepeatPolicy, SchemeDraft } from '../../types/enrollmentPlanning'
import { GPA_METHODS, REPEAT_POLICIES } from '../../types/enrollmentPlanning'
import { createGradingScheme, updateGradingScheme } from '../../services/academicResultService'
import { emptySchemeDraft, gpaMethodHints, gpaMethodLabels, localActivationIssues, planningError, repeatPolicyLabels, schemeDraftOf, validateScheme, type SchemeField } from '../../utils/enrollmentPlanning'
import { Field, SelectInput, TextArea, TextInput } from '../campus/CampusUi'
import { ErrorText, darkModalButton, drawerButton, modalButton } from './PlanningUi'

// Create / edit drawer of Grading Schemes (spec 48, section 2). The seven approved grades are always listed in order
// A, B+, B, C+, C, D, F; the administrator enters the official points (0.00–4.00, two decimals, zero allowed).
// A scheme that finalized results use is not editable (the page does not open this drawer for it).

export default function GradingSchemeForm({ scheme, onClose, onSaved }: { scheme?: GradingScheme; onClose: () => void; onSaved: (saved: GradingScheme, operation: 'created' | 'updated') => void }) {
  const formId = useId()
  const [start] = useState<SchemeDraft>(() => scheme ? schemeDraftOf(scheme) : emptySchemeDraft())
  const [value, setValue] = useState(start)
  const [errors, setErrors] = useState<Partial<Record<SchemeField, string>>>({})
  const [failure, setFailure] = useState('')
  const [pending, setPending] = useState(false)
  const [discard, setDiscard] = useState(false)
  const lock = useRef(false)
  const id = (field: string) => `${formId}-${field}`

  function set<K extends keyof SchemeDraft>(field: K, next: SchemeDraft[K]) {
    setValue(previous => ({ ...previous, [field]: next }))
    setErrors(previous => { if (!previous[field as SchemeField]) return previous; const copy = { ...previous }; delete copy[field as SchemeField]; return copy })
    setFailure('')
  }
  function setRow(index: number, patch: Partial<GradeRowDraft>) {
    const row = value.rows[index]
    setValue(previous => ({ ...previous, rows: previous.rows.map((item, i) => i === index ? { ...item, ...patch } : item) }))
    setErrors(previous => { const key = `row-${row.gradeCode}` as SchemeField; if (!previous[key]) return previous; const copy = { ...previous }; delete copy[key]; return copy })
    setFailure('')
  }
  function requestClose() {
    if (lock.current) return
    if (JSON.stringify(value) === JSON.stringify(start)) onClose(); else setDiscard(true)
  }
  const focusInvalid = () => requestAnimationFrame(() => document.getElementById(formId)?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus())

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (lock.current) return
    const found = validateScheme(value, !scheme)
    setErrors(found); setFailure('')
    if (Object.keys(found).length) { focusInvalid(); return }
    lock.current = true; setPending(true)
    try {
      const saved = scheme ? await updateGradingScheme(scheme.id, value) : await createGradingScheme(value)
      onSaved(saved, scheme ? 'updated' : 'created')
    } catch (error) {
      if ((error as { response?: { data?: { code?: string } } })?.response?.data?.code === 'GRADING_SCHEME_CODE_EXISTS') { setErrors({ code: planningError(error) }); focusInvalid() }
      else setFailure(planningError(error))
      lock.current = false; setPending(false)
    }
  }

  const readiness = localActivationIssues(value.rows)
  return <>
    <Drawer width={480} title={scheme ? 'Edit Grading Scheme' : 'Add Grading Scheme'} busy={pending} onClose={requestClose}
      description={scheme ? 'Change the name, retake policy, GPA method or grade points. Saving keeps the scheme active if it is active.' : 'Enter the official grade points of A, B+, B, C+, C, D and F. Activate the scheme when it is complete.'}
      footer={<>
        <button type="submit" form={formId} disabled={pending} className={`${drawerButton} bg-linear-[165deg,#273238,#1a2329] text-white`}><img src="/assets/figma/faculty-check.svg" width="14" height="14" alt="" />{pending ? 'Saving…' : scheme ? 'Save Changes' : 'Add Scheme'}</button>
        <button type="button" disabled={pending} onClick={requestClose} className={`${drawerButton} border-[1.25px] border-[#e5e8f0]`}>Cancel</button>
      </>}>
      <ErrorText>{failure}</ErrorText>
      <form id={formId} onSubmit={submit} noValidate className="mt-1">
        <fieldset disabled={pending} className="grid min-w-0 grid-cols-1 gap-4 min-[400px]:grid-cols-2">
          {scheme ? <Field id={id('code')} label="Scheme Code"><p id={id('code')} className="py-2 font-mono text-[13px] font-bold">{scheme.code}</p></Field>
            : <Field id={id('code')} label="Scheme Code" required error={errors.code} hint="e.g. RSU-2026">
              <TextInput id={id('code')} value={value.code} onChange={next => set('code', next)} placeholder="RSU-2026" error={errors.code} required />
            </Field>}
          <Field id={id('name')} label="Scheme Name" required error={errors.name}>
            <TextInput id={id('name')} value={value.name} onChange={next => set('name', next)} placeholder="e.g. Undergraduate grading 2026" error={errors.name} required />
          </Field>
          <Field id={id('repeatPolicy')} label="Retake Policy" full={false} hint="How repeated attempts of a course count.">
            <SelectInput id={id('repeatPolicy')} value={value.repeatPolicy} onChange={next => set('repeatPolicy', next as RepeatPolicy | '')} placeholder="Not set yet" options={REPEAT_POLICIES.map(policy => ({ value: policy, label: repeatPolicyLabels[policy] }))} />
          </Field>
          <Field id={id('gpaMethod')} label="GPA Method" required full={false} error={errors.gpaMethod} hint={value.gpaMethod ? gpaMethodHints[value.gpaMethod] : 'How grade points become the GPA.'}>
            <SelectInput id={id('gpaMethod')} value={value.gpaMethod} onChange={next => set('gpaMethod', next as GpaMethod | '')} placeholder="Choose a method" error={errors.gpaMethod} options={GPA_METHODS.map(method => ({ value: method, label: gpaMethodLabels[method] }))} />
          </Field>
          <Field id={id('description')} label="Description" error={errors.description} hint="Optional, up to 2,000 characters.">
            <TextArea id={id('description')} value={value.description} onChange={next => set('description', next)} error={errors.description} />
          </Field>
          <fieldset className="min-w-0 min-[400px]:col-span-2">
            <legend className="mb-1.5 text-xs leading-[18px] font-semibold text-[#17213c]">Grade Definitions</legend>
            <div className="overflow-x-auto rounded-xl border-[1.25px] border-[#e5e8f0]">
              <table className="w-full min-w-[400px] text-left text-[12.5px]">
                <caption className="sr-only">Grade points and rules of each approved grade</caption>
                <thead className="bg-[#f7f8fc] text-[11px] font-bold tracking-[0.04em] text-[#68728a] uppercase"><tr><th scope="col" className="px-2.5 py-2">Grade</th><th scope="col" className="px-2.5 py-2">Points</th><th scope="col" className="px-2 py-2 text-center">GPA</th><th scope="col" className="px-2 py-2 text-center">Credit</th><th scope="col" className="px-2 py-2 text-center">Passing</th></tr></thead>
                <tbody>{value.rows.map((row, index) => {
                  const error = errors[`row-${row.gradeCode}` as SchemeField]
                  return <tr key={row.gradeCode} className="border-t-[1.25px] border-[#e5e8f0] align-top">
                    <th scope="row" className="px-2.5 py-2 font-display text-sm font-bold">{row.gradeCode}</th>
                    <td className="px-2.5 py-1.5">
                      <input id={id(`point-${index}`)} inputMode="decimal" value={row.gradePoint} placeholder="0.00" aria-label={`Grade points of ${row.gradeCode}`} aria-invalid={!!error} aria-describedby={error ? id(`point-${index}-error`) : undefined}
                        onChange={event => setRow(index, { gradePoint: event.target.value })} className="w-20 rounded-lg border-[1.25px] border-[#e5e8f0] px-2 py-1 text-[13px] aria-[invalid=true]:border-[#d80255] focus-visible:outline-2" />
                      {error && <p id={id(`point-${index}-error`)} className="mt-1 max-w-[180px] text-[11px] text-[#d80255]">{error}</p>}
                    </td>
                    {(['countsInGpa', 'earnsCredit', 'passing'] as const).map(flag => <td key={flag} className="px-2 py-2 text-center"><input type="checkbox" checked={row[flag]} aria-label={`${row.gradeCode} ${flag === 'countsInGpa' ? 'counts in GPA' : flag === 'earnsCredit' ? 'earns credit' : 'is a passing grade'}`} onChange={event => setRow(index, { [flag]: event.target.checked })} className="size-4 accent-[#273238]" /></td>)}
                  </tr>
                })}</tbody>
              </table>
            </div>
            <p className="mt-1.5 text-[11px] leading-[16.5px] text-[#68728a]">Points: 0.00 to 4.00 with up to two decimals; 0 is a valid value. A grade that counts in GPA needs points. Only a passing grade can earn credit.</p>
          </fieldset>
        </fieldset>
      </form>
      <div className="mt-4 rounded-xl border-[1.25px] border-[#e5e8f0] bg-[#f7f8fc] px-3.5 py-2.5 text-xs leading-5 text-[#68728a]">
        <p className="font-semibold text-[#17213c]">{readiness.length ? 'Not ready to activate yet' : 'Ready to activate after saving'}</p>
        {readiness.length ? <ul className="mt-1 list-disc pl-4">{readiness.map(issue => <li key={issue}>{issue}</li>)}</ul> : <p>All seven grades have points in strictly descending order.</p>}
      </div>
    </Drawer>
    {discard && <Modal title="Discard changes?" onClose={() => setDiscard(false)}><p className="text-sm leading-6 text-[#68728a]">Your unsaved changes to this grading scheme will be lost.</p><div className="mt-6 flex justify-end gap-3"><button type="button" className={modalButton} onClick={() => setDiscard(false)}>Keep editing</button><button type="button" className={darkModalButton} onClick={onClose}>Discard</button></div></Modal>}
  </>
}
