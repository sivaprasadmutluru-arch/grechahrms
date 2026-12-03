import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import toast from 'react-hot-toast'
import api from '../../services/api'
import Button from '../../components/common/Button'
import Modal from '../../components/common/Modal'
import PageHeader from '../../components/common/PageHeader'
import { apiError, base, control, dayText, Empty, Field, LoadState, panel, PerformanceAvatar, PerformanceNav, Status, usePerformance } from './SmartPerformanceUi'
import { performancePeople, kpiTargetLabels } from './performance-workspace'

export default function PerformanceApprovals() {
  const resource = usePerformance('/approvals'), { data } = resource
  const [params] = useSearchParams()
  const viewAs = params.get('viewAs') || 'HR'
  const readOnly = viewAs !== 'HR'
  const [tab, setTab] = useState('pending')
  const [search, setSearch] = useState('')
  const [department, setDepartment] = useState('')
  const [cycle, setCycle] = useState('')
  const [selected, setSelected] = useState(null)
  const [comment, setComment] = useState('')
  const [error, setError] = useState('')
  const [stale, setStale] = useState(false)
  const [busy, setBusy] = useState(false)
  const operation = useRef(false), mounted = useRef(true), openedTarget = useRef('')
  useEffect(() => { mounted.current = true; return () => { mounted.current = false } }, [])
  const requests = viewAs === 'Employee' ? [] : performancePeople(data?.requests, viewAs)
  const pending = requests.filter(row => row.status === 'SUBMITTED')
  const mine = pending.filter(row => viewAs === 'Manager' ? row.submittedRole === 'HR' : row.canApprove)
  const history = requests.filter(row => row.status !== 'SUBMITTED')
  const departments = [...new Set(requests.map(row => row.department).filter(Boolean))].sort()
  const periods = useMemo(() => [...new Map(requests.map(row => [row.cycleId, row.period])).entries()], [data, viewAs])
  useEffect(() => { setSelected(null); setComment(''); setError(''); setStale(false); setDepartment(''); setCycle(''); openedTarget.current = '' }, [viewAs])

  const open = (request, mode = 'view') => {
    if (operation.current) return
    setSelected({ request, mode }); setComment(''); setError(''); setStale(false)
  }
  const target = params.get('employee'), targetCycle = params.get('cycle')
  useEffect(() => {
    if (!data || !target) return
    const key = `${viewAs}:${target}:${targetCycle || ''}`
    if (openedTarget.current === key) return
    openedTarget.current = key
    const matches = requests.filter(row => String(row.employeeId) === target && (!targetCycle || row.cycleId === targetCycle))
    const match = matches.find(row => row.status === 'SUBMITTED' && row.cycleId === data.settings.id)
      || matches.find(row => row.status === 'SUBMITTED') || matches[0]
    if (match) open(match)
  }, [data, target, targetCycle, viewAs])

  async function decide(action) {
    if (!selected || operation.current || readOnly || stale || !selected.request.canApprove) return
    if (action === 'changes' && !comment.trim()) return
    operation.current = true; setBusy(true); setError('')
    const request = selected.request
    try {
      await api.post(`${base}/employees/${request.employeeId}/${action === 'approve' ? 'kpi-approve' : 'kpi-request-changes'}`, {
        revision: request.revision,
        values: { cycleId: request.cycleId, ...(action === 'changes' ? { comment: comment.trim() } : {}) },
      })
      if (!mounted.current) return
      setSelected(null)
      toast.success(action === 'approve' ? 'KPI targets agreed.' : 'KPI changes requested.')
      resource.retry()
    } catch (failure) {
      if (!mounted.current) return
      setError(apiError(failure, 'Could not save this decision. Refresh the request before trying again.'))
      if ([403, 409].includes(failure.response?.status)) setStale(true)
    } finally { operation.current = false; if (mounted.current) setBusy(false) }
  }

  if (!data) return <><PageHeader title="Approvals"/><LoadState {...resource}/></>
  const source = tab === 'mine' ? mine : tab === 'history' ? history : pending
  const visible = source.filter(row => (!department || row.department === department) && (!cycle || row.cycleId === cycle)
    && `${row.name} ${row.employeeCode || ''} ${row.department} ${row.submittedByName} ${row.approver}`.toLowerCase().includes(search.trim().toLowerCase()))
  const request = requests.some(row => row.employeeId === selected?.request.employeeId && row.cycleId === selected?.request.cycleId) ? selected?.request : null
  const canDecide = Boolean(request?.canApprove && !readOnly && !stale)
  const targetMissing = target && !requests.some(row => String(row.employeeId) === target && (!targetCycle || row.cycleId === targetCycle))

  if (viewAs === 'Employee') return <div className="space-y-4"><PerformanceNav editor={data.editor} hr={data.hr}/><PageHeader title="My performance"/><p role="status" className={`${panel} p-5 text-sm text-gray-600`}>Employee preview does not include approval requests for other employees. View your own JD and KPIs instead. This preview is read-only.</p><Link className="text-sm font-semibold text-indigo-700" to="/performance/reviews?viewAs=Employee">View my KPIs →</Link></div>

  return <div className="space-y-4">
    <PerformanceNav editor={data.editor} hr={data.hr}/>
    <PageHeader title="KPI target agreement" subtitle={`${data.company} · Agree the targets before tracking performance. This is not approval of performance-review results.`}
      actions={<Button variant="secondary" onClick={resource.retry}>Refresh requests</Button>}/>
    <div className="rounded-lg border border-indigo-100 bg-indigo-50 p-3 text-sm text-indigo-950">Target agreement happens before performance is reviewed. HR submits targets → reporting manager agrees. Manager submits targets → a different HR/admin agrees. After the manager completes the performance review, HR approves the results.</div>
    {readOnly && <p role="status" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">Read-only preview. Switch View as back to HR to act with your account’s existing permissions.</p>}
    {targetMissing && <p role="status" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">This notification has no visible KPI approval request in the selected company. It may be outside your access or no longer available. No approval action has been taken.</p>}
    <div className="kpi-metrics kpi-approval-metrics grid grid-cols-3 gap-3">{[['Pending requests',pending.length],['Awaiting your decision',mine.length],['Completed / returned',history.length]].map(([label,count]) => <div key={label} className={`${panel} p-4`}><p className="text-2xl font-semibold">{count}</p><p className="text-xs text-gray-500">{label}</p></div>)}</div>
    <section className={`${panel} kpi-list-panel overflow-hidden`}>
      <div className="flex flex-wrap gap-2 border-b border-gray-100 p-3" aria-label="Approval views">{[['pending',`Pending (${pending.length})`],['mine',`My target agreements (${mine.length})`],['history',`History (${history.length})`]].map(([key,label]) => <Button key={key} variant={tab === key ? 'primary' : 'secondary'} aria-pressed={tab === key} onClick={() => setTab(key)}>{label}</Button>)}</div>
      <div className="kpi-list-filters grid gap-3 border-b border-gray-100 p-3 sm:grid-cols-[2fr_1fr_1fr]">
        <Field label="Search requests"><input className={control} placeholder="Employee, department, submitter or approver" value={search} onChange={event => setSearch(event.target.value)}/></Field>
        <Field label="Department"><select className={control} value={department} onChange={event => setDepartment(event.target.value)}><option value="">All departments</option>{departments.map(name => <option key={name}>{name}</option>)}</select></Field>
        <Field label="Cycle"><select className={control} value={cycle} onChange={event => setCycle(event.target.value)}><option value="">All cycles</option>{periods.map(([id,period]) => <option key={id} value={id}>{dayText(period.start)} – {dayText(period.end)}</option>)}</select></Field>
      </div>
      {visible.length ? <div className="overflow-x-auto"><table className="kpi-employee-table kpi-approval-table w-full text-left text-sm"><thead><tr>{['Employee','Cycle','Submitted by','Awaiting / status','Actions'].map(label => <th className="p-3" key={label}>{label}</th>)}</tr></thead><tbody>{visible.map(row => <tr key={`${row.employeeId}:${row.cycleId}`}>
        <td className="p-3"><div className="flex items-center gap-2"><PerformanceAvatar name={row.name} photoPath={row.photoPath}/><div><p className="font-semibold">{row.name}</p><p className="text-xs text-gray-500">{row.designation} · {row.department || 'No department'}</p></div></div></td>
        <td className="p-3"><p className="mb-1 text-xs text-gray-500 md:hidden">Cycle</p><p>{dayText(row.period.start)} – {dayText(row.period.end)}</p><Status value={row.status} label={kpiTargetLabels[row.status]}/></td>
        <td className="p-3"><p className="mb-1 text-xs text-gray-500 md:hidden">Submitted by</p><p className="font-medium">{row.submittedByName}</p><p className="text-xs text-gray-500">{row.submittedRole === 'MANAGER' ? 'Reporting manager' : row.submittedRole === 'HR' ? 'HR / admin' : 'Not recorded'} · {dayText(row.submittedAt)}</p></td>
        <td className="p-3"><p className="mb-1 text-xs text-gray-500 md:hidden">Awaiting / status</p><p className="font-medium">{row.status === 'SUBMITTED' ? row.approver : 'Decision recorded'}</p><p className="text-xs text-gray-500">{row.decisionHint}</p></td>
        <td className="p-3"><div className="flex flex-wrap gap-2"><Button size="sm" variant="secondary" onClick={() => open(row)}>View KPIs</Button>{row.canApprove && !readOnly && <><Button size="sm" onClick={() => open(row,'approve')}>Agree targets</Button><Button size="sm" variant="secondary" onClick={() => open(row,'changes')}>Request changes</Button></>}</div></td>
      </tr>)}</tbody></table></div> : <Empty>{tab === 'mine' ? 'No KPI plans are awaiting your decision. Pending shows requests assigned to other approvers in your accessible team/company.' : tab === 'history' ? 'No completed or returned KPI requests match these filters.' : 'No pending KPI requests match these filters.'}</Empty>}
    </section>
    <Modal open={Boolean(request)} panelClassName="performance-kpi-dialog" size="xl" title={selected?.mode === 'changes' ? 'Request KPI changes' : selected?.mode === 'approve' ? 'Agree KPI targets' : 'Review KPI targets'} onClose={() => { if (!busy) setSelected(null) }}
      footer={<div className="flex flex-wrap justify-end gap-2"><Button variant="secondary" disabled={busy} onClick={() => setSelected(null)}>Close</Button>{canDecide && <><Button variant="secondary" disabled={busy} onClick={() => setSelected(current => ({...current,mode:current.mode === 'changes' ? 'view' : 'changes'}))}>{selected.mode === 'changes' ? 'Back to review' : 'Request changes'}</Button>{selected.mode === 'changes' ? <Button loading={busy} disabled={busy || !comment.trim()} onClick={() => decide('changes')}>Send change request</Button> : <Button loading={busy} disabled={busy} onClick={() => decide('approve')}>Agree targets</Button>}</>}</div>}>
      {request && <div className="space-y-4"><div><h3 className="font-semibold">{request.name} · {request.designation}</h3><p className="text-sm text-gray-500">{request.department} · {dayText(request.period.start)} – {dayText(request.period.end)}</p><p className="mt-2 text-sm">Submitted by {request.submittedByName}. {request.decisionHint}</p></div>
        {request.revisionPlan && <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">Proposed revision of approved KPI v{request.activeVersion}. The current approved plan stays active until this revision is approved.</p>}
        <section aria-label="KPI schedule for approval" className="space-y-2 rounded-lg border border-gray-200 p-3"><h4 className="font-semibold">KPI dates and deadline changes</h4>{request.items.map((item,index) => <div key={item.id || index} className="text-sm"><p className="font-medium">{item.description}</p><p>Start: {dayText(item.startDate || request.period.start)} · Deadline: {dayText(item.deadline || request.period.end)}</p>{item.previousDeadline && <p className="text-amber-900">Extension from {dayText(item.previousDeadline)} · Reason: {item.extensionReason}</p>}</div>)}</section>
        <div className="overflow-x-auto rounded-lg border border-gray-200"><table className="w-full text-left text-sm"><thead className="bg-gray-50"><tr><th className="p-3">KPI</th><th className="p-3">Target / measure</th>{request.custom && <th className="p-3">Weight</th>}</tr></thead><tbody>{request.items.map((item,index) => <tr key={item.id || index} className="border-t border-gray-100"><td className="p-3 align-top font-medium">{item.description}</td><td className="whitespace-pre-wrap p-3 align-top">{item.target}</td>{request.custom && <td className="p-3 align-top">{item.weight}%</td>}</tr>)}</tbody></table></div>
        {selected.mode === 'changes' && canDecide && <Field label="What needs to change? *"><textarea className={control} rows={4} maxLength={3000} value={comment} onChange={event => setComment(event.target.value)} placeholder="Explain the changes required before approval."/></Field>}
        {!request.canApprove && <p className="rounded-lg bg-indigo-50 p-3 text-sm text-indigo-900">{request.decisionHint} Viewing a request does not grant approval permission.</p>}
        {request.approvalEvents.length > 0 && <details className="rounded-lg border border-gray-100 p-3"><summary className="cursor-pointer font-medium">Approval history</summary><ol className="mt-3 space-y-2">{request.approvalEvents.map((event,index) => <li key={index} className="text-sm"><Status value={event.action}/> {event.actorName} · {dayText(event.at)}{event.comment && <p className="mt-1 whitespace-pre-wrap text-gray-600">{event.comment}</p>}</li>)}</ol></details>}
        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}{stale && <Button variant="secondary" onClick={() => {setSelected(null);resource.retry()}}>Reload requests</Button>}
        <Link aria-disabled={busy} onClick={event => { if (busy) event.preventDefault() }} className="inline-block text-sm font-semibold text-indigo-700 underline" to={`/performance/employees/${request.employeeId}?section=kpis&tab=kpis&cycle=${encodeURIComponent(request.cycleId)}`}>Open employee KPI record</Link>
      </div>}
    </Modal>
  </div>
}
