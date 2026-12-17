import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { Listbox } from '@headlessui/react'
import { CheckCircleIcon, DocumentArrowUpIcon, EnvelopeIcon, PlusIcon, SparklesIcon, TrashIcon, UserPlusIcon } from '@heroicons/react/24/outline'
import { toast } from 'react-hot-toast'
import Button from '../../components/common/Button'
import Combobox from '../../components/common/Combobox'
import Modal from '../../components/common/Modal'
import PageHeader from '../../components/common/PageHeader'
import api from '../../services/api'
import { apiError, BackToPerformance, base, control, dayText, Empty, ExpandableTextarea, Field, jdFields, JobDescriptionsTabs, latest, LoadState, panel, PerformanceAvatar, Status, usePerformance } from './SmartPerformanceUi'
import { performancePeople } from './performance-workspace'

const editableJdFields = jdFields.filter(([key]) => !['responsibleFor', 'workConditions', 'successMeasures'].includes(key))
const degreeOptions = ['None', 'High school / Secondary school', 'Diploma', 'BA', 'BSc', 'BCom', 'BBA', 'BE / BTech', 'BCA', 'MA', 'MSc', 'MCom', 'MBA', 'ME / MTech', 'MCA', 'PhD', 'Professional certification', 'Equivalent practical experience']

function QualificationsSelect({ value = '', onChange }) {
  // Keep the saved JD text format, including custom or AI-generated requirements.
  const lines = value.split('\n')
  const selected = degreeOptions.filter(option => lines.includes(option))
  const custom = lines.filter(line => !degreeOptions.includes(line)).join('\n')
  const update = (degrees, text) => onChange([...degrees, ...(text ? [text] : [])].join('\n'))
  function selectDegrees(degrees) {
    if (degrees.includes('None') && !selected.includes('None')) onChange('None')
    else update(degrees.filter(degree => degree !== 'None'), custom)
  }
  return <div className="space-y-2">
    <Listbox value={selected} onChange={selectDegrees} multiple>
      <Listbox.Label className="block text-sm font-medium text-gray-700">Qualifications</Listbox.Label>
      <div className="relative">
        <Listbox.Button className={`${control} flex items-center justify-between gap-2 text-left`}>
          <span className="truncate">{selected.length ? selected.join(', ') : 'Select degrees / qualifications'}</span><span aria-hidden="true">▾</span>
        </Listbox.Button>
        <Listbox.Options className="absolute z-[60] mt-1 max-h-56 w-full overflow-auto rounded-lg border border-gray-200 bg-white p-1 text-sm shadow-lg focus:outline-none">
          {degreeOptions.map(option => <Listbox.Option key={option} value={option} className={({ active }) => `cursor-pointer rounded-md px-3 py-2 ${active ? 'bg-indigo-50 text-indigo-900' : 'text-gray-700'}`}>
            {({ selected: checked }) => <span className="flex items-center gap-2"><span aria-hidden="true" className="w-4">{checked ? '✓' : ''}</span>{option}</span>}
          </Listbox.Option>)}
        </Listbox.Options>
      </div>
    </Listbox>
    <label className="block text-xs text-gray-500">Additional qualifications
      <textarea rows={2} maxLength={6000} className={`${control} mt-1 resize-y`} value={custom} placeholder="Other degree, specialisation or certification" onChange={event => update(event.target.value.trim() ? selected.filter(degree => degree !== 'None') : selected, event.target.value)} />
    </label>
  </div>
}

function ReportingManagerSelect({ employeeId, managerId, managerName, roleValue, selectedManagerId, onChange, disabled = false, onPendingChange }) {
  const [employees, setEmployees] = useState([])
  const [selectedId, setSelectedId] = useState(employeeId ? String(managerId || '') : '')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => {
    let live = true
    api.get('/employees', { params: { page: 0, size: 1000 } }).then(({ data }) => {
      if (live) setEmployees(data?.content || data || [])
    }).catch(failure => {
      if (live) setError(apiError(failure, 'Could not load employees for the manager list.'))
    }).finally(() => { if (live) setLoading(false) })
    return () => { live = false }
  }, [])
  const options = employees.filter(employee => String(employee.id) !== String(employeeId) && employee.active !== false && employee.isActive !== false)
  useEffect(() => {
    if (employeeId) setSelectedId(String(managerId || ''))
    else {
      setSelectedId(selectedManagerId ? String(selectedManagerId) : roleValue ? '__existing__' : '')
    }
  }, [employeeId, managerId, selectedManagerId, roleValue])
  async function select(event) {
    const id = event.target.value
    const manager = options.find(employee => String(employee.id) === id)
    if (!employeeId) {
      setSelectedId(id)
      onChange({ managerId: manager?.id ?? null, manager: manager ? (manager.fullName || [manager.firstName, manager.lastName].filter(Boolean).join(' ') || manager.name) : '' }, false)
      return
    }
    setSaving(true)
    onPendingChange?.(true)
    setError('')
    try {
      const { data } = await api.put(`${base}/employees/${employeeId}/manager`, { managerId: id ? Number(id) : null })
      setSelectedId(String(data.managerId || ''))
      onChange({ managerId: data.managerId, manager: data.manager || '' }, true)
    } catch (failure) {
      setError(apiError(failure, 'Could not update the reporting manager.'))
    } finally {
      setSaving(false)
      onPendingChange?.(false)
    }
  }
  return <div>
    <label className="block text-sm font-medium text-gray-700">Reporting manager <span className="text-red-600">*</span></label>
    <select aria-label="Reporting manager" required aria-required="true" className={`${control} mt-1`} value={selectedId} onChange={select} disabled={disabled || loading || saving}>
      <option value="">{loading ? 'Loading employees…' : 'Select a reporting manager'}</option>
      {selectedId === '__existing__' && <option value="__existing__" disabled>{roleValue} — select a manager to confirm</option>}
      {!employeeId && selectedManagerId && !options.some(employee => String(employee.id) === String(selectedManagerId)) && <option value={selectedManagerId}>{roleValue || 'Saved reporting manager'}</option>}
      {employeeId && managerId && !options.some(employee => String(employee.id) === String(managerId)) && <option value={managerId}>{managerName || 'Current reporting manager'}</option>}
      {options.map(employee => <option key={employee.id} value={employee.id}>{employee.fullName || [employee.firstName, employee.lastName].filter(Boolean).join(' ') || employee.name}</option>)}
    </select>
    <p className="mt-1 text-xs text-gray-500">{saving ? 'Saving manager assignment…' : employeeId ? (managerName ? `Currently reports to ${managerName}. Changes update the employee profile and this JD.` : 'Choose a manager to update the employee profile and this JD.') : 'Select the manager this position reports to. The selected name is included in the master JD.'}</p>
    {error && <p role="alert" className="mt-1 text-xs text-red-700">{error}</p>}
  </div>
}

export function JobDescriptionFields({ values, onChange, employeeId, managerId, managerName, onManagerAssigned }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {editableJdFields.filter(([key]) => key !== 'reportingTo').map(([key, label]) => <div key={key} className={['responsibilities', 'skills'].includes(key) ? 'sm:col-span-2' : ''}>
        {key === 'qualifications' ? <QualificationsSelect value={values?.qualifications} onChange={value => onChange({ ...values, qualifications: value })} />
          : key === 'experience' ? <label className="block text-sm font-medium text-gray-700">{label}<textarea aria-label={label} rows={2} maxLength={6000} className={`${control} mt-1 resize-y font-normal`} placeholder="e.g. 2–4 years in a similar role" value={values?.experience ?? ''} onChange={event => onChange({ ...values, experience: event.target.value })} /></label>
          : <ExpandableTextarea label={label} required={['purpose', 'responsibilities'].includes(key)} rows={key === 'responsibilities' ? 7 : 4} maxLength={6000}
            placeholder={key === 'purpose' ? 'Why this role exists and the outcomes it owns' : key === 'responsibleFor' ? 'Main areas of ownership' : key === 'responsibilities' ? 'List the key duties and expected outcomes' : key === 'qualifications' ? 'Required education, certifications, and equivalent experience. State only confirmed requirements.' : key === 'experience' ? 'Relevant experience expected for the role. Confirm years or level with the hiring manager if unspecified.' : key === 'skills' ? 'Role-specific technical, functional, communication, and leadership skills.' : key === 'workConditions' ? 'Work location, schedule, travel, physical requirements, or environment, where applicable.' : key === 'successMeasures' ? 'Describe the outcomes that define good performance. Avoid inventing numeric targets.' : 'Write clear, specific details.'}
            hint="Write specific, outcome-focused details."
            value={values?.[key] ?? ''} onChange={value => onChange({ ...values, [key]: value })} />}
      </div>)}
    </div>
  )
}

