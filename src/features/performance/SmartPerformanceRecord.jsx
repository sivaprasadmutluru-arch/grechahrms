import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { CheckCircleIcon, EnvelopeIcon } from '@heroicons/react/24/outline'
import Button from '../../components/common/Button'
import Modal from '../../components/common/Modal'
import PageHeader from '../../components/common/PageHeader'
import useAuth from '../../hooks/useAuth'
import api from '../../services/api'
import { JobDescriptionEditor, JDView } from './SmartPerformanceLibrary'
import { performancePeople, performanceLink } from './performance-workspace'
import PerformanceKpis from './SmartPerformanceKpis'
import { apiError, BackToPerformance, base, control, dayText, Download, Field, latest, LoadState, panel, PerformanceAvatar, Status, usePerformance } from './SmartPerformanceUi'

function cycleLabelFor(c, anchorStart) {
  if (!c?.start) return ''
  const [y, m] = String(c.start).slice(0, 7).split('-').map(Number)
  if (!y || !m) return ''
  const freq = c.frequency || 'QUARTERLY'
  if (freq === 'ANNUAL') return `Annual ${y}`
  const anchor = anchorStart || c.start
  const [ay, am] = String(anchor).slice(0, 7).split('-').map(Number)
  const step = freq === 'HALF_YEARLY' ? 6 : 3
  const count = freq === 'HALF_YEARLY' ? 2 : 4
  const prefix = freq === 'HALF_YEARLY' ? 'H' : 'Q'
  const diffMonths = (y - (ay || y)) * 12 + (m - (am || m))
  const idx = (((Math.floor(diffMonths / step)) % count) + count) % count
  return `${prefix}${idx + 1} ${y}`
}

