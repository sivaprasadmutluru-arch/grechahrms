import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { CheckCircleIcon, EnvelopeIcon } from '@heroicons/react/24/outline'
import Button from '../../components/common/Button'
import Modal from '../../components/common/Modal'
import PageHeader from '../../components/common/PageHeader'
import api from '../../services/api'
import { JobDescriptionEditor, JDView } from './SmartPerformanceLibrary'
import { performancePeople, performanceLink } from './performance-workspace'
import PerformanceKpis from './SmartPerformanceKpis'
import { apiError, BackToPerformance, base, control, dayText, Download, Field, latest, LoadState, panel, PerformanceAvatar, Status, usePerformance } from './SmartPerformanceUi'

export default function PerformanceRecord({ employeeId }) {
  const [query, setQuery] = useSearchParams()
  const kpiOnly = query.get('section') === 'kpis'
  const tab = kpiOnly || query.get('tab') === 'kpis' ? 'kpis' : 'jd'
  const viewAs = query.get('viewAs') || 'HR'
  const readOnlyPreview = viewAs !== 'HR'
  const cycleId = query.get('cycle')
  const resource = usePerformance(`/employees/${employeeId}${cycleId ? `?cycleId=${encodeURIComponent(cycleId)}` : ''}`)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [status, setStatus] = useState('')
  const [editingJd, setEditingJd] = useState(false)
  const [discardJdOpen, setDiscardJdOpen] = useState(false)
  const [publishJdFields, setPublishJdFields] = useState(null)
  const [emailOpen, setEmailOpen] = useState(false)
  const [emailTo, setEmailTo] = useState('')
  const [emailNote, setEmailNote] = useState('')
  const [emailVersion, setEmailVersion] = useState('')
  const { data } = resource
  useEffect(() => {
    setEditingJd(false)
    setDiscardJdOpen(false)
    setPublishJdFields(null)
  }, [employeeId, cycleId])
  useEffect(() => {
    setDiscardJdOpen(false)
    setPublishJdFields(null)
  }, [data?.revision])

  function setParameter(name, value) {
    setQuery(current => {
      const next = new URLSearchParams(current)
      if (value) next.set(name, value)
      else next.delete(name)
      return next
    }, { replace: true })
    setError('')
    setStatus('')
  }

  async function sendJdEmail(event) {
    event.preventDefault()
    if (readOnlyPreview) return
    setBusy(true)
    setError('')
    setStatus('')
    try {
      const response = await api.post(`${base}/employees/${employeeId}/jd-email`, { to: emailTo, note: emailNote, version: Number(emailVersion) })
      setStatus(response.data.message || 'Job description emailed.')
      setEmailOpen(false)
      setEmailTo('')
      setEmailNote('')
    } catch (error) {
      setError(apiError(error, 'Could not email the job description.'))
    } finally {
      setBusy(false)
    }
  }

  async function act(action, values = {}, success = 'Saved.') {
    if (readOnlyPreview) {
      setError('Preview mode is read-only. Switch View as back to HR to make changes.')
      return false
    }
    setBusy(true)
    setError('')
    setStatus('')
    try {
      const response = await api.post(`${base}/employees/${employeeId}/${action}`, {
        revision: data.revision, values: { ...values, cycleId: data.settings.id },
      })
      resource.setData(response.data)
      const autoKpiMessage = action !== 'jd-publish' ? ''
        : response.data.kpiAutoGeneration === 'GENERATED' ? 'KPI suggestions are ready to review.'
        : response.data.kpiAutoGeneration === 'SKIPPED' ? 'Create or review KPIs separately; existing KPIs are unchanged.'
        : (response.data.kpiAutoMessage || '').replace('The JD was published, but KPI generation failed:', 'The JD was updated, but KPI suggestions could not be generated:')
      if (response.data.kpiAutoGeneration === 'FAILED') setError(autoKpiMessage)
      setStatus(autoKpiMessage && response.data.kpiAutoGeneration !== 'FAILED' ? `${success} ${autoKpiMessage}` : success)
      return true
    } catch (error) {
      setError(apiError(error, 'Could not save this change.'))
      return false
    } finally {
      setBusy(false)
    }
  }

  if (!data) return <><BackToPerformance /><div className="mt-3"><PageHeader title={kpiOnly ? 'Employee KPIs' : 'Employee performance'} /></div><LoadState {...resource} /></>
  if (readOnlyPreview && !performancePeople([data], viewAs).length) return <><BackToPerformance/><p role="status" className={`${panel} mt-4 p-5 text-sm text-gray-600`}>This employee is outside the selected preview. Employee preview shows your own record; Manager preview shows your direct reports.</p></>
  const version = latest(data.jd)
  const displayData = readOnlyPreview ? { ...data, editor: false, managerEdit: false, own: false, canDecide: false, canRelease: false, hr: false } : data
  return (
    <>
      {!data.own && (kpiOnly ? <Link to={`/performance/reviews${viewAs === 'HR' ? '' : `?viewAs=${viewAs}`}`} className="text-sm font-medium text-indigo-700 hover:underline">← Back to KPIs</Link> : <BackToPerformance />)}
      {readOnlyPreview && <div role="status" className="mb-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">Previewing the {viewAs} view in read-only mode. Your signed-in account and permissions have not changed.</div>}
      <div className="kpi-record-heading mt-3">
        <PageHeader title={kpiOnly ? data.own ? 'My KPIs' : 'Employee KPIs' : data.own ? 'My performance' : 'Employee performance'}
          actions={!readOnlyPreview && !kpiOnly && <Download path={`/employees/${employeeId}/document?cycleId=${encodeURIComponent(data.settings.id)}`} filename={`performance-${employeeId}.html`}>Export JD & KPIs</Download>} />
      </div>
      <section aria-label="Employee details" className={`${panel} ${kpiOnly ? 'kpi-record-summary' : ''} mb-4 grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-4 gap-y-3 p-4 sm:grid-cols-[auto_minmax(0,1fr)_minmax(0,10rem)] sm:p-5 lg:grid-cols-[auto_minmax(0,1fr)_minmax(0,10rem)_auto]`}>
        <PerformanceAvatar name={data.name} photoPath={data.photoPath} large />
        <div className="min-w-0">
          <h2 className="text-lg font-semibold text-gray-900 wrap-anywhere">{data.name}</h2>
          <p className="text-sm text-gray-600">{[data.designation, data.department].filter(Boolean).join(' · ') || data.company}</p>
          {kpiOnly && <p className="mt-1 text-xs text-gray-500">{data.employeeCode ? `${data.employeeCode} · ` : ''}Reporting manager {data.manager || 'Unassigned'}</p>}
        </div>
        {!kpiOnly && <div className="col-span-full min-w-0 text-sm sm:col-span-1"><p className="text-xs font-medium text-gray-500">Reporting manager</p><p className="mt-1 font-medium text-gray-900 wrap-anywhere">{data.manager || 'Unassigned'}</p></div>}
        <Field label="Cycle" className="col-span-full w-full lg:col-span-1 lg:w-auto">
          <select className={control} value={data.settings.id} onChange={event => setParameter('cycle', event.target.value === data.cycles[0]?.id ? '' : event.target.value)}>
            {(data.cycles || []).map(c => <option key={c.id} value={c.id}>{dayText(c.start)} – {dayText(c.end)}</option>)}
          </select>
        </Field>
      </section>
      <div aria-label="Employee record sections" className="mb-4 flex flex-wrap gap-1 border-b border-gray-200">
        {(kpiOnly ? [['kpis', 'KPIs']] : [['jd', 'Job Description'], ['kpis', 'KPIs & Performance']]).map(([id, label]) => (
          <button key={id} type="button" aria-pressed={tab === id} onClick={() => setParameter('tab', id === 'jd' ? '' : id)}
            className={`border-b-2 px-3 py-2.5 text-sm font-semibold ${tab === id ? 'border-indigo-600 text-indigo-700' : 'border-transparent text-gray-600 hover:text-indigo-700'}`}>
            {label}
          </button>
        ))}
      </div>
      {error && <div className="mb-3"><LoadState error={error} retry={resource.retry} /></div>}
      {status && <p role="status" className="mb-3 flex items-center gap-1.5 text-sm text-emerald-700"><CheckCircleIcon className="size-4 shrink-0" />{status}</p>}
      {tab === 'kpis' ? <PerformanceKpis key={data.settings.id} data={displayData} act={act} busy={busy} approvalRequested={query.get('focus') === 'approval'} initialMode={query.get('review') === '1' ? 'review' : 'progress'} initialEditing={!readOnlyPreview && query.get('addKpi') === '1'} /> : (
        <section className={panel}>
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 p-4 sm:p-5">
            <div className="min-w-0">
              <h3 className="font-semibold text-gray-900">{editingJd ? version ? 'Edit JD' : 'Create job description' : version ? 'Current JD' : 'Job description'}</h3>
              {version && <p className="mt-0.5 text-xs text-gray-500">Updated {dayText(version.at)}</p>}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Status value={editingJd ? 'DRAFT' : version?.acknowledgement ? 'ACKNOWLEDGED' : version ? 'PUBLISHED' : data.jd.draft ? 'DRAFT' : 'NOT_ASSIGNED'} label={editingJd ? 'Editing' : version ? version.acknowledgement ? 'Employee confirmed' : 'Current' : data.jd.draft ? 'Draft' : 'Not created'} />
              {displayData.editor && version && data.jd.draft && !editingJd && <span className="rounded-full bg-gray-100 px-2.5 py-1 text-xs text-gray-600">Draft — not applied</span>}
              {displayData.editor && version && !editingJd && <Button type="button" variant="secondary" onClick={() => { setEmailVersion(String(version.version)); setEmailOpen(true) }}>
                <EnvelopeIcon className="mr-1.5 size-4" aria-hidden="true" /> Email JD
              </Button>}
              {displayData.editor && !editingJd && <Button type="button" variant="secondary" onClick={() => setEditingJd(true)}>
                {data.jd.draft ? 'Edit draft' : version ? 'Edit JD' : 'Create JD'}
              </Button>}
              {displayData.editor && version && data.jd.draft && <Button type="button" variant="ghost" disabled={busy} onClick={() => setDiscardJdOpen(true)}>Discard changes</Button>}
              {editingJd && <Button type="button" variant="secondary" disabled={busy} onClick={() => setEditingJd(false)}>{version ? 'Back to current JD' : 'Close editor'}</Button>}
              {displayData.own && version && !version.acknowledgement && <Button type="button" disabled={busy}
                onClick={() => act('jd-acknowledge', { version: version.version }, 'You have confirmed that you read this JD.')}>Confirm I have read this</Button>}
            </div>
          </div>
          {editingJd && displayData.editor ? <div className="p-4 sm:p-6">
            {version && <p className="mb-4 text-sm text-gray-600">Employees still see the current JD. Select Apply changes when you are ready to update it.</p>}
            <JobDescriptionEditor key={data.revision} employeeId={employeeId}
              publishLabel={version ? 'Apply changes' : 'Share with employee'}
              draftLabel="Save draft"
              fields={{ ...(data.jd.draft || version?.fields || {}), reportingTo: data.manager || '' }}
              managerId={data.managerId} managerName={data.manager}
              onManagerAssigned={manager => resource.setData({ ...data, ...manager })}
              busy={busy} onSave={async (fields, publish) => {
                if (publish && version) { setPublishJdFields(fields); return }
                if (await act(publish ? 'jd-publish' : 'jd-save', fields, publish ? 'JD shared with employee.' : 'Draft saved. Not shared with the employee.')) setEditingJd(false)
              }}>
              <LibraryAssignment busy={busy} act={act} defaultRole={data.roleId} />
            </JobDescriptionEditor>
          </div> : <JDView version={version} title={data.designation || 'Job description'} company={data.company} employee={data.name} department={data.department} />}
          {!editingJd && (data.jd.versions || []).length > 1 && (
            <details className="border-t border-gray-100 p-4 text-sm sm:px-6">
              <summary className="cursor-pointer font-medium">Previous JDs</summary>
              {[...data.jd.versions].slice(0, -1).reverse().map(old => <details key={old.version} className="mt-2 rounded-xl border border-gray-200">
                <summary className="cursor-pointer p-3">JD saved on {dayText(old.at)} · Record {old.version}</summary><JDView version={old} title={data.designation || 'Job description'} company={data.company} employee={data.name} department={data.department} />
                {displayData.editor && <div className="p-3"><Button variant="secondary" onClick={() => { setEmailVersion(String(old.version)); setEmailOpen(true) }}>Email this JD</Button></div>}
              </details>)}
            </details>
          )}
        </section>
      )}
      {!readOnlyPreview && <div className="mt-4"><Link to={performanceLink('/performance/archive', viewAs, {employee:employeeId})} className="text-sm text-indigo-700 hover:underline">Previous performance records</Link></div>}
      <Modal open={discardJdOpen && !readOnlyPreview} onClose={() => {if (!busy) setDiscardJdOpen(false)}} title="Discard saved changes?" footer={<div className="flex justify-end gap-2"><Button variant="secondary" disabled={busy} onClick={() => setDiscardJdOpen(false)}>Keep changes</Button><Button disabled={busy} onClick={async () => {if (await act('jd-discard', {}, 'Saved changes discarded. The current JD is unchanged.')) {setDiscardJdOpen(false);setEditingJd(false)}}}>Discard changes</Button></div>}><p>Only the saved changes will be removed. The employee’s current JD and previous JDs will remain unchanged.</p></Modal>
      <Modal open={Boolean(publishJdFields) && !readOnlyPreview} onClose={() => {if (!busy) setPublishJdFields(null)}} title="Apply changes to this employee’s JD?" footer={<div className="flex justify-end gap-2"><Button variant="secondary" disabled={busy} onClick={() => setPublishJdFields(null)}>Continue editing</Button><Button disabled={busy} onClick={async () => {if(await act('jd-publish', publishJdFields, 'JD updated. The employee will be asked to confirm they have read it.')) {setPublishJdFields(null);setEditingJd(false)}}}>Apply changes</Button></div>}><p>The employee will see the updated JD and be asked to confirm they have read it. The previous JD will remain in Previous JDs.</p></Modal>
      <Modal open={emailOpen && !readOnlyPreview} onClose={() => { if (!busy) setEmailOpen(false) }} title="Email job description"
        footer={<div className="flex flex-wrap justify-end gap-2"><Button type="button" variant="secondary" disabled={busy} onClick={() => setEmailOpen(false)}>Cancel</Button>
          <Button type="submit" form="email-job-description" loading={busy}>Send JD</Button></div>}>
        <form id="email-job-description" onSubmit={sendJdEmail} className="space-y-4">
          <Field label="Choose the JD to email"><select className={control} required disabled={busy} value={emailVersion} onChange={event => setEmailVersion(event.target.value)}>{[...(data.jd.versions || [])].reverse().map(item => <option key={item.version} value={item.version}>{item.version === version?.version ? 'Current JD' : `Previous JD — record ${item.version}`} · {dayText(item.at)}</option>)}</select></Field>
          <p className="text-sm leading-6 text-gray-600">Send a professionally formatted copy of {data.designation || 'this job description'} using your company email settings.</p>
          <Field label="Recipient email"><input className={control} type="email" required maxLength={254} autoComplete="email" value={emailTo} onChange={event => setEmailTo(event.target.value)} placeholder="name@example.com" /></Field>
          <Field label="Message (optional)"><textarea className={control} rows={3} maxLength={2000} value={emailNote} onChange={event => setEmailNote(event.target.value)} placeholder="Add a short note for the recipient." /></Field>
          {error && <LoadState error={error} />}
          <p className="rounded-lg bg-indigo-50 p-3 text-xs leading-5 text-indigo-900">The email includes the complete JD selected above.</p>
        </form>
      </Modal>
    </>
  )
}

function LibraryAssignment({ busy, defaultRole }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-indigo-50 p-4">
      <div><p className="text-sm font-semibold text-indigo-950">Choose a JD from the library</p><p className="mt-1 text-sm text-indigo-900">Choose a saved JD for this employee. Save your changes before leaving this page.</p></div>
      <Link to={`/performance/assignments${defaultRole ? '?position=' + encodeURIComponent(defaultRole) : ''}`} aria-disabled={busy} onClick={event=>{if(busy)event.preventDefault()}} className="rounded-lg border border-indigo-200 bg-white px-3 py-2 text-sm font-semibold text-indigo-700">Choose JD</Link>
    </div>
  )
}