export function DraftTools({ employeeId, roleId, type = 'jd', sourceText, currentFields, onGenerate, onUpload, allowGenerate = true, onPendingChange }) {
  const [generating, setGenerating] = useState(false)
  const [open, setOpen] = useState(false)
  const [fields, setFields] = useState({ industry: '', industryDetails: '', roleLevel: '', workArrangement: '', workLocation: '', employmentType: '', teamResponsibilities: '', requiredQualifications: '' })
  const [error, setError] = useState('')
  const [uploading, setUploading] = useState(false)
  const input = useRef(null)
  const operation = useRef(false)
  const params = employeeId ? { employeeId } : { roleId }
  const hasCurrentContent = ['purpose', 'responsibleFor', 'responsibilities', 'qualifications', 'experience', 'skills', 'workConditions', 'successMeasures']
    .some(key => String(currentFields?.[key] || '').trim())
  const hasSource = Boolean(sourceText?.trim() || hasCurrentContent)
  const requiredContext = ['industry', 'roleLevel', 'workArrangement', 'workLocation', 'employmentType', 'teamResponsibilities', 'requiredQualifications']
  const canGenerateJd = hasSource
    ? (fields.industry !== 'Other' || fields.industryDetails.trim())
    : requiredContext.every(key => String(fields[key] || '').trim()) && (fields.industry !== 'Other' || fields.industryDetails.trim())

  async function generate(event) {
    event.preventDefault()
    if (operation.current) return
    setError('')
    if (type === 'jd' && !canGenerateJd) { setError('Complete the required role details first. If a detail is unknown, enter “Not specified — confirm with the hiring manager.”'); return }
    operation.current = true
    setGenerating(true)
    onPendingChange?.(true)
    try {
      const { data } = await api.post(`${base}/draft/${type}`, { ...fields, sourceText: sourceText || '', currentFields: currentFields || {} }, { params })
      onGenerate(data)
      setOpen(false)
    } catch (error) {
      setError(apiError(error, 'Could not generate a draft. Retry or enter it manually.'))
    } finally {
      operation.current = false
      setGenerating(false)
      onPendingChange?.(false)
    }
  }

  async function upload(event) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    if (operation.current) return
    if (file.size > 2 * 1024 * 1024) {
      setError('Choose a file no larger than 2 MB.')
      return
    }
    if (!/\.(txt|docx)$/i.test(file.name)) {
      setError('Choose a TXT or DOCX file no larger than 2 MB.')
      return
    }
    operation.current = true
    setUploading(true)
    onPendingChange?.(true)
    setError('')
    try {
      const form = new FormData()
      form.set('file', file)
      const { data } = await api.post(`${base}/upload`, form, { params })
      if (typeof data.text !== 'string' || !data.text.trim() || data.text.length > 16000) throw new Error('Invalid extracted JD content')
      onUpload(data.text)
    } catch (error) {
      setError(apiError(error, 'Could not import this document. You can paste its text instead.'))
    } finally {
      operation.current = false
      setUploading(false)
      onPendingChange?.(false)
    }
  }

  return (
    <>
      {error && !open && <LoadState error={error} />}
      <div className="flex flex-wrap gap-2">
        {onUpload && <>
          <input ref={input} type="file" accept=".txt,.docx" className="hidden" onChange={upload} />
          <Button type="button" variant="secondary" loading={uploading} disabled={uploading || generating} onClick={() => input.current.click()}>
            <DocumentArrowUpIcon className="mr-1.5 size-4" aria-hidden="true" /> Upload JD
          </Button>
        </>}
        {allowGenerate && <Button type="button" variant="secondary" disabled={uploading || generating} onClick={() => { setError(''); setOpen(true) }}>
          <SparklesIcon className="mr-1.5 size-4" aria-hidden="true" /> {type === 'kpi' ? 'Generate KPIs' : 'Generate JD'}
        </Button>}
      </div>
      {uploading && <p role="status" className="mt-2 text-sm text-gray-600">Scanning your document securely. This may take up to a minute. Please don’t upload it again.</p>}
      <Modal panelClassName={type === 'kpi' ? 'performance-kpi-dialog' : ''} open={open} size={type === 'jd' ? 'lg' : 'md'} onClose={() => { if (!generating) { setOpen(false); setError('') } }} title={type === 'kpi' ? 'Generate KPI suggestions' : 'Generate job description'}
        footer={<div className="flex flex-wrap justify-end gap-2"><Button type="button" variant="secondary" disabled={generating} onClick={() => { setOpen(false); setError('') }}>Cancel</Button>
          <Button type="submit" form={`performance-generate-${type}`} loading={generating} disabled={generating || (type === 'jd' && !canGenerateJd)}>{type === 'jd' ? 'Generate JD' : 'Generate KPI suggestions'}</Button></div>}>
        <form id={`performance-generate-${type}`} onSubmit={generate} className="space-y-4">
          <p className="text-sm text-gray-600">{type === 'kpi' ? 'Uses the published job description and available department measures. You’ll confirm the targets before submitting.' : hasSource ? 'AI will use the uploaded document and existing JD fields as its source, then complete the full JD. Add extra context only if needed.' : 'AI will draft every JD section. Provide the role details below; if something is unknown, mark it for manager confirmation.'}</p>
          <LoadState error={error} />
          {type === 'jd' && hasSource && <p role="status" className="rounded-lg border border-indigo-100 bg-indigo-50 p-3 text-sm text-indigo-900">Source content is available. You don’t need to re-enter details already in the JD.</p>}
          {type === 'jd' && <>
            <Field label={`Industry${hasSource ? ' (optional)' : ' *'}`}><select required={!hasSource} className={control} value={fields.industry} onChange={event => setFields({ ...fields, industry: event.target.value, industryDetails: event.target.value === 'Other' ? fields.industryDetails : '' })}>
              <option value="">Select an industry</option>{industries.map(industry => <option key={industry} value={industry}>{industry}</option>)}
            </select></Field>
            {fields.industry === 'Other' && <Field label={`Industry details${hasSource ? ' (optional)' : ' *'}`}><input required={!hasSource} className={control} maxLength={250} value={fields.industryDetails} onChange={event => setFields({ ...fields, industryDetails: event.target.value })} placeholder="Describe the industry" /></Field>}
          </>}
          {type === 'jd' && !hasSource && <>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Seniority level *"><select required className={control} value={fields.roleLevel} onChange={event => setFields({ ...fields, roleLevel: event.target.value })}>
                <option value="">Select seniority</option>{['Entry level', 'Junior', 'Mid-level', 'Senior', 'Lead', 'Manager', 'Director', 'Executive', 'Not specified — confirm with manager'].map(option => <option key={option}>{option}</option>)}
              </select></Field>
              <Field label="Employment type *"><select required className={control} value={fields.employmentType} onChange={event => setFields({ ...fields, employmentType: event.target.value })}>
                <option value="">Select employment type</option>{['Full-time', 'Part-time', 'Contract', 'Temporary', 'Internship', 'Not specified — confirm with manager'].map(option => <option key={option}>{option}</option>)}
              </select></Field>
              <Field label="Work arrangement *"><select required className={control} value={fields.workArrangement} onChange={event => setFields({ ...fields, workArrangement: event.target.value })}>
                <option value="">Select work arrangement</option>{['On-site', 'Hybrid', 'Remote', 'Field-based', 'Not specified — confirm with manager'].map(option => <option key={option}>{option}</option>)}
              </select></Field>
              <Field label="Work location *"><input required className={control} maxLength={180} value={fields.workLocation} onChange={event => setFields({ ...fields, workLocation: event.target.value })} placeholder="City / country, or Not specified — confirm with manager" /></Field>
            </div>
          </>}
          {type === 'jd' && !hasSource ? <>
            <ExpandableTextarea required label="Core responsibilities and outcomes *" rows={4} maxLength={3000}
              placeholder="Describe the main duties, products or services, customer or team responsibilities, and expected outcomes. Enter a confirmation note if unknown."
              value={fields.teamResponsibilities} onChange={value => setFields({ ...fields, teamResponsibilities: value })} />
            <ExpandableTextarea required label="Required qualifications and experience *" rows={3} maxLength={2000}
              placeholder="List confirmed education, certifications, licenses, and experience requirements, or state that they need manager confirmation."
              value={fields.requiredQualifications} onChange={value => setFields({ ...fields, requiredQualifications: value })} />
            <p className="rounded-lg bg-indigo-50 p-3 text-sm text-indigo-900">AI will draft role-relevant skills from the job position and the details above. Review the suggested skills and tools before using this JD.</p>
            <p className="text-xs text-gray-500">* Required before generation. Use “Not specified — confirm with the hiring manager” when a detail is unknown so the AI does not invent it.</p>
          </> : <ExpandableTextarea label={type === 'jd' ? 'Additional context (optional)' : 'Industry or company context'} rows={3} maxLength={1500}
            placeholder={hasSource ? 'Add only information that is missing from the uploaded JD or existing draft.' : undefined}
            value={fields.teamResponsibilities} onChange={value => setFields({ ...fields, teamResponsibilities: value })} />}
        </form>
      </Modal>
    </>
  )
}