export default function PerformanceRecord({ employeeId }) {
  const { hasRole } = useAuth()
  const isStaffManager = hasRole('PLATFORM_SUPER_ADMIN', 'SUPER_ADMIN', 'ENTERPRISE_ADMIN', 'COMPANY_ADMIN', 'BRANCH_ADMIN', 'HR_MANAGER', 'DEPARTMENT_MANAGER', 'MANAGER')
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
      <header className="mb-5 flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            {(!data.own || isStaffManager) ? (
              <BackToPerformance
                to={kpiOnly ? (query.get('review') === '1' ? '/performance/reviews' : '/performance/kpis') : '/performance'}
                label={kpiOnly ? (query.get('review') === '1' ? 'Reviews' : 'KPIs') : 'Overview'}
              />
            ) : kpiOnly ? (
              <BackToPerformance
                to={`/performance/employees/${employeeId}`}
                label="My Performance"
              />
            ) : null}
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#2563EB]">
              Performance / {kpiOnly ? 'KPI Record' : 'Employee Record'}
            </p>
          </div>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-[#0F172A] sm:text-[26px]">
            {kpiOnly ? (data.own ? 'My KPIs' : 'Employee KPIs') : (data.own ? 'My Performance' : 'Employee Performance')}
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {!kpiOnly && (
            <div aria-label="Employee record sections" className="inline-flex rounded-xl border border-[#E2E8F0] bg-white p-1 shadow-2xs">
              {[['jd', 'Job Description'], ['kpis', 'KPIs & Performance']].map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={tab === id}
                  onClick={() => setParameter('tab', id === 'jd' ? '' : id)}
                  className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition-all ${
                    tab === id
                      ? 'bg-[#2563EB] text-white shadow-xs'
                      : 'text-[#475569] hover:bg-[#F8FAFC] hover:text-[#0F172A]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          )}
          {!readOnlyPreview && !kpiOnly && (
            <Download path={`/employees/${employeeId}/document?cycleId=${encodeURIComponent(data.settings.id)}`} filename={`performance-${employeeId}.pdf`}>
              Export PDF
            </Download>
          )}
        </div>
      </header>
      {readOnlyPreview && <div role="status" className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-900">Previewing the {viewAs} view in read-only mode.</div>}
      <section aria-label="Employee details" className={`${panel} mb-5 flex flex-wrap items-center justify-between gap-4 p-4 sm:px-5`}>
        <div className="flex min-w-0 items-center gap-3.5">
          <PerformanceAvatar name={data.name} photoPath={data.photoPath} large />
          <div className="min-w-0">
            <h2 className="text-lg font-bold text-[#0F172A]">{data.name}</h2>
            <p className="text-xs text-[#64748B]">
              {[data.designation, data.department].filter(Boolean).join(' · ') || data.company}
              {data.employeeCode ? ` · ${data.employeeCode}` : ''}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-4">
          <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2">
            <p className="text-[10.5px] font-semibold uppercase tracking-wider text-[#64748B]">Reporting Manager</p>
            <p className="mt-0.5 text-xs font-bold text-[#0F172A]">{data.manager || 'Unassigned'}</p>
          </div>
          <div className="min-w-[240px]">
            <Field label="Performance Cycle">
              <select className={control} value={cycleId === 'annual' ? 'annual' : data.settings.id} onChange={event => setParameter('cycle', event.target.value === data.cycles[0]?.id ? '' : event.target.value)}>
                {(data.cycles || []).map(c => {
                  const lbl = cycleLabelFor(c, data.cycles?.[0]?.start || data.settings?.start)
                  return (
                    <option key={c.id} value={c.id}>
                      {lbl ? `${lbl} · ` : ''}{dayText(c.start)} – {dayText(c.end)}
                    </option>
                  )
                })}
                {(data.annualSummary || []).length > 1 && (
                  <option value="annual">
                    Annual {String(data.annualSummary[0]?.start || data.settings?.start || '').slice(0, 4)} (All Cycles)
                  </option>
                )}
              </select>
            </Field>
          </div>
        </div>
      </section>
      {error && <div className="mb-3"><LoadState error={error} retry={resource.retry} /></div>}
      {status && <p role="status" className="mb-3 flex items-center gap-1.5 text-sm text-emerald-700"><CheckCircleIcon className="size-4 shrink-0" />{status}</p>}
      {tab === 'kpis' && cycleId === 'annual' ? (
        <AnnualAppraisalView
          data={data}
          onOpenCycle={(id, reviewMode) => {
            const next = new URLSearchParams(query)
            if (id === data.cycles?.[0]?.id) next.delete('cycle')
            else next.set('cycle', id)
            if (reviewMode) next.set('review', '1')
            else next.delete('review')
            setQuery(next, { replace: true })
          }}
        />
      ) : tab === 'kpis' ? <PerformanceKpis key={data.settings.id} data={displayData} cycleLabel={cycleLabelFor(data.settings, data.cycles?.[0]?.start || data.settings?.start)} act={act} busy={busy} initialMode={query.get('review') === '1' ? 'review' : 'progress'} initialEditing={!readOnlyPreview && query.get('addKpi') === '1'} /> : (
        <section className={panel}>
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 p-4 sm:p-5">
            <div className="min-w-0">
              <h3 className="font-semibold text-gray-900">{version ? 'Current JD' : 'Job description'}</h3>
              {version && <p className="mt-0.5 text-xs text-gray-500">Updated {dayText(version.at)}</p>}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Status value={version ? 'PUBLISHED' : data.jd.draft ? 'DRAFT' : 'NOT_ASSIGNED'} label={version ? 'Current' : data.jd.draft ? 'Draft' : 'Not created'} />
              {displayData.editor && version && data.jd.draft && <span className="rounded-full bg-gray-100 px-2.5 py-1 text-xs text-gray-600">Draft — not applied</span>}
              {displayData.editor && version && <Button type="button" variant="secondary" onClick={() => { setEmailVersion(String(version.version)); setEmailOpen(true) }}>
                <EnvelopeIcon className="mr-1.5 size-4" aria-hidden="true" /> Email JD
              </Button>}
              {displayData.editor && <Button type="button" variant={version ? 'secondary' : 'primary'} onClick={() => setEditingJd(true)}>
                {data.jd.draft ? 'Edit draft' : version ? 'Edit JD' : 'Create JD'}
              </Button>}
              {displayData.editor && version && data.jd.draft && <Button type="button" variant="ghost" disabled={busy} onClick={() => setDiscardJdOpen(true)}>Discard changes</Button>}
            </div>
          </div>
          <JDView version={version} title={data.designation || 'Job description'} company={data.company} employee={data.name} department={data.department} />
          {(data.jd.versions || []).length > 1 && (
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
      <Modal
        open={editingJd && displayData.editor && !readOnlyPreview}
        onClose={() => { if (!busy) setEditingJd(false) }}
        variant="drawer"
        size="xl"
        title={data.jd.draft ? 'Edit JD draft' : version ? 'Edit JD' : 'Create JD'}
        subtitle={[data.name, data.designation, data.department].filter(Boolean).join(' · ')}
      >
        <div className="space-y-4">
          {error && <LoadState error={error} />}
          <JobDescriptionEditor
            key={`${data.revision}-${editingJd ? 'open' : 'closed'}`}
            employeeId={employeeId}
            publishLabel={version ? 'Update JD' : 'Save & Assign JD'}
            draftLabel="Save draft"
            fields={{ ...(data.jd.draft || version?.fields || {}), reportingTo: data.manager || '' }}
            managerId={data.managerId}
            managerName={data.manager}
            onManagerAssigned={manager => resource.setData({ ...data, ...manager })}
            onCancel={() => setEditingJd(false)}
            stickyActions
            busy={busy}
            onSave={async (fields, publish) => {
              if (publish && version) { setPublishJdFields(fields); return }
              if (await act(publish ? 'jd-publish' : 'jd-save', fields, publish ? 'JD assigned.' : 'Draft saved.')) setEditingJd(false)
            }}
          >
            <LibraryAssignment busy={busy} act={act} defaultRole={data.roleId} />
          </JobDescriptionEditor>
        </div>
      </Modal>
      <Modal open={discardJdOpen && !readOnlyPreview} onClose={() => {if (!busy) setDiscardJdOpen(false)}} title="Discard saved changes?" footer={<div className="flex justify-end gap-2"><Button variant="secondary" disabled={busy} onClick={() => setDiscardJdOpen(false)}>Keep changes</Button><Button disabled={busy} onClick={async () => {if (await act('jd-discard', {}, 'Saved changes discarded. The current JD is unchanged.')) {setDiscardJdOpen(false);setEditingJd(false)}}}>Discard changes</Button></div>}><p>Only the saved changes will be removed. The employee’s current JD and previous JDs will remain unchanged.</p></Modal>
      <Modal open={Boolean(publishJdFields) && !readOnlyPreview} onClose={() => {if (!busy) setPublishJdFields(null)}} title="Apply changes to this employee’s JD?" footer={<div className="flex justify-end gap-2"><Button variant="secondary" disabled={busy} onClick={() => setPublishJdFields(null)}>Continue editing</Button><Button disabled={busy} onClick={async () => {if(await act('jd-publish', publishJdFields, 'JD updated and shared with the employee.')) {setPublishJdFields(null);setEditingJd(false)}}}>Apply changes</Button></div>}><p>The employee will see the updated JD immediately. The previous JD will remain in Previous JDs.</p></Modal>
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

function AnnualAppraisalView({ data, onOpenCycle }) {
  const cycles = data.annualSummary || []
  const done = cycles.filter(c => c.reviewStatus === 'RELEASED')
  const avgRating = done.length
    ? (done.reduce((sum, c) => sum + Number(c.finalRating || 0), 0) / done.length).toFixed(1)
    : null
  const yearLabel = String(cycles[0]?.start || data.settings?.start || '').slice(0, 4)

  return (
    <section className={`${panel} space-y-5 p-4 sm:p-6`}>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 pb-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-base font-bold text-[#0F172A]">Annual Appraisal Summary {yearLabel}</h3>
            <span className="inline-flex items-center rounded-full bg-[#6854E8]/10 px-2.5 py-0.5 text-xs font-bold text-[#6854E8]">
              {done.length} / {cycles.length} cycles finalized
            </span>
          </div>
          <p className="mt-0.5 text-xs text-[#64748B]">
            Combined view of all review cycles for {data.name}
            {cycles[0]?.start && cycles[cycles.length - 1]?.end ? ` (${dayText(cycles[0].start)} – ${dayText(cycles[cycles.length - 1].end)})` : ''}.
          </p>
        </div>
        {avgRating && (
          <div className="rounded-xl border border-[#BBF7D0] bg-[#DCFCE7] px-4 py-2 text-right">
            <p className="text-[10.5px] font-bold uppercase tracking-wider text-[#15803D]">Combined Average Rating</p>
            <p className="text-lg font-extrabold text-[#15803D] tabular-nums">{avgRating} / 3</p>
          </div>
        )}
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {cycles.map(c => {
          const isReleased = c.reviewStatus === 'RELEASED'
          const isCurrent = c.state === 'CURRENT'
          return (
            <div key={c.id} className="flex flex-col justify-between gap-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC]/60 p-4">
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="text-sm font-bold text-[#0F172A]">{c.shortLabel}</span>
                    <span className="ml-2 text-xs text-[#64748B]">{dayText(c.start)} – {dayText(c.end)}</span>
                  </div>
                  <span className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                    isReleased
                      ? (c.cycleOutcome === 'FAILED' ? 'bg-[#FEE2E2] text-[#B91C1C]' : 'bg-[#DCFCE7] text-[#15803D]')
                      : isCurrent
                        ? 'bg-[#EDE9FE] text-[#6854E8]'
                        : 'bg-[#F1F5F9] text-[#64748B]'
                  }`}>
                    {isReleased
                      ? (c.cycleOutcome === 'FAILED' ? 'Failed' : 'Completed')
                      : isCurrent
                        ? 'Current cycle'
                        : c.reviewStatus === 'SUBMITTED'
                          ? 'Pending HR'
                          : 'Upcoming'}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-3 text-xs text-[#334155]">
                  <span>KPIs: <strong>{c.kpiCount || 0}</strong></span>
                  <span>Progress: <strong className="text-[#6854E8] tabular-nums">{c.avgPct || 0}%</strong></span>
                  {isReleased && c.finalRating > 0 && (
                    <span className={`inline-flex rounded-full bg-white px-2.5 py-0.5 font-bold ring-1 ${
                      c.cycleOutcome === 'FAILED'
                        ? 'text-[#B91C1C] ring-[#FECACA]'
                        : 'text-[#15803D] ring-[#BBF7D0]'
                    }`}>
                      Result: {c.ratingLabel || `${c.finalRating}/3`} ({c.finalRating}/3)
                    </span>
                  )}
                  {c.carryForwardCount > 0 && (
                    <span className="inline-flex rounded-full bg-amber-50 px-2.5 py-0.5 font-semibold text-amber-800 ring-1 ring-amber-200">
                      {c.carryForwardCount} carried forward
                    </span>
                  )}
                </div>

                <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#E2E8F0]">
                  <div className="h-full rounded-full bg-[#6854E8]" style={{ width: `${c.avgPct || 0}%` }} />
                </div>

                {c.managerSummary && (
                  <p className="rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-xs leading-relaxed text-[#334155]">
                    <span className="font-semibold text-[#0F172A]">Manager summary: </span>
                    {c.managerSummary}
                  </p>
                )}
              </div>

              {c.hasStoredCycle && (
                <div className="flex justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => onOpenCycle(c.id, false)}
                    className="rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-semibold text-[#334155] hover:border-[#6854E8] hover:text-[#6854E8]"
                  >
                    Open {c.shortLabel} KPIs
                  </button>
                  {isReleased && (
                    <button
                      type="button"
                      onClick={() => onOpenCycle(c.id, true)}
                      className="rounded-lg bg-[#6854E8] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#5743D6]"
                    >
                      View {c.shortLabel} results →
                    </button>
                  )}
                </div>
              )}
            </div>
          )
        })}
      </div>
    </section>
  )
}