export function JobDescriptionEditor({ fields, employeeId, managerEmployeeId, roleId, managerId, managerName, onManagerAssigned, onSave, onCancel, stickyActions = false, busy, canSave = true, publishLabel = 'Make available', draftLabel = 'Save draft', children }) {
  const [values, setValues] = useState(() => ({ ...fields, ...((employeeId || managerEmployeeId) && managerId ? { reportingManagerId: managerId, reportingTo: managerName || fields?.reportingTo || '' } : {}) }))
  const [pendingImport, setPendingImport] = useState(null)
  const [processing, setProcessing] = useState(false)
  const [assigningManager, setAssigningManager] = useState(false)
  const [manualMode, setManualMode] = useState(false)
  const documentMode = typeof values.documentText === 'string'
  const hasJdContent = Object.entries(values).some(
    ([key, value]) => key !== 'reportingTo' && key !== 'reportingManagerId' && typeof value === 'string' && value.trim(),
  )
  const showEditorFields = documentMode || hasJdContent || manualMode
  const documentReady = Boolean(values.documentText?.trim()) && values.documentText.length <= 16000
  const managerReady = Number(values.reportingManagerId) > 0
  const publishReady = managerReady && (documentMode ? documentReady : ['purpose', 'reportingTo', 'responsibilities'].every(key => values[key]?.trim()))
  const locked = busy || processing || assigningManager
  function uploadedValues(text) { return { documentText: text, reportingTo: values.reportingTo || '', ...(managerReady ? { reportingManagerId: values.reportingManagerId } : {}) } }
  function acceptUpload(text) {
    const hasContent = Object.entries(values).some(([key, value]) => key !== 'reportingTo' && typeof value === 'string' && value.trim())
    if (hasContent) setPendingImport(text)
    else setValues(uploadedValues(text))
  }
  return (
    <div className="space-y-4">
      <ReportingManagerSelect employeeId={employeeId || managerEmployeeId} managerId={managerId} managerName={managerName}
        selectedManagerId={values.reportingManagerId} roleValue={values.reportingTo} disabled={locked} onPendingChange={setAssigningManager}
        onChange={(manager, persisted) => { setValues(current => ({ ...current, reportingTo: manager.manager, reportingManagerId: manager.managerId ? Number(manager.managerId) : null })); if (persisted) onManagerAssigned?.(manager) }} />
      {!showEditorFields ? (
        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-6 text-center shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-[#6854E8]/10 text-[#6854E8]">
            <SparklesIcon className="h-5 w-5" aria-hidden="true" />
          </div>
          <p className="mt-3 text-sm font-bold text-[#0F172A]">Upload or generate the job description</p>
          <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-[#64748B]">
            Upload an existing DOCX/TXT file or generate a tailored draft with AI. Editable JD sections appear here once ready.
          </p>
          <div className="mt-5 flex justify-center">
            <DraftTools
              employeeId={employeeId}
              roleId={roleId}
              currentFields={values}
              onGenerate={generated => setValues(current => ({ ...generated, reportingTo: current.reportingTo || '', reportingManagerId: current.reportingManagerId }))}
              allowGenerate={!documentMode}
              onPendingChange={setProcessing}
              onUpload={acceptUpload}
            />
          </div>
          <div className="mt-5 border-t border-[#F1F5F9] pt-4">
            <button
              type="button"
              disabled={locked}
              onClick={() => setManualMode(true)}
              className="inline-flex items-center gap-1 rounded-full border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-1.5 text-xs font-semibold text-[#475569] transition-colors hover:border-[#6854E8]/40 hover:bg-[#6854E8]/5 hover:text-[#6854E8] disabled:opacity-50"
            >
              Or type manually instead →
            </button>
          </div>
        </div>
      ) : (
        <>
          <DraftTools employeeId={employeeId} roleId={roleId} currentFields={values} onGenerate={generated => setValues(current => ({ ...generated, reportingTo: current.reportingTo || '', reportingManagerId: current.reportingManagerId }))}
            allowGenerate={!documentMode} onPendingChange={setProcessing} onUpload={acceptUpload} />
          {children}
          {documentMode ? <div className="space-y-2">
            <p role="status" className="text-sm text-emerald-700">Your document is ready. Review it below, then choose Save draft or the main action button.</p>
            <ExpandableTextarea label="Uploaded JD content" rows={18} maxLength={16000} value={values.documentText}
              onChange={text => setValues({ ...values, documentText: text })} hint="The document text is included. Images and document layout are not copied." />
          </div> : <JobDescriptionFields values={values} onChange={setValues} employeeId={employeeId || managerEmployeeId} managerId={managerId} managerName={managerName} onManagerAssigned={onManagerAssigned} />}
        </>
      )}
      {!showEditorFields && children}
      <div className={stickyActions
        ? 'sticky -bottom-5 -mx-5 mt-6 flex flex-wrap items-center justify-end gap-2.5 border-t border-[#E2E8F0] bg-[#F8FAFC]/95 px-5 py-3.5 backdrop-blur-xs sm:-mx-6 sm:px-6'
        : 'flex flex-wrap justify-end gap-2'
      }>
        {onCancel && <Button type="button" variant="ghost" disabled={locked} onClick={onCancel}>Cancel</Button>}
        <Button type="button" variant="secondary" disabled={locked || !canSave || pendingImport !== null || documentMode && !documentReady} onClick={() => onSave(values, false)}>{draftLabel}</Button>
        <Button type="button" loading={busy} disabled={locked || !canSave || pendingImport !== null || !publishReady} onClick={() => onSave(values, true)}>{publishLabel}</Button>
      </div>
      <Modal open={pendingImport !== null} onClose={() => setPendingImport(null)} title="Replace the current JD content?" size="lg"
        footer={<div className="flex flex-wrap justify-end gap-2"><Button variant="secondary" onClick={() => setPendingImport(null)}>Keep current content</Button><Button onClick={() => { setValues(uploadedValues(pendingImport)); setPendingImport(null) }}>Use uploaded JD</Button></div>}>
        <p className="mb-3 text-sm text-gray-600">This replaces the content in the current editor. The current JD stays unchanged until you apply your changes.</p>
        <Field label="Uploaded content preview"><textarea className={control} readOnly rows={12} value={pendingImport || ''} /></Field>
      </Modal>
    </div>
  )
}

export function JDView({ version, title, company, employee, department }) {
  if (!version) return <Empty>No current JD yet.</Empty>
  return <article className="overflow-hidden rounded-xl border border-gray-200 bg-white">
    <header className="border-b border-indigo-100 bg-gradient-to-r from-indigo-50 to-white p-5 sm:p-7">
      <p className="text-xs font-bold tracking-[0.16em] text-indigo-700">JOB DESCRIPTION</p>
      <h2 className="mt-2 text-xl font-bold text-gray-950 sm:text-2xl">{title || 'Position description'}</h2>
      <p className="mt-1 text-sm text-gray-600">{[company, department].filter(Boolean).join(' · ')}</p>
      <dl className="mt-5 grid gap-3 text-sm sm:grid-cols-2">
        {employee && <div><dt className="text-xs font-medium text-gray-500">Employee</dt><dd className="mt-1 font-semibold text-gray-800">{employee}</dd></div>}
        {version.fields?.documentText && version.fields?.reportingTo && <div><dt className="text-xs font-medium text-gray-500">Reporting manager</dt><dd className="mt-1 font-semibold text-gray-800">{version.fields.reportingTo}</dd></div>}
        <div><dt className="text-xs font-medium text-gray-500">{version.version==='Draft'?'Status':'Updated'}</dt><dd className="mt-1 font-semibold text-gray-800">{version.version==='Draft'?'Draft':dayText(version.at)}</dd></div>
      </dl>
    </header>
    {version.fields?.documentText ? <section className="p-5 sm:p-7"><h3 className="mb-3 text-sm font-semibold text-gray-700">Job description content</h3><p className="whitespace-pre-wrap wrap-anywhere text-sm leading-7 text-gray-700">{version.fields.documentText}</p></section> : <dl className="grid gap-5 p-5 sm:grid-cols-2 sm:gap-6 sm:p-7">
      {jdFields.map(([key, label]) => (
        <div key={key} className={['responsibilities', 'responsibleFor', 'qualifications', 'skills', 'successMeasures'].includes(key) ? 'sm:col-span-2' : ''}>
          <dt className="border-b border-gray-100 pb-2 text-xs font-bold uppercase tracking-wide text-gray-500">{label}</dt>
          <dd className="mt-3 whitespace-pre-wrap wrap-anywhere text-sm leading-7 text-gray-700">{version.fields?.[key] || '—'}</dd>
        </div>
      ))}
    </dl>}
  </article>
}

const industries = ['Agriculture and Food', 'Automotive and Mobility', 'Aviation and Aerospace', 'Banking and Financial Services', 'Beauty and Wellness', 'Construction and Real Estate', 'Education and Training', 'Energy and Utilities', 'Government and Public Sector', 'Healthcare and Life Sciences', 'Hospitality and Travel', 'Human Resources and Staffing', 'Insurance', 'Legal Services', 'Logistics and Supply Chain', 'Manufacturing', 'Media and Entertainment', 'Mining and Natural Resources', 'Non-profit and NGOs', 'Pharmaceuticals', 'Professional Services and Consulting', 'Retail and E-commerce', 'Security and Facilities', 'Software and Technology', 'Telecommunications', 'Transportation', 'Other']

export function PerformanceLibrary() {
  const resource = usePerformance('/library')
  const overview = usePerformance('/overview')
  const [search, setSearch] = useState('')
  const [roleId, setRoleId] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [status, setStatus] = useState('')
  const [assignTo, setAssignTo] = useState('')
  const [emailOpen, setEmailOpen] = useState(false)
  const [emailTo, setEmailTo] = useState('')
  const [emailNote, setEmailNote] = useState('')
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [editingJd, setEditingJd] = useState(false)
  const [createJdOpen, setCreateJdOpen] = useState(false)
  const [createJdPosition, setCreateJdPosition] = useState('')
  const [employeeSearch, setEmployeeSearch] = useState('')
  const [showHistory, setShowHistory] = useState(false)
  const detailsRef = useRef(null)
  const assignRef = useRef(null)
  const [params] = useSearchParams()
  const viewAs = params.get('viewAs') || 'HR'
  const canEditLibrary = overview.data?.hr && viewAs === 'HR'
  const { data } = resource
  const allRoles = data?.roles || []
  const employees = overview.data?.employees || []
  const previewEmployees = viewAs === 'Manager' ? employees.filter(employee => employee.managerEdit)
    : viewAs === 'Employee' ? employees.filter(employee => employee.own || String(employee.id) === String(overview.data?.selfId || '')) : employees
  const previewRoleIds = new Set(previewEmployees.map(employee => employee.roleId).filter(Boolean))
  const roles = canEditLibrary ? allRoles : viewAs === 'HR' ? allRoles : allRoles.filter(role => previewRoleIds.has(role.id))
  const shown = roles.filter(role => `${role.name} ${role.department || ''}`.toLowerCase().includes(search.trim().toLowerCase()))
  const selected = shown.find(role => role.id === roleId)
  const visibleEmployees = previewEmployees.filter(employee => `${employee.name} ${employee.employeeCode || ''} ${employee.designation || ''} ${employee.department || ''}`.toLowerCase().includes(employeeSearch.trim().toLowerCase()))
    .sort((left, right) => Number(left.jdStatus === 'NOT_ASSIGNED') - Number(right.jdStatus === 'NOT_ASSIGNED') || left.name.localeCompare(right.name))
  const canAssignToEmployee = employee => employee.editor || (!employee.own && overview.data?.hr)
  const assignedEmployees = employees.filter(employee => employee.roleId === selected?.id)
  const eligibleEmployees = assignedEmployees.filter(canAssignToEmployee)
  const selectedPublished = latest(selected?.document)
  const selectedDraft = selected?.document?.draft
  const savedJd = Boolean(selectedPublished || selectedDraft)
  const previewVersion = selectedPublished || (selectedDraft ? { version: 'Draft', fields: selectedDraft } : null)

  function openPositionJd(role, action = 'manage') {
    setRoleId(role.id)
    setAssignTo('')
    setEditingJd(action === 'edit' || (action === 'create' && !latest(role.document) && !role.document?.draft))
    setShowHistory(action === 'history')
    setStatus('')
    setError('')
    setTimeout(() => (action === 'assign' ? assignRef.current : detailsRef.current)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 100)
  }

  function startMasterJd() {
    const role = roles.find(item => item.id === createJdPosition)
    if (!role) return
    setCreateJdOpen(false)
    setSearch('')
    setRoleId(role.id)
    setAssignTo('')
    setEditingJd(true)
    setShowHistory(false)
    setStatus('')
    setError('')
    setTimeout(() => detailsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 100)
  }

  async function save(fields, publish) {
    setBusy(true)
    setError('')
    setStatus('')
    try {
      const { data } = await api.put(`${base}/library/${selected.id}`, { revision: selected.revision, publish, fields })
      resource.setData(data)
      if (publish) resource.retry()
      setEditingJd(false)
      setStatus(publish ? 'Master job description published.' : 'Draft saved.')
    } catch (error) {
      setError(apiError(error, 'Could not save the job description.'))
    } finally {
      setBusy(false)
    }
  }

  async function deleteSelected() {
    if (!selected) return
    setBusy(true)
    setError('')
    setStatus('')
    try {
      const { data: updated } = await api.delete(`${base}/library/${selected.id}`, { data: { revision: selected.revision } })
      resource.setData(updated)
      setDeleteOpen(false)
      setEditingJd(false)
      setStatus(`Master JD for ${selected.name} deleted. Existing employee copies and history are unchanged.`)
    } catch (error) {
      setError(apiError(error, 'Could not delete the master job description.'))
    } finally {
      setBusy(false)
    }
  }

  async function sendMasterJdEmail(event) {
    event.preventDefault()
    if (!selected) return
    setBusy(true)
    setError('')
    setStatus('')
    try {
      const { data: result } = await api.post(`${base}/library/${selected.id}/email`, { to: emailTo, note: emailNote })
      setStatus(result.message || 'Job description emailed.')
      setEmailOpen(false)
      setEmailTo('')
      setEmailNote('')
    } catch (error) {
      setError(apiError(error, 'Could not email the job description.'))
    } finally {
      setBusy(false)
    }
  }

  async function assign() {
    setBusy(true)
    setStatus('')
    setError('')
    try {
      const { data: record } = await api.get(`${base}/employees/${assignTo}`)
      await api.post(`${base}/employees/${assignTo}/jd-assign`, { revision: record.revision, values: { roleId: selected.id } })
      overview.retry()
      setStatus('Saved for review. Open the employee’s JD and apply the changes when ready.')
      setAssignTo('')
    } catch (error) {
      setError(apiError(error, 'Could not assign the job description.'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <PageHeader title="JD Library" subtitle="Create and maintain reusable job descriptions by job position."
        actions={canEditLibrary && <Link to={`/performance/library/create${viewAs === 'HR' ? '' : '?viewAs=' + viewAs}`} className="inline-flex items-center justify-center rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700">Create master JD</Link>} />
      <JobDescriptionsTabs editor={overview.data?.editor} />
      {overview.data?.hr && viewAs !== 'HR' && <div role="status" className="mb-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
        Previewing the {viewAs} view in read-only mode. Your signed-in account and permissions have not changed.
      </div>}
      <LoadState {...resource} />
      {data && <div className="mb-4 rounded-xl border border-indigo-100 bg-indigo-50 p-4 text-sm leading-6 text-indigo-950">
        <strong>How job descriptions are assigned</strong><p className="mt-1">Create a reusable JD for a job position, choose the employees, then review and apply it on each employee’s record.</p>
      </div>}
      {data && <div className="space-y-4">
        <section className={`${panel} overflow-hidden`}>
          <div className="flex flex-wrap items-end justify-between gap-3 border-b border-gray-100 p-4">
            <div className="w-full sm:max-w-sm"><Field label="Search job positions"><input className={control} value={search} onChange={e => setSearch(e.target.value)} placeholder="Position or department" /></Field></div>
          </div>
          <div className="overflow-x-auto">
            <table className="min-w-[760px] w-full text-left text-sm">
              <thead className="bg-gray-50 text-xs font-semibold uppercase tracking-wide text-gray-500"><tr>
                <th className="px-4 py-3">Job position</th><th className="px-4 py-3">Department</th><th className="px-4 py-3">Employees</th><th className="px-4 py-3">Version</th><th className="px-4 py-3">Actions</th>
              </tr></thead>
              <tbody className="divide-y divide-gray-100">
                {shown.map(role => {
                  const positionEmployees = employees.filter(employee => employee.roleId === role.id)
                  const published = latest(role.document)
                  const isLegacy = role.kind === 'LEGACY_ROLE'
                  const assignable = positionEmployees.some(canAssignToEmployee)
                  return <tr key={role.id} className={selected?.id === role.id ? 'bg-indigo-50/60' : 'hover:bg-gray-50'}>
                    <td className="px-4 py-3"><span className="font-semibold text-gray-900">{role.name}</span>{isLegacy && <span className="ml-2 rounded-full bg-gray-100 px-2 py-0.5 text-[10px] font-semibold text-gray-600">Legacy JD</span>}</td>
                    <td className="px-4 py-3 text-gray-600">{role.department || '—'}</td>
                    <td className="px-4 py-3 text-gray-600">{positionEmployees.length}</td>
                    <td className="px-4 py-3">{published ? <span className="rounded-full bg-gray-100 px-2.5 py-1 text-xs font-semibold text-gray-700">v{published.version}</span> : role.document?.draft ? <Status value="DRAFT" /> : <span className="text-gray-400">—</span>}</td>
                    <td className="px-4 py-3"><div className="flex flex-wrap items-center gap-1">
                      {canEditLibrary && !isLegacy && <Link to={`/performance/library/create?position=${encodeURIComponent(role.id)}`} className="rounded-md px-2 py-1 text-sm font-semibold text-indigo-700 hover:bg-indigo-50">{published || role.document?.draft ? 'Edit' : 'Create master JD'}</Link>}
                      {(published || role.document?.versions?.length) && <Link to={`/performance/library/history?position=${encodeURIComponent(role.id)}`} className="rounded-md px-2 py-1 text-sm font-semibold text-indigo-700 hover:bg-indigo-50">History</Link>}
                      {canEditLibrary && !isLegacy && <button type="button" disabled={!published || !assignable}
                        title={!published ? 'Publish the master JD before assigning it.' : !assignable ? 'No eligible employees have this job position.' : undefined}
                        className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm font-semibold text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50" onClick={() => openPositionJd(role, 'assign')}>Assign</button>}
                      {!canEditLibrary && <button type="button" className="rounded-md px-2 py-1 text-sm font-semibold text-indigo-700 hover:bg-indigo-50" onClick={() => { setRoleId(role.id); setEditingJd(false); setShowHistory(false) }}>Open JD</button>}
                      {isLegacy && !published && !role.document?.draft && <span className="text-xs text-gray-500">Legacy role</span>}
                    </div></td>
                  </tr>
                })}
              </tbody>
            </table>
          </div>
          {!shown.length && <Empty>No matching job positions. Choose Create master JD to select an existing position or add a new position and department while saving its JD.</Empty>}
        </section>
        {selected ? <section ref={detailsRef} className={`${panel} space-y-4 p-4 sm:p-6`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div><h2 className="text-lg font-semibold text-gray-900">{selected.name}</h2><p className="mt-1 text-sm text-gray-600">{selected.department || 'Department not set'} · {assignedEmployees.length} assigned employee{assignedEmployees.length === 1 ? '' : 's'}</p></div>
            <div className="flex flex-wrap items-center gap-2">
              <Status value={selectedPublished ? 'PUBLISHED' : selectedDraft ? 'DRAFT' : 'NOT_ASSIGNED'} />
              {canEditLibrary && !editingJd && selected.kind !== 'LEGACY_ROLE' && <Button type="button" onClick={() => setEditingJd(true)}>{savedJd ? selectedDraft && !selectedPublished ? 'Continue editing' : 'Edit JD' : 'Create master JD'}</Button>}
              {canEditLibrary && selectedPublished && !editingJd && <Button type="button" variant="secondary" onClick={() => setEmailOpen(true)}>
                <EnvelopeIcon className="mr-1.5 size-4" aria-hidden="true" /> Email JD
              </Button>}
              {canEditLibrary && savedJd && !editingJd && <Button type="button" variant="danger" onClick={() => setDeleteOpen(true)}>
                <TrashIcon className="mr-1.5 size-4" aria-hidden="true" /> Delete JD
              </Button>}
              {editingJd && <Button type="button" variant="secondary" onClick={() => setEditingJd(false)}>Cancel editing</Button>}
            </div>
          </div>
          <LoadState error={error} />
          {status && <p role="status" className="flex items-center gap-1.5 text-sm text-emerald-700"><CheckCircleIcon className="size-4" />{status}</p>}
          {editingJd && canEditLibrary ? <JobDescriptionEditor key={`${selected.id}-${selected.revision}`} roleId={selected.id}
            fields={selectedDraft || selectedPublished?.fields} onSave={save} busy={busy} />
            : previewVersion ? <JDView version={previewVersion} title={selected.name} company={overview.data?.company} />
              : <Empty>Select <strong>{selected.name}</strong>, then choose <strong>Create master JD</strong> to start its first job description.</Empty>}
          {canEditLibrary && selectedPublished && !editingJd && selected.kind !== 'LEGACY_ROLE' && (
            <div ref={assignRef} className="flex flex-wrap items-end gap-2 border-t border-gray-100 pt-4">
              <div className="w-full sm:max-w-sm">
                <Combobox label={`Assign to employee in ${selected.name}`} value={assignTo} onChange={value => setAssignTo(value)} placeholder="Search an employee in this position"
                  emptyText="No matching employees" options={(overview.data?.employees || []).filter(canAssignToEmployee).map(e => ({
                    value: String(e.id), label: e.name,
                    sublabel: [e.designation, e.department].filter(Boolean).join(' · ') || 'Employee',
                    searchText: `${e.manager || ''} ${e.designation || ''} ${e.department || ''}`,
                  })).filter(option => eligibleEmployees.some(employee => String(employee.id) === option.value))} />
                <p className="mt-1 text-xs text-gray-500">Only employees whose profiles have this job position are listed.</p>
              </div>
              <Button type="button" variant="secondary" disabled={!assignTo || busy} onClick={assign}>Save for employee review</Button>
            </div>
          )}
          {selectedPublished && !editingJd && selected.kind !== 'LEGACY_ROLE' && <div className="border-t border-gray-100 pt-4">
            <h3 className="mb-2 text-sm font-semibold text-gray-900">Employees in this position</h3>
            {assignedEmployees.length ? <ul className="divide-y divide-gray-100 rounded-xl border border-gray-100">
              {assignedEmployees.map(employee => <li key={employee.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 text-sm">
                <div className="flex items-center gap-2.5"><PerformanceAvatar name={employee.name} photoPath={employee.photoPath} /><span className="font-medium text-gray-800">{employee.name}</span></div><span className="text-gray-500">{employee.department || selected.department || '—'}</span>
                <span className="text-xs text-gray-500">{employee.jdStatus === 'PUBLISHED' || employee.jdStatus === 'ACKNOWLEDGED' ? 'JD assigned' : employee.jdStatus === 'DRAFT' ? 'Draft' : 'No JD assigned'}</span>
              </li>)}
            </ul> : <p className="rounded-lg bg-gray-50 p-3 text-sm text-gray-600">No employees currently have this job position. Assign the position on an employee profile first.</p>}
          </div>}
          {(selected.document?.versions || []).length > 0 && <details open={showHistory} onToggle={event => { if (!event.currentTarget.open) setShowHistory(false) }} className="rounded-xl bg-gray-50 p-3 text-sm">
            <summary className="cursor-pointer font-semibold">Previous JDs</summary>
            {[...selected.document.versions].reverse().map(version => <details key={version.version} className="mt-2 rounded-lg border border-gray-200 bg-white">
              <summary className="cursor-pointer p-3">Version {version.version} · {dayText(version.at)}</summary>
              <JDView version={version} title={selected.name} company={overview.data?.company} />
            </details>)}
          </details>}
        </section> : <section className={`${panel} grid min-h-48 place-items-center p-6 text-center`}>
          <div><p className="font-semibold text-gray-900">Choose a job position</p><p className="mt-1 text-sm text-gray-600">Select Create master JD or Manage JD in the table above. New job descriptions are created for positions.</p></div>
        </section>}
        <section className={`${panel} overflow-hidden`}>
          <div className="flex flex-wrap items-center justify-between gap-3 p-4">
            <h2 className="text-base font-semibold text-gray-900">Employee job descriptions</h2>
            <Link to={`/performance/onboarding${viewAs === 'HR' ? '' : `?viewAs=${viewAs}`}`} className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50">New joiner onboarding</Link>
          </div>
          <div className="border-y border-gray-100 p-4"><Field label="Search employees"><input className={control} value={employeeSearch} onChange={event => setEmployeeSearch(event.target.value)} placeholder="Search employees" /></Field></div>
          <div className="overflow-x-auto"><table className="min-w-[820px] w-full text-left text-sm">
            <thead className="bg-gray-50 text-xs font-semibold uppercase tracking-wide text-gray-500"><tr><th className="px-4 py-3">Employee</th><th className="px-4 py-3">Department</th><th className="px-4 py-3">Job description</th><th className="px-4 py-3">KPIs</th><th className="px-4 py-3">Actions</th></tr></thead>
            <tbody className="divide-y divide-gray-100">{visibleEmployees.map(employee => <tr key={employee.id} className="hover:bg-gray-50">
              <td className="px-4 py-3"><div className="flex items-center gap-3"><PerformanceAvatar name={employee.name} photoPath={employee.photoPath} /><div><span className="font-semibold text-gray-900">{employee.name}</span><p className="text-xs text-gray-600">{[employee.designation, employee.employeeCode].filter(Boolean).join(' · ')}</p></div></div></td>
              <td className="px-4 py-3 text-gray-600">{employee.department || '—'}</td>
              <td className="px-4 py-3"><Status value={employee.jdStatus} /></td>
              <td className="px-4 py-3"><Status value={employee.kpiStatus} /></td>
              <td className="px-4 py-3"><div className="flex flex-wrap gap-x-3 gap-y-1">
                <Link to={`/performance/employees/${employee.id}?tab=jd${viewAs === 'HR' ? '' : `&viewAs=${viewAs}`}`} className="font-semibold text-indigo-700 hover:underline">Open JD</Link>
                <Link to={`/performance/employees/${employee.id}?tab=kpis${viewAs === 'HR' ? '' : `&viewAs=${viewAs}`}`} className="font-semibold text-indigo-700 hover:underline">Open KPIs</Link>
                {canEditLibrary && employee.editor && (['PUBLISHED', 'ACKNOWLEDGED'].includes(employee.jdStatus) && ['NOT_ASSIGNED', 'DRAFT', 'CHANGES_REQUESTED'].includes(employee.kpiStatus)
                  ? <Link to={`/performance/employees/${employee.id}?tab=kpis&addKpi=1`} className="font-semibold text-indigo-700 hover:underline">Add KPI</Link>
                  : <span className="cursor-not-allowed text-gray-400" aria-disabled="true" title={!['PUBLISHED', 'ACKNOWLEDGED'].includes(employee.jdStatus) ? 'Publish the JD before adding KPIs.' : 'A KPI set is already submitted or approved.'}>Add KPI</span>)}
              </div></td>
            </tr>)}</tbody>
          </table></div>
          {!visibleEmployees.length && <Empty>{employees.length ? 'No employees match your search.' : 'No employee records are available in this company.'}</Empty>}
        </section>
      </div>}
      <Modal open={createJdOpen} onClose={() => setCreateJdOpen(false)} title="Create master JD"
        footer={<div className="flex flex-wrap justify-end gap-2"><Button type="button" variant="secondary" onClick={() => setCreateJdOpen(false)}>Cancel</Button><Button type="button" disabled={!createJdPosition} onClick={startMasterJd}>Continue</Button></div>}>
        <div className="space-y-4"><p className="text-sm leading-6 text-gray-600">Choose the job position this master JD belongs to. Employees must be assigned the same position before you can assign this JD to them.</p>
          <Combobox label="Job position" value={createJdPosition} onChange={setCreateJdPosition} placeholder="Search job positions" emptyText="No job positions found" options={roles.filter(role => role.kind !== 'LEGACY_ROLE').map(role => ({ value: role.id, label: role.name, sublabel: role.department || 'Department not set' }))} />
          {!roles.some(role => role.kind !== 'LEGACY_ROLE') && <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">Create a job position first, then return here to create its JD.</p>}
        </div>
      </Modal>
      <Modal open={emailOpen} onClose={() => { if (!busy) setEmailOpen(false) }} title={`Email ${selected?.name || 'job description'}`}
        footer={<div className="flex flex-wrap justify-end gap-2"><Button type="button" variant="secondary" disabled={busy} onClick={() => setEmailOpen(false)}>Cancel</Button>
          <Button type="submit" form="email-master-job-description" loading={busy}>Send JD</Button></div>}>
        <form id="email-master-job-description" onSubmit={sendMasterJdEmail} className="space-y-4">
          <p className="text-sm leading-6 text-gray-600">Send this professionally formatted role description to an employee, candidate, or external recipient.</p>
          <Field label="Recipient email"><input className={control} type="email" required maxLength={254} autoComplete="email" value={emailTo} onChange={event => setEmailTo(event.target.value)} placeholder="name@example.com" /></Field>
          <Field label="Message (optional)"><textarea className={control} rows={3} maxLength={2000} value={emailNote} onChange={event => setEmailNote(event.target.value)} placeholder="Add a short note for the recipient." /></Field>
          {error && <LoadState error={error} />}
          <p className="rounded-lg bg-indigo-50 p-3 text-xs leading-5 text-indigo-900">The email includes the role, company, version, publish date, and the complete JD sections. Company SMTP settings must be active.</p>
        </form>
      </Modal>
      <Modal open={deleteOpen} onClose={() => { if (!busy) setDeleteOpen(false) }} title={`Delete ${selected?.name || 'master JD'}?`}
        footer={<div className="flex flex-wrap justify-end gap-2"><Button type="button" variant="secondary" disabled={busy} onClick={() => setDeleteOpen(false)}>Cancel</Button>
          <Button type="button" variant="danger" loading={busy} onClick={deleteSelected}>Delete master JD</Button></div>}>
        <p className="text-sm leading-6 text-gray-700">This permanently removes the saved master JD and its versions from the JD library. Any JD already copied or published on an employee record, including its performance history, will remain unchanged.</p>
      </Modal>
    </>
  )
}

export function PerformanceOnboarding() {
  const library = usePerformance('/library')
  const overview = usePerformance('/overview')
  const [params] = useSearchParams()
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState({})
  const [busyId, setBusyId] = useState(null)
  const [error, setError] = useState('')
  const [status, setStatus] = useState('')
  const viewAs = params.get('viewAs') || 'HR'
  const employees = performancePeople(overview.data?.employees, viewAs, overview.data?.selfId)
  const missingJd = employees.filter(employee => employee.jdStatus === 'NOT_ASSIGNED')
    .filter(employee => `${employee.name} ${employee.employeeCode || ''} ${employee.designation || ''} ${employee.department || ''}`.toLowerCase().includes(query.trim().toLowerCase()))
  const positions = (library.data?.roles || []).filter(role => role.kind !== 'LEGACY_ROLE')
  const roles = positions.filter(role => latest(role.document))

  async function assign(employee) {
    const roleId = selected[employee.id] || employee.roleId
    if (!roleId || busyId) return
    setBusyId(employee.id)
    setError('')
    setStatus('')
    try {
      const { data: record } = await api.get(`${base}/employees/${employee.id}`)
      await api.post(`${base}/employees/${employee.id}/jd-assign`, {
        revision: record.revision, values: { roleId, publish: true },
      })
      overview.setData({
        ...overview.data,
        employees: employees.map(row => row.id === employee.id ? { ...row, jdStatus: 'PUBLISHED' } : row),
      })
      setSelected(current => { const next = { ...current }; delete next[employee.id]; return next })
      setStatus(`JD assigned and shared directly with ${employee.name}.`)
    } catch (failure) {
      setError(apiError(failure, `Could not assign a JD to ${employee.name}.`))
    } finally {
      setBusyId(null)
    }
  }

  return <>
    <PageHeader title="New joiner onboarding" subtitle="Find employees without a job description and assign a published JD for their position."
      actions={<Link to={`/performance/library${viewAs === 'HR' ? '' : `?viewAs=${viewAs}`}`} className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50">Back to JD library</Link>} />
    <JobDescriptionsTabs editor={overview.data?.editor} />
    {viewAs !== 'HR' && <div role="status" className="mb-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">This onboarding page is read-only in {viewAs} preview. Switch View as to HR to assign job descriptions.</div>}
    <LoadState {...library} />
    <LoadState {...overview} />
    {overview.data?.hr && viewAs !== 'HR' && null}
    {overview.data && library.data && <section className={`${panel} overflow-hidden`}>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 p-4 sm:p-5">
        <div><h2 className="font-semibold text-gray-900">Employees without a JD</h2><p className="mt-1 text-sm text-gray-600">{missingJd.length} employee{missingJd.length === 1 ? '' : 's'} need a job description.</p></div>
        <div className="w-full sm:max-w-sm"><Field label="Search employees"><input className={control} value={query} onChange={event => setQuery(event.target.value)} placeholder="Name, position, department, or ID" /></Field></div>
      </div>
      <LoadState error={error} />
      {status && <p role="status" className="border-b border-gray-100 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{status}</p>}
      {missingJd.length ? <div className="overflow-x-auto"><table className="min-w-[900px] w-full text-left text-sm">
        <thead className="bg-gray-50 text-xs font-semibold uppercase tracking-wide text-gray-500"><tr><th className="px-4 py-3">Employee</th><th className="px-4 py-3">Department</th><th className="px-4 py-3">Job position</th><th className="px-4 py-3">Published position JD</th><th className="px-4 py-3">Action</th></tr></thead>
        <tbody className="divide-y divide-gray-100">{missingJd.map(employee => {
          const position = positions.find(role => role.id === employee.roleId)
          const positionJd = roles.find(role => role.id === employee.roleId)
          const value = selected[employee.id] || (positionJd ? employee.roleId : '')
          const options = roles.filter(role => role.id === employee.roleId)
          return <tr key={employee.id} className="hover:bg-gray-50">
            <td className="px-4 py-3"><div className="flex items-center gap-3"><PerformanceAvatar name={employee.name} photoPath={employee.photoPath} /><div><p className="font-semibold text-gray-900">{employee.name}</p><p className="mt-0.5 text-xs text-gray-500">{employee.employeeCode || 'Employee'}{employee.joined ? ` · Joined ${dayText(employee.joined)}` : ''}</p></div></div></td>
            <td className="px-4 py-3 text-gray-600">{employee.department || '—'}</td>
            <td className="px-4 py-3 text-gray-700">{employee.designation || 'Position not set'}</td>
            <td className="px-4 py-3">{options.length ? <Combobox label={`Published JD for ${employee.name}`} value={value} onChange={roleId => setSelected(current => ({ ...current, [employee.id]: roleId}))}
              placeholder="Select published JD" emptyText="Publish a JD for this position first"
              options={options.map(role => ({ value: role.id, label: role.name, sublabel: role.department || 'Published job description' }))} disabled={viewAs !== 'HR' || busyId !== null} />
              : position ? <div className="space-y-1"><p className="text-sm text-gray-600">{position.document?.draft ? `A JD draft exists for ${position.name}, but it must be published before assignment.` : `No published JD for ${position.name}.`}</p>
                {viewAs === 'HR' && overview.data?.hr ? <Link to={`/performance/library/create?position=${encodeURIComponent(position.id)}&returnTo=onboarding`} className="inline-flex rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-sm font-semibold text-indigo-700 hover:bg-indigo-100">{position.document?.draft ? 'Continue JD draft' : 'Create master JD for this position'}</Link>
                  : <p className="text-xs text-gray-500">Switch View as to HR to create and publish its JD.</p>}</div>
                : <p className="text-sm text-amber-800">Assign a job position to this employee profile before selecting a JD.</p>}</td>
            <td className="px-4 py-3"><Button type="button" size="sm" disabled={viewAs !== 'HR' || !value || busyId !== null}
              title={!options.length ? 'Publish a JD for this employee’s position first.' : undefined} loading={busyId === employee.id} onClick={() => assign(employee)}>
              <UserPlusIcon className="mr-1.5 size-4" aria-hidden="true" /> Assign JD
            </Button></td>
          </tr>
      })}</tbody>
      </table></div> : <Empty>{query ? 'No unassigned employees match your search.' : employees.length ? 'All employees currently have a job description assigned.' : 'No employees are available in this company.'}</Empty>}
      <div className="border-t border-gray-100 bg-gray-50 px-4 py-3 text-xs leading-5 text-gray-600">Only published job descriptions for an employee’s assigned job position are available. Assigning shares the JD directly with the employee right away.</div>
    </section>}
  </>
}

const normalizeJdLookup = value => String(value || '').trim().replace(/\s+/g, ' ').toLowerCase()

export function MasterJdDrawer({ open, positionId: initialPositionId = '', onClose, onSaved }) {
  const resource = usePerformance(open ? '/library' : null)
  const overview = usePerformance(open ? '/overview' : null)
  const [params] = useSearchParams()
  const [positionId, setPositionId] = useState(initialPositionId || '')
  const [positionName, setPositionName] = useState('')
  const [departmentName, setDepartmentName] = useState('')
  const initializedKey = useRef('')
  const saving = useRef(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const roles = useMemo(
    () => (resource.data?.roles || []).filter(role => role.kind !== 'LEGACY_ROLE'),
    [resource.data]
  )
  const departments = useMemo(() => resource.data?.departments || [], [resource.data])

  useEffect(() => {
    if (!open) {
      initializedKey.current = ''
      setError('')
      return
    }
    const targetKey = `${initialPositionId || '__new__'}`
    if (initializedKey.current === targetKey) return
    if (!initialPositionId) {
      setPositionId('')
      setPositionName('')
      setDepartmentName('')
      setError('')
      initializedKey.current = targetKey
      return
    }
    if (!resource.data) return
    const existing = roles.find(row => row.id === initialPositionId)
    setPositionId(initialPositionId)
    setPositionName(existing?.name || '')
    setDepartmentName(existing?.department || '')
    setError('')
    initializedKey.current = targetKey
  }, [open, initialPositionId, resource.data, roles])

  const department = useMemo(
    () => departments.find(row => normalizeJdLookup(row.name) === normalizeJdLookup(departmentName)),
    [departments, departmentName]
  )
  const matchingPositions = useMemo(
    () => roles.filter(row =>
      normalizeJdLookup(row.name) === normalizeJdLookup(positionName)
      && normalizeJdLookup(row.department) === normalizeJdLookup(departmentName)
    ),
    [roles, positionName, departmentName]
  )
  const position = useMemo(
    () => matchingPositions.find(row => row.id === positionId) || (matchingPositions.length === 1 ? matchingPositions[0] : null),
    [matchingPositions, positionId]
  )
  const version = latest(position?.document)
  const fields = useMemo(() => (position ? {
    ...(position.document?.draft || version?.fields || {}),
    reportingTo: position.document?.draft?.reportingTo || version?.fields?.reportingTo || '',
  } : {}), [position, version])

  const viewAs = params.get('viewAs') || 'HR'
  const canEdit = Boolean(overview.data?.hr && viewAs === 'HR')

  const handleClose = useCallback(() => {
    if (!busy) onClose?.()
  }, [busy, onClose])

  const save = useCallback(async (nextFields, publish) => {
    if (saving.current) return
    if (!positionName.trim() || !departmentName.trim()) {
      setError('Choose or enter a job position and department.')
      return
    }
    if (matchingPositions.length > 1 && !position) {
      setError('More than one matching position exists. Select an existing position from the list.')
      return
    }
    saving.current = true
    setBusy(true)
    setError('')
    try {
      await api.post(`${base}/library/create-role`, {
        title: positionName.trim(),
        ...(position ? { positionId: Number(position.id.replace('position-', '')) } : {}),
        ...(department ? { departmentId: department.id } : { departmentName: departmentName.trim() }),
        revision: position?.revision || 0,
        publish,
        fields: nextFields,
      })
      toast.success(publish ? 'Master JD is now available in the library.' : 'Master JD draft saved.')
      onSaved?.()
      onClose?.()
    } catch (failure) {
      setError(apiError(failure, 'Could not save the job description.'))
    } finally {
      saving.current = false
      setBusy(false)
    }
  }, [positionName, departmentName, matchingPositions.length, position, department, onSaved, onClose])

  return (
    <Modal
      open={open}
      onClose={handleClose}
      variant="drawer"
      size="xl"
      loading={busy}
      title={initialPositionId ? 'Edit master job description' : 'Create master JD'}
      subtitle="Choose a department and job position, then write, upload, or generate the JD. Select Make available when ready."
    >
      <div className="space-y-5">
        <LoadState {...resource} />
        <LoadState {...overview} />
        {overview.data?.hr && !canEdit && (
          <p role="status" className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
            Switch View as to HR to create or update a JD.
          </p>
        )}
        {error && <LoadState error={error} />}

        {resource.data && overview.data && viewAs === 'HR' && (
          <>
            <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4">
              <div className="grid gap-4 md:grid-cols-2">
                <div>
                  <label htmlFor="jd-department" className="mb-1 block text-[13px] font-medium text-[#334155]">
                    Department <span className="text-[#DC2626]">*</span>
                  </label>
                  <input
                    id="jd-department"
                    className={control}
                    list="jd-departments"
                    maxLength={180}
                    autoComplete="off"
                    disabled={!canEdit || busy}
                    value={departmentName}
                    placeholder="Select a department or type a new name"
                    onChange={event => { setDepartmentName(event.target.value); setPositionId('') }}
                  />
                  <datalist id="jd-departments">
                    {departments.map(row => <option key={row.id} value={row.name} />)}
                  </datalist>
                  <p className="mt-1 text-xs text-[#64748B]">
                    {departmentName.trim() && !department
                      ? 'New department — created only when you save the JD.'
                      : 'Search existing departments or enter a new one.'}
                  </p>
                </div>

                <div>
                  <label htmlFor="jd-position" className="mb-1 block text-[13px] font-medium text-[#334155]">
                    Job position <span className="text-[#DC2626]">*</span>
                  </label>
                  <input
                    id="jd-position"
                    className={control}
                    list="jd-positions"
                    maxLength={180}
                    autoComplete="off"
                    disabled={!canEdit || busy}
                    value={positionName}
                    placeholder="Select a position or type a new name"
                    onChange={event => {
                      setPositionName(event.target.value)
                      const matches = roles.filter(
                        row => normalizeJdLookup(row.name) === normalizeJdLookup(event.target.value)
                          && (!departmentName.trim() || normalizeJdLookup(row.department) === normalizeJdLookup(departmentName))
                      )
                      const match = matches.length === 1 ? matches[0] : null
                      setPositionId(match?.id || '')
                      if (match && !departmentName.trim()) setDepartmentName(match.department || '')
                    }}
                  />
                  <datalist id="jd-positions">
                    {roles
                      .filter(row => !departmentName.trim() || normalizeJdLookup(row.department) === normalizeJdLookup(departmentName))
                      .map(role => <option key={role.id} value={role.name}>{role.department}</option>)}
                  </datalist>
                  <p className="mt-1 text-xs text-[#64748B]">
                    {positionName.trim() && !position
                      ? 'New position in this department — created only when you save the JD.'
                      : 'Selecting an existing position loads its saved JD without changing employee profiles.'}
                  </p>
                </div>
              </div>

              {position && (
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#BFDBFE] bg-[#EFF6FF] px-3.5 py-2.5 text-sm text-[#1E3A8A]">
                  <span className="font-semibold">{position.name}</span>
                  <span className="text-xs font-medium text-[#1D4ED8]">
                    {position.department || 'Department not set'} · {[version ? 'Ready to use' : null, position.document?.draft ? 'Draft' : null].filter(Boolean).join(' · ') || 'No JD saved yet'}
                  </span>
                </div>
              )}
            </div>

            {canEdit && (
              <JobDescriptionEditor
                key={position ? `${position.id}-${position.revision}` : 'new-master-jd'}
                roleId={position?.id || positionName.trim()}
                fields={fields}
                canSave={Boolean(positionName.trim() && departmentName.trim())}
                busy={busy}
                onSave={save}
                onCancel={handleClose}
                stickyActions
              />
            )}

            {position && !canEdit && (
              <JDView
                version={version || (position.document?.draft ? { version: 'Draft', fields: position.document.draft } : null)}
                title={position.name}
                company={overview.data.company}
                department={position.department}
              />
            )}
          </>
        )}
      </div>
    </Modal>
  )
}

export function PerformanceCreateJd() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const viewAs = params.get('viewAs') || 'HR'
  const returnTo = params.get('returnTo')
  const targetPath = returnTo === 'onboarding'
    ? `/performance/onboarding${viewAs === 'HR' ? '' : `?viewAs=${viewAs}`}`
    : `/performance/library${viewAs === 'HR' ? '' : `?viewAs=${viewAs}`}`

  const handleClose = useCallback(() => {
    navigate(targetPath, { replace: true })
  }, [navigate, targetPath])

  return (
    <MasterJdDrawer
      open
      positionId={params.get('position') || ''}
      onClose={handleClose}
      onSaved={handleClose}
    />
  )
}

export function PerformanceJdHistory() {
  const library = usePerformance('/library')
  const overview = usePerformance('/overview')
  const [params] = useSearchParams()
  const [query, setQuery] = useState('')
  const selectedPosition = params.get('position') || ''
  const rows = (library.data?.roles || []).filter(role => role.document?.versions?.length)
    .filter(role => !selectedPosition || role.id === selectedPosition)
    .filter(role => `${role.name} ${role.department || ''}`.toLowerCase().includes(query.trim().toLowerCase()))
  const viewAs = params.get('viewAs') || 'HR'
  return <>
    <PageHeader title="Job description history" subtitle="Review published versions of master job descriptions by job position."
      actions={<Link to={`/performance/library${viewAs === 'HR' ? '' : `?viewAs=${viewAs}`}`} className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50">Back to JD library</Link>} />
    <JobDescriptionsTabs editor={overview.data?.editor} />
    <LoadState {...library} />
    <LoadState {...overview} />
    {library.data && <div className="space-y-4">
      <div className="w-full sm:max-w-md"><Field label="Search positions"><input className={control} value={query} onChange={event => setQuery(event.target.value)} placeholder="Position or department" /></Field></div>
      {rows.map(role => <section key={role.id} className={`${panel} overflow-hidden`}>
        <header className="border-b border-gray-100 p-4 sm:p-5"><h2 className="font-semibold text-gray-900">{role.name}</h2><p className="mt-1 text-sm text-gray-600">{role.department || 'Department not set'} · {role.document.versions.length} published version{role.document.versions.length === 1 ? '' : 's'}</p></header>
        <div className="space-y-4 p-4 sm:p-5">{[...role.document.versions].reverse().map(item => <JDView key={item.version} version={item} title={role.name} company={overview.data?.company} department={role.department} />)}</div>
      </section>)}
      {!rows.length && <section className={`${panel} p-6`}><Empty>{selectedPosition ? 'No published history exists for this job position.' : 'No published job description history is available yet.'}</Empty></section>}
    </div>}
  </>
}

export function PerformanceSettings() {
  const resource = usePerformance('/settings')
  const [params] = useSearchParams()
  const viewAs = params.get('viewAs') || 'HR'
  return (
    <div className="mx-auto max-w-[1440px] space-y-5">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#6854E8]">
            Performance / Settings
          </p>
          <h1 className="mt-0.5 text-2xl font-bold tracking-tight text-[#0F172A]">
            Performance Settings
          </h1>
          <p className="mt-0.5 text-xs text-[#64748B]">
            Configure cycles, HR review window, progress statuses, rating scale, and self-assignment.
          </p>
        </div>
      </header>
      {viewAs !== 'HR' && <div role="status" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-900">Settings are only editable in HR view.</div>}
      <LoadState {...resource} />
      {resource.data && viewAs === 'HR' && <SettingsForm key={resource.data.revision} data={resource.data} onSuccess={resource.setData} />}
    </div>
  )
}

const DEFAULT_PROGRESS_STATUSES = [
  { code: 'NOT_STARTED', label: 'Not started', tone: 'slate', enabled: true, employeeAllowed: true, requiresComment: false, isCompleted: false, isAlert: false },
  { code: 'ON_TRACK', label: 'On track', tone: 'emerald', enabled: true, employeeAllowed: true, requiresComment: false, isCompleted: false, isAlert: false },
  { code: 'AT_RISK', label: 'At risk', tone: 'amber', enabled: true, employeeAllowed: true, requiresComment: false, isCompleted: false, isAlert: true },
  { code: 'COMPLETED', label: 'Completed', tone: 'emerald', enabled: true, employeeAllowed: true, requiresComment: false, isCompleted: true, isAlert: false },
  { code: 'NOT_COMPLETED', label: 'Not completed', tone: 'rose', enabled: true, employeeAllowed: true, requiresComment: false, isCompleted: false, isAlert: true },
]

const PROGRESS_TONE_OPTIONS = [
  ['emerald', 'Green'],
  ['blue', 'Blue'],
  ['amber', 'Amber'],
  ['rose', 'Red'],
  ['slate', 'Gray'],
]

function addIsoDays(iso, days) {
  if (!iso) return ''
  const [y, m, d] = String(iso).slice(0, 10).split('-').map(Number)
  if (!y || !m || !d) return ''
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10)
}

export function SettingsForm({ data, onSuccess }) {
  const [values, setValues] = useState(() => ({
    ...data.settings,
    reviewDate: data.settings?.reviewDate || addIsoDays(data.settings?.end, -3),
    reviewEndDate: data.settings?.reviewEndDate || data.settings?.end || addIsoDays(data.settings?.reviewDate, 3),
    reviewApprovalMode: data.settings?.reviewApprovalMode || 'OVERALL',
    progressUpdateMode: data.settings?.progressUpdateMode || 'EMPLOYEE_AND_MANAGER',
    carryForwardUnresolvedKpis: Boolean(data.settings?.carryForwardUnresolvedKpis),
    enableRatings: data.settings?.enableRatings !== false,
    employeeAcceptDays: data.settings?.employeeAcceptDays ?? 3,
    employeeAckDays: data.settings?.employeeAckDays ?? 3,
    showProgressPercentage: data.settings?.showProgressPercentage !== false,
    progressStatuses: Array.isArray(data.settings?.progressStatuses) && data.settings.progressStatuses.length
      ? data.settings.progressStatuses
      : DEFAULT_PROGRESS_STATUSES,
  }))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [activeTab, setActiveTab] = useState('cycles')
  const [statusDraft, setStatusDraft] = useState(null)
  const [statusError, setStatusError] = useState('')
  const [statusAdded, setStatusAdded] = useState('')
  const setValue = (key, value) => setValues(current => {
    const next = { ...current, [key]: value }
    if (key === 'end' && value) {
      next.reviewDate = addIsoDays(value, -3)
      next.reviewEndDate = value
    } else if (key === 'reviewDate' && value && (!current.reviewEndDate || current.reviewEndDate < value)) {
      next.reviewEndDate = addIsoDays(value, 3)
    }
    return next
  })
  const setFrequency = frequency => setValues(current => {
    if (!current.start) return { ...current, frequency }
    const [year, month, day] = current.start.split('-').map(Number)
    const months = { QUARTERLY: 3, HALF_YEARLY: 6, ANNUAL: 12 }[frequency]
    const lastDay = new Date(Date.UTC(year, month + months, 0)).getUTCDate()
    const end = new Date(Date.UTC(year, month - 1 + months, Math.min(day, lastDay) - 1)).toISOString().slice(0, 10)
    return { ...current, frequency, end, reviewDate: addIsoDays(end, -3), reviewEndDate: end }
  })
  const setScale = (index, key, value) => setValues(current => ({
    ...current, scale: current.scale.map((entry, at) => at === index ? { ...entry, [key]: value } : entry),
  }))
  const setProgressStatus = (index, key, value) => setValues(current => ({
    ...current,
    progressStatuses: current.progressStatuses.map((entry, at) => at === index ? { ...entry, [key]: value } : entry),
  }))
  const addProgressStatus = () => {
    if (values.progressStatuses.length >= 12) return
    setStatusError('')
    setStatusDraft({ code: '', label: '', tone: 'blue', enabled: true, employeeAllowed: true, requiresComment: false, isCompleted: false, isAlert: false })
  }
  const confirmProgressStatus = () => {
    const label = statusDraft?.label.trim()
    if (!label) { setStatusError('Enter a status name.'); return }
    if (values.progressStatuses.some(item => item.label.trim().toLowerCase() === label.toLowerCase())) {
      setStatusError('A status with this name already exists.'); return
    }
    if (values.progressStatuses.length >= 12) { setStatusError('You can configure up to 12 statuses.'); return }
    setValues(current => ({ ...current, progressStatuses: [...current.progressStatuses, { ...statusDraft, label }] }))
    setStatusDraft(null)
    setStatusAdded(`${label} added. Select Save settings to apply your changes.`)
  }
  const removeProgressStatus = index => setValues(current => {
    if (current.progressStatuses.length <= 1) return current
    return {
      ...current,
      progressStatuses: current.progressStatuses.filter((_, at) => at !== index),
    }
  })
  const resetProgressStatuses = () => setValues(current => ({
    ...current,
    progressStatuses: DEFAULT_PROGRESS_STATUSES.map(item => ({ ...item })),
  }))

  async function save(event) {
    event.preventDefault()
    setSaving(true)
    setError('')
    try {
      const response = await api.put(`${base}/settings`, { revision: data.revision, values })
      onSuccess(response.data)
      toast.success('Performance settings saved.')
    } catch (error) {
      setError(apiError(error, 'Could not save settings.'))
    } finally {
      setSaving(false)
    }
  }

  const SETTINGS_TABS = [
    { id: 'cycles', label: 'Cycles & Dates' },
    { id: 'progress', label: 'Progress & Statuses' },
    { id: 'review', label: 'Review & Carry-Forward' },
    { id: 'ratings', label: 'Rating Scale (1–3)' },
    { id: 'self-assign', label: 'Self-Assign (JD & KPIs)' },
  ]

  return (
    <>
    <form onSubmit={save} className={`${panel} max-w-5xl space-y-6 p-4 sm:p-6`}>
      <div className="flex flex-wrap gap-1.5 border-b border-[#E2E8F0] pb-3" role="tablist" aria-label="Performance settings sections">
        {SETTINGS_TABS.map(tab => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={activeTab === tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors ${
              activeTab === tab.id
                ? 'bg-[#6854E8] text-white shadow-xs'
                : 'bg-[#F8FAFC] text-[#475569] hover:bg-[#EDE9FE] hover:text-[#6854E8]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>
      <LoadState error={error} />
      {activeTab === 'progress' && (
        <fieldset className="grid gap-4 sm:grid-cols-2">
          <legend className="mb-3 text-sm font-bold text-[#0F172A]">KPI progress updates</legend>
          <p className="text-sm text-[#64748B] sm:col-span-2">Employees update progress and comments. The reporting manager records a check-in at the frequency below; employee updates do not clear the manager’s due date.</p>
          <Field label="Reporting manager check-in frequency"><select className={control} value={values.monitoring} onChange={e => setValue('monitoring', e.target.value)}>
            <option value="MONTHLY">Monthly</option><option value="QUARTERLY">Quarterly</option>
          </select></Field>
          <Field label="Who updates KPI progress"><select className={control} value={values.progressUpdateMode || 'EMPLOYEE_AND_MANAGER'} onChange={e => setValue('progressUpdateMode', e.target.value)}>
            <option value="EMPLOYEE_AND_MANAGER">Employee updates, reporting manager confirms</option>
            <option value="MANAGER_ONLY">Reporting manager only</option>
          </select></Field>
        </fieldset>
      )}
      {activeTab === 'cycles' && (
        <fieldset className="grid gap-4 sm:grid-cols-2">
          <legend className="mb-3 text-sm font-bold text-[#0F172A]">Cycle schedule &amp; deadlines</legend>
          <p className="text-sm text-[#64748B] sm:col-span-2">Reporting managers can monitor KPIs, add comments, and submit ratings at any time during the cycle. HR reviews, approves, and shares the final review during the customizable HR review window below.</p>
          <Field label="Performance review cycle"><select className={control} value={values.frequency} onChange={e => setFrequency(e.target.value)}>
            <option value="QUARTERLY">Quarterly</option><option value="HALF_YEARLY">Half-yearly</option><option value="ANNUAL">Annual</option>
          </select></Field>
          {[['start', 'Cycle starts'], ['end', 'Cycle ends'], ['reviewDate', 'HR review opens on'], ['reviewEndDate', 'HR review closes on (deadline)']].map(([key, label]) => (
            <Field key={key} label={label}><input type="date" required className={control} value={values[key] || ''} onChange={e => setValue(key, e.target.value)} /></Field>
          ))}
          {values.reviewDate && (() => {
            const hrClose = values.reviewEndDate || values.end || addIsoDays(values.reviewDate, 3)
            const fmtDay = iso => {
              if (!iso) return ''
              const [yy, mm, dd] = iso.split('-').map(Number)
              return new Date(Date.UTC(yy, mm - 1, dd)).toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
            }
            return (
              <div className="sm:col-span-2 rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] px-3.5 py-2.5 text-xs text-[#334155]">
                <span className="font-semibold text-[#0F172A]">HR Review Window: </span>
                <span className="font-semibold text-[#6854E8]">{fmtDay(values.reviewDate)} – {fmtDay(hrClose)}</span>
                <span> · HR reviews and finalizes KPIs during these dates before the next cycle starts.</span>
              </div>
            )
          })()}
          {values.start && (() => {
            const [y, m, d] = values.start.split('-').map(Number)
            if (!y || !m || !d) return null
            const step = values.frequency === 'HALF_YEARLY' ? 6 : values.frequency === 'ANNUAL' ? 12 : 3
            const count = values.frequency === 'HALF_YEARLY' ? 2 : values.frequency === 'ANNUAL' ? 1 : 4
            const prefix = values.frequency === 'HALF_YEARLY' ? 'H' : values.frequency === 'ANNUAL' ? 'Annual' : 'Q'
            const fmt = dt => dt.toLocaleDateString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' })
            const parts = Array.from({ length: count }, (_, i) => {
              const s = new Date(Date.UTC(y, m - 1 + i * step, d))
              const e = new Date(Date.UTC(y, m - 1 + (i + 1) * step, d - 1))
              return `${prefix === 'Annual' ? 'Annual' : `${prefix}${i + 1}`} (${fmt(s)} – ${fmt(e)})`
            })
            return (
              <div className="sm:col-span-2 rounded-xl border border-[#6854E8]/20 bg-[#6854E8]/[0.04] px-3.5 py-2.5 text-xs text-[#334155]">
                <span className="font-semibold text-[#6854E8]">Cycle schedule from your start date: </span>
                {parts.join(' · ')}
              </div>
            )
          })()}
          <p className="text-xs text-[#64748B] sm:col-span-2">The HR review window defaults to the last 4 days of the cycle (e.g. Dec 28 – Dec 31) so HR can finalize reviews before the next cycle begins. Both HR review dates can be adjusted here. A KPI deadline is its target completion date; marking a KPI completed does not open a review.</p>
          <Field label="Employee KPI acceptance deadline (days)">
            <input
              type="number"
              min="1"
              max="30"
              className={control}
              value={values.employeeAcceptDays ?? 3}
              onChange={e => setValue('employeeAcceptDays', Math.max(1, Math.min(30, Number(e.target.value) || 3)))}
            />
          </Field>
          <Field label="Employee review acknowledgement deadline (days)">
            <input
              type="number"
              min="1"
              max="30"
              className={control}
              value={values.employeeAckDays ?? 3}
              onChange={e => setValue('employeeAckDays', Math.max(1, Math.min(30, Number(e.target.value) || 3)))}
            />
          </Field>
        </fieldset>
      )}
      {activeTab === 'review' && (
        <fieldset className="grid gap-4 sm:grid-cols-2">
          <legend className="mb-3 text-sm font-bold text-[#0F172A]">Review approval &amp; carry-forward</legend>
          <div className="sm:col-span-2 space-y-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4">
            <p className="text-sm font-semibold text-[#0F172A]">HR review approval mode</p>
            <p className="text-xs text-[#64748B]">Choose whether HR approves the entire review at once or approves each KPI individually before sharing.</p>
            <div className="mt-2 grid gap-2.5 sm:grid-cols-2">
              {[
                { value: 'OVERALL', title: 'Overall review approval', desc: 'HR approves all KPIs together in one final step.' },
                { value: 'INDIVIDUAL', title: 'Individual KPI approval', desc: 'HR approves or requests changes on each KPI before releasing the review.' },
              ].map(opt => (
                <label
                  key={opt.value}
                  className={`flex cursor-pointer items-start gap-2.5 rounded-lg border p-3 transition-colors ${
                    (values.reviewApprovalMode || 'OVERALL') === opt.value
                      ? 'border-[#6854E8] bg-[#6854E8]/[0.06]'
                      : 'border-[#CBD5E1] bg-white hover:border-[#94A3B8]'
                  }`}
                >
                  <input
                    type="radio"
                    name="reviewApprovalMode"
                    value={opt.value}
                    checked={(values.reviewApprovalMode || 'OVERALL') === opt.value}
                    onChange={() => setValue('reviewApprovalMode', opt.value)}
                    className="mt-0.5 h-4 w-4 text-[#6854E8] focus:ring-[#6854E8]"
                  />
                  <span>
                    <span className="block text-sm font-semibold text-[#0F172A]">{opt.title}</span>
                    <span className="block text-xs text-[#64748B]">{opt.desc}</span>
                  </span>
                </label>
              ))}
            </div>
          </div>
          <label className="sm:col-span-2 flex cursor-pointer items-start gap-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 hover:border-[#CBD5E1]">
            <input
              type="checkbox"
              checked={Boolean(values.carryForwardUnresolvedKpis)}
              onChange={e => setValue('carryForwardUnresolvedKpis', e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-[#CBD5E1] text-[#6854E8] focus:ring-[#6854E8]"
            />
            <span>
              <span className="block text-sm font-semibold text-[#0F172A]">Carry forward not completed KPIs to next cycle</span>
              <span className="block text-xs text-[#64748B]">
                When enabled, HR can mark KPIs as <strong className="font-semibold text-[#334155]">Not completed</strong> during review so they automatically open in the next cycle (e.g. Q1 → Q2).
              </span>
            </span>
          </label>
          <label className="sm:col-span-2 flex cursor-pointer items-start gap-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 hover:border-[#CBD5E1]">
            <input
              type="checkbox"
              checked={values.enableRatings !== false}
              onChange={e => setValue('enableRatings', e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-[#CBD5E1] text-[#6854E8] focus:ring-[#6854E8]"
            />
            <span>
              <span className="block text-sm font-semibold text-[#0F172A]">Use 1–3 performance ratings</span>
              <span className="block text-xs text-[#64748B]">
                When enabled, reporting managers and HR rate KPIs on the 1–3 scale. Turn off to keep reviews focused purely on <strong className="font-semibold text-[#334155]">Completed / Failed</strong> outcomes and comments.
              </span>
            </span>
          </label>
        </fieldset>
      )}

      {/* Company-Level KPI Progress Tracking & Statuses */}
      {activeTab === 'progress' && (
      <fieldset className="space-y-4 border-t border-[#F1F5F9] pt-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <legend className="text-sm font-bold text-[#0F172A]">KPI progress tracking</legend>
            <p className="mt-1 text-xs text-[#64748B]">
              Customize the progress statuses and completion percentage bar for this company. Saved changes apply to all employee KPI screens.
            </p>
          </div>
        </div>

        {/* Toggle: Completion Percentage Slider & Progress Bar Line */}
        <label className="flex cursor-pointer items-center justify-between gap-4 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 transition-colors hover:border-[#93C5FD]">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-[#0F172A]">Show completion percentage &amp; progress bar</p>
            <p className="mt-0.5 text-xs text-[#64748B]">
              {values.showProgressPercentage
                ? 'Enabled — displays the 0–100% completion slider, per-KPI progress line, and overall completion bar.'
                : 'Disabled — hides the completion percentage slider and progress bar lines; tracks KPIs by status and updates only.'}
            </p>
          </div>
          <span className="relative inline-flex shrink-0 items-center">
            <input
              type="checkbox"
              className="peer sr-only"
              checked={Boolean(values.showProgressPercentage)}
              onChange={e => setValue('showProgressPercentage', e.target.checked)}
            />
            <span className="h-6 w-11 rounded-full bg-[#CBD5E1] transition-colors peer-checked:bg-[#2563EB] peer-focus:ring-2 peer-focus:ring-[#2563EB]/30" />
            <span className="pointer-events-none absolute left-0.5 top-0.5 size-5 rounded-full bg-white shadow-xs transition-transform peer-checked:translate-x-5" />
          </span>
        </label>

        {/* Custom Progress Statuses */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#475569]">Progress statuses ({values.progressStatuses.filter(s => s.enabled).length} enabled)</h3>
              <p className="mt-0.5 text-xs text-[#64748B]">Rename, enable/disable, or add company-specific statuses (e.g. Pending, In Progress, Delayed, Achieved).</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button type="button" size="sm" variant="ghost" onClick={resetProgressStatuses}>Reset defaults</Button>
              <Button type="button" size="sm" variant="secondary" disabled={values.progressStatuses.length >= 12} onClick={addProgressStatus}>
                <PlusIcon className="mr-1 size-3.5" aria-hidden="true" /> Add status
              </Button>
            </div>
          </div>

          <div className="space-y-2.5">
            {statusAdded && <p role="status" className="rounded-lg bg-blue-50 p-3 text-sm text-blue-900">{statusAdded}</p>}
            {values.progressStatuses.map((item, index) => (
              <div
                key={`${item.code || 'new'}-${index}`}
                className={`rounded-xl border p-3.5 transition-colors ${item.enabled ? 'border-[#E2E8F0] bg-white' : 'border-dashed border-[#CBD5E1] bg-[#F8FAFC]/80 opacity-75'}`}
              >
                <div className="grid gap-3 sm:grid-cols-[auto_minmax(0,1.4fr)_minmax(0,0.9fr)_auto_auto] sm:items-end">
                  <label className="flex items-center gap-2 pb-2 text-xs font-semibold text-[#334155]">
                    <input
                      type="checkbox"
                      className="size-4 accent-[#2563EB]"
                      checked={item.enabled !== false}
                      onChange={e => setProgressStatus(index, 'enabled', e.target.checked)}
                    />
                    <span className="sm:hidden">Enabled</span>
                  </label>
                  <Field label="Status name">
                    <input
                      required
                      maxLength={40}
                      placeholder="e.g. Pending, In Progress, Delayed"
                      className={control}
                      value={item.label}
                      onChange={e => setProgressStatus(index, 'label', e.target.value)}
                    />
                  </Field>
                  <Field label="Badge color">
                    <select
                      className={control}
                      value={item.tone || 'slate'}
                      onChange={e => setProgressStatus(index, 'tone', e.target.value)}
                    >
                      {PROGRESS_TONE_OPTIONS.map(([toneKey, toneLabel]) => (
                        <option key={toneKey} value={toneKey}>{toneLabel}</option>
                      ))}
                    </select>
                  </Field>
                  <div className="pb-1.5">
                    <Status value={item.code || 'CUSTOM'} label={item.label || 'Preview'} tone={item.tone || 'slate'} />
                  </div>
                  <div className="pb-1">
                    <button
                      type="button"
                      aria-label={`Remove status ${item.label || index + 1}`}
                      disabled={values.progressStatuses.length <= 1}
                      onClick={() => removeProgressStatus(index)}
                      className="rounded-lg p-1.5 text-[#64748B] hover:bg-rose-50 hover:text-rose-600 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <TrashIcon className="size-4" />
                    </button>
                  </div>
                </div>
                <div className="mt-2.5 flex flex-wrap items-center gap-x-5 gap-y-1.5 border-t border-[#F1F5F9] pt-2.5 text-xs text-[#475569]">
                  <label className="inline-flex cursor-pointer items-center gap-1.5">
                    <input
                      type="checkbox"
                      className="size-3.5 accent-[#2563EB]"
                      checked={item.employeeAllowed !== false}
                      onChange={e => setProgressStatus(index, 'employeeAllowed', e.target.checked)}
                    />
                    Employees can select
                  </label>
                  <label className="inline-flex cursor-pointer items-center gap-1.5">
                    <input
                      type="checkbox"
                      className="size-3.5 accent-emerald-600"
                      checked={Boolean(item.isCompleted)}
                      onChange={e => setProgressStatus(index, 'isCompleted', e.target.checked)}
                    />
                    Counts as completed
                  </label>
                  <label className="inline-flex cursor-pointer items-center gap-1.5">
                    <input
                      type="checkbox"
                      className="size-3.5 accent-amber-600"
                      checked={Boolean(item.isAlert)}
                      onChange={e => setProgressStatus(index, 'isAlert', e.target.checked)}
                    />
                    Alert manager / HR
                  </label>
                  <label className="inline-flex cursor-pointer items-center gap-1.5">
                    <input
                      type="checkbox"
                      className="size-3.5 accent-rose-600"
                      checked={Boolean(item.requiresComment)}
                      onChange={e => setProgressStatus(index, 'requiresComment', e.target.checked)}
                    />
                    Require comment
                  </label>
                </div>
              </div>
            ))}
          </div>
        </div>
      </fieldset>
      )}

      {activeTab === 'ratings' && (
      <fieldset className="space-y-3">
        <legend className="text-sm font-bold text-[#0F172A]">Performance review ratings (1–3)</legend>
        <p className="text-sm text-[#64748B]">Used by the reporting manager during the performance review and by HR for the final rating. These ratings are separate from KPI completion percentages.</p>
        {values.enableRatings === false && (
          <p className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-medium text-amber-900">
            1–3 ratings are currently turned off in the <strong>Review &amp; Carry-Forward</strong> tab. Enable <strong>Use 1–3 performance ratings</strong> there if you want managers and HR to rate on this scale.
          </p>
        )}
        {values.scale.map((entry, index) => (
          <div key={entry.value} className="grid gap-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 sm:grid-cols-[2.25rem_minmax(0,1fr)_minmax(0,2fr)]">
            <span className="mt-1 grid size-8 place-items-center rounded-xl bg-[#EFF6FF] text-xs font-bold text-[#1D4ED8] ring-1 ring-[#BFDBFE]">{entry.value}</span>
            <Field label="Label"><input required maxLength={60} className={control} value={entry.label} onChange={e => setScale(index, 'label', e.target.value)} /></Field>
            <Field label="Definition"><textarea required maxLength={700} rows={2} className={control} value={entry.definition} onChange={e => setScale(index, 'definition', e.target.value)} /></Field>
          </div>
        ))}
      </fieldset>
      )}
      {activeTab === 'self-assign' && <SelfAssignSettingsTab />}
      {activeTab !== 'self-assign' && (
        <div className="flex justify-end border-t border-[#F1F5F9] pt-4"><Button type="submit" loading={saving}>Save settings</Button></div>
      )}
    </form>
    <Modal open={Boolean(statusDraft)} onClose={() => setStatusDraft(null)} variant="drawer" size="md"
      title="Add progress status" subtitle="Configure a status for employee KPI updates."
      footer={<div className="flex justify-end gap-2"><Button type="button" variant="secondary" onClick={() => setStatusDraft(null)}>Cancel</Button><Button type="button" onClick={confirmProgressStatus}>Add status</Button></div>}>
      {statusDraft && <div className="space-y-5">
        {statusError && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{statusError}</p>}
        <Field label="Status name"><input autoFocus data-autofocus maxLength={40} className={control} placeholder="e.g. In Progress"
          value={statusDraft.label} onChange={e => { setStatusError(''); setStatusDraft(current => ({ ...current, label: e.target.value })) }} /></Field>
        <Field label="Badge color"><select className={control} aria-label="New status badge color" value={statusDraft.tone}
          onChange={e => setStatusDraft(current => ({ ...current, tone: e.target.value }))}>
          {PROGRESS_TONE_OPTIONS.map(([key,label]) => <option key={key} value={key}>{label}</option>)}
        </select></Field>
        <div><p className="mb-2 text-xs font-semibold text-slate-600">Preview</p><Status value="CUSTOM" label={statusDraft.label || 'New status'} tone={statusDraft.tone} /></div>
        <div className="space-y-3 rounded-xl border border-slate-200 p-4">
          {[['enabled','Enabled'],['employeeAllowed','Employees can select'],['isCompleted','Counts as completed'],['isAlert','Alert manager / HR'],['requiresComment','Require comment']].map(([key,label]) => (
            <label key={key} className="flex items-center gap-2 text-sm text-slate-700"><input type="checkbox" className="accent-blue-600"
              checked={Boolean(statusDraft[key])} onChange={e => setStatusDraft(current => ({ ...current, [key]: e.target.checked }))} />{label}</label>
          ))}
        </div>
        <p className="text-xs text-slate-500">After adding the status, select Save settings to apply it to the company.</p>
      </div>}
    </Modal>
    </>
  )
}

function SelfAssignSettingsTab() {
  const [cfg, setCfg] = useState({ enabled: true, allowHigherRoles: true, positionIds: [], availablePositions: [] })
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [err, setErr] = useState('')

  useEffect(() => {
    let active = true
    api.get(`${base}/self-assign-settings`)
      .then(res => { if (active && res.data) setCfg(res.data) })
      .catch(e => { if (active) setErr(apiError(e, 'Could not load self-assign settings.')) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [])

  async function saveSelfAssign() {
    setSaving(true)
    setErr('')
    try {
      const res = await api.put(`${base}/self-assign-settings`, {
        enabled: cfg.enabled,
        allowHigherRoles: cfg.allowHigherRoles,
        positionIds: cfg.positionIds || [],
      })
      if (res.data) setCfg(res.data)
      toast.success('Self-assign settings saved.')
    } catch (e) {
      setErr(apiError(e, 'Could not save self-assign settings.'))
    } finally {
      setSaving(false)
    }
  }

  if (loading) return <p className="py-6 text-sm text-[#64748B]">Loading self-assign settings…</p>

  const positions = cfg.availablePositions || []
  const togglePos = id => setCfg(cur => {
    const set = new Set(cur.positionIds || [])
    if (set.has(id)) set.delete(id)
    else set.add(id)
    return { ...cur, positionIds: [...set] }
  })

  return (
    <fieldset className="space-y-5">
      <div>
        <legend className="text-sm font-bold text-[#0F172A]">JD &amp; KPI self-assignment</legend>
        <p className="mt-1 text-xs text-[#64748B]">
          Choose whether higher positions and specific job positions can assign JDs and KPIs to themselves.
        </p>
      </div>
      <LoadState error={err} />

      <div className="flex items-center justify-between gap-4 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4">
        <div>
          <span className="text-sm font-semibold text-[#0F172A]">Allow self-assignment</span>
          <p className="text-xs text-[#64748B]">Enable employees in permitted positions to assign their own JD and KPIs.</p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={Boolean(cfg.enabled)}
          onClick={() => setCfg(s => ({ ...s, enabled: !s.enabled }))}
          className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
            cfg.enabled ? 'bg-[#6854E8]' : 'bg-gray-300'
          }`}
        >
          <span
            className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
              cfg.enabled ? 'translate-x-5' : 'translate-x-0.5'
            }`}
          />
        </button>
      </div>

      <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4">
        <input
          type="checkbox"
          disabled={!cfg.enabled}
          checked={Boolean(cfg.allowHigherRoles)}
          onChange={e => setCfg(s => ({ ...s, allowHigherRoles: e.target.checked }))}
          className="mt-0.5 h-4 w-4 rounded border-[#CBD5E1] text-[#6854E8] focus:ring-[#6854E8] disabled:opacity-50"
        />
        <span>
          <span className="block text-sm font-semibold text-[#0F172A]">Automatically include higher positions &amp; department heads</span>
          <span className="block text-xs text-[#64748B]">
            Includes CEO, CTO, CFO, COO, Director, Head of Department, VP, Partner, HR/Admin, and reporting managers.
          </span>
        </span>
      </label>

      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-sm font-semibold text-[#0F172A]">Enable for specific job positions</span>
          {positions.length > 0 && (
            <div className="flex items-center gap-3 text-xs">
              <button
                type="button"
                disabled={!cfg.enabled}
                onClick={() => setCfg(s => ({ ...s, positionIds: positions.map(p => p.id) }))}
                className="font-semibold text-[#6854E8] hover:underline disabled:opacity-40"
              >
                Select all
              </button>
              <button
                type="button"
                disabled={!cfg.enabled}
                onClick={() => setCfg(s => ({ ...s, positionIds: [] }))}
                className="font-medium text-[#64748B] hover:underline disabled:opacity-40"
              >
                Clear
              </button>
            </div>
          )}
        </div>
        {positions.length === 0 ? (
          <p className="rounded-xl border border-dashed border-[#CBD5E1] px-4 py-3 text-xs text-[#64748B]">
            No active job positions found for this company.
          </p>
        ) : (
          <div className="grid max-h-60 gap-2 overflow-y-auto rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 sm:grid-cols-2 lg:grid-cols-3">
            {positions.map(pos => {
              const checked = (cfg.positionIds || []).includes(pos.id)
              return (
                <label
                  key={pos.id}
                  className={`flex cursor-pointer items-center gap-2.5 rounded-lg border px-3 py-2 text-xs transition-colors ${
                    checked ? 'border-[#6854E8] bg-white text-[#0F172A]' : 'border-[#E2E8F0] bg-white/70 text-[#475569]'
                  } ${!cfg.enabled ? 'opacity-50' : ''}`}
                >
                  <input
                    type="checkbox"
                    disabled={!cfg.enabled}
                    checked={checked}
                    onChange={() => togglePos(pos.id)}
                    className="h-3.5 w-3.5 rounded border-[#CBD5E1] text-[#6854E8]"
                  />
                  <span className="min-w-0 truncate font-medium">
                    {pos.name}{pos.department ? ` · ${pos.department}` : ''}
                  </span>
                </label>
              )
            })}
          </div>
        )}
      </div>

      <div className="flex justify-end border-t border-[#F1F5F9] pt-4">
        <Button type="button" loading={saving} onClick={saveSelfAssign}>Save self-assign settings</Button>
      </div>
    </fieldset>
  )
}
