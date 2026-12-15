import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, Navigate, useSearchParams } from 'react-router-dom'
import toast from 'react-hot-toast'
import {
  Clock,
  CheckCircle2,
  UserCheck,
  Search,
  RefreshCw,
  CheckSquare,
} from 'lucide-react'
import api from '../../services/api'
import Button from '../../components/common/Button'
import Modal from '../../components/common/Modal'
import {
  apiError,
  BackToPerformance,
  base,
  control,
  dayText,
  Field,
  KpisTabs,
  LoadState,
  panel,
  PerformanceAvatar,
  Status,
  usePerformance,
} from './SmartPerformanceUi'
import { performancePeople, kpiTargetLabels } from './performance-workspace'

export default function PerformanceApprovals() {
  const resource = usePerformance('/approvals')
  const { data } = resource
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
  const operation = useRef(false)
  const mounted = useRef(true)
  const openedTarget = useRef('')

  useEffect(() => { mounted.current = true; return () => { mounted.current = false } }, [])
  const requests = viewAs === 'Employee' ? [] : performancePeople(data?.requests, viewAs)
  const pending = requests.filter(row => row.status === 'SUBMITTED')
  const mine = pending.filter(row => viewAs === 'Manager' ? row.submittedRole === 'HR' : row.canApprove)
  const history = requests.filter(row => row.status !== 'SUBMITTED')
  const departments = [...new Set(requests.map(row => row.department).filter(Boolean))].sort()
  const periods = useMemo(() => [...new Map(requests.map(row => [row.cycleId, row.period])).entries()], [data, viewAs])

  useEffect(() => {
    setSelected(null); setComment(''); setError(''); setStale(false); setDepartment(''); setCycle(''); openedTarget.current = ''
  }, [viewAs])

  const open = (request, mode = 'view') => {
    if (operation.current) return
    setSelected({ request, mode }); setComment(''); setError(''); setStale(false)
  }

  const target = params.get('employee')
  const targetCycle = params.get('cycle')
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
    } finally {
      operation.current = false
      if (mounted.current) setBusy(false)
    }
  }

  if (!data) return <LoadState {...resource} />
  if (!data.editor && data.selfId) {
    return <Navigate replace to={`/performance/employees/${data.selfId}?section=kpis&tab=kpis`} />
  }

  const source = tab === 'mine' ? mine : tab === 'history' ? history : pending
  const visible = source.filter(row =>
    (!department || row.department === department) &&
    (!cycle || row.cycleId === cycle) &&
    `${row.name} ${row.employeeCode || ''} ${row.department} ${row.submittedByName} ${row.approver}`.toLowerCase().includes(search.trim().toLowerCase()),
  )

  const request = requests.some(row => row.employeeId === selected?.request.employeeId && row.cycleId === selected?.request.cycleId) ? selected?.request : null
  const canDecide = Boolean(request?.canApprove && !readOnly && !stale)
  const targetMissing = target && !requests.some(row => String(row.employeeId) === target && (!targetCycle || row.cycleId === targetCycle))

  if (viewAs === 'Employee') {
    return (
      <div className="space-y-5">
        <KpisTabs editor={data.editor} />
        <p role="status" className={`${panel} p-6 text-sm text-[#64748B]`}>
          Employee view does not include KPI approval requests for other employees.
        </p>
        <Link className="text-xs font-semibold text-[#2563EB] hover:underline" to="/performance/kpis?viewAs=Employee">
          View my KPIs →
        </Link>
      </div>
    )
  }

  const summaryCards = [
    {
      key: 'pending',
      label: 'Pending Requests',
      value: pending.length,
      hint: 'All submitted KPI plans',
      Icon: Clock,
      iconBg: 'bg-amber-50 text-amber-600',
      activeRing: 'border-amber-400 bg-amber-50/40 ring-2 ring-amber-200',
    },
    {
      key: 'mine',
      label: 'Awaiting Your Decision',
      value: mine.length,
      hint: 'Ready for your approval',
      Icon: UserCheck,
      iconBg: 'bg-[#EFF6FF] text-[#2563EB]',
      activeRing: 'border-[#60A5FA] bg-[#EFF6FF]/40 ring-2 ring-[#BFDBFE]',
    },
    {
      key: 'history',
      label: 'Completed / Returned',
      value: history.length,
      hint: 'Previously reviewed plans',
      Icon: CheckCircle2,
      iconBg: 'bg-emerald-50 text-emerald-600',
      activeRing: 'border-emerald-400 bg-emerald-50/40 ring-2 ring-emerald-200',
    },
  ]

  return (
    <div className="space-y-5">
      {/* Executive Header — matching /documents/hub */}
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <BackToPerformance />
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#2563EB]">
              Performance / KPI Approvals
            </p>
          </div>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-[#0F172A] sm:text-[26px]">
            KPI Approvals
          </h1>
          <p className="mt-1 text-xs text-[#64748B]">
            {data.company} · Review and approve submitted KPI targets before progress tracking begins.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <KpisTabs editor={data.editor} inline />
        </div>
      </header>

      {readOnly && (
        <p role="status" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-900">
          Read-only preview. Switch back to HR view to approve or request changes.
        </p>
      )}
      {targetMissing && (
        <p role="status" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-900">
          This notification has no visible KPI approval request in the selected company.
        </p>
      )}

      {/* 3 Clickable KPI Cards (also act as Pending / Mine / History switcher!) */}
      <section className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
        {summaryCards.map(({ key, label, value, hint, Icon, iconBg, activeRing }) => {
          const active = tab === key
          return (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`${panel} flex flex-col justify-between p-4 text-left transition-all hover:-translate-y-0.5 hover:border-[#93C5FD] hover:shadow-[0_6px_18px_rgba(37,99,235,0.08)] ${
                active ? activeRing : ''
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className={`flex h-9 w-9 items-center justify-center rounded-xl ${iconBg}`}>
                  <Icon className="h-[18px] w-[18px]" strokeWidth={2} />
                </span>
                {active && (
                  <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-bold uppercase text-[#1D4ED8] ring-1 ring-[#BFDBFE]">
                    Viewing
                  </span>
                )}
              </div>
              <div className="mt-3">
                <p className="text-xs font-medium text-[#64748B]">{label}</p>
                <p className="mt-0.5 text-2xl font-bold text-[#0F172A] tabular-nums">{value}</p>
                <p className="mt-1 text-[11.5px] text-[#64748B]">{hint}</p>
              </div>
            </button>
          )
        })}
      </section>

      {/* Unified Approvals Table Card */}
      <section className={`${panel} overflow-hidden`}>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#F1F5F9] px-5 py-4">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#94A3B8]" />
              <input
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder="Search employee, submitter…"
                className="w-full rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] py-2 pl-9 pr-3 text-xs font-medium text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#2563EB] focus:bg-white focus:outline-none"
              />
            </div>
            <select
              value={department}
              onChange={e => setDepartment(e.target.value)}
              aria-label="Department"
              className="rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-semibold text-[#334155] focus:border-[#2563EB] focus:outline-none"
            >
              <option value="">All departments</option>
              {departments.map(name => <option key={name} value={name}>{name}</option>)}
            </select>
            <select
              value={cycle}
              onChange={e => setCycle(e.target.value)}
              aria-label="Cycle"
              className="rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-semibold text-[#334155] focus:border-[#2563EB] focus:outline-none"
            >
              <option value="">All cycles</option>
              {periods.map(([id, period]) => <option key={id} value={id}>{dayText(period.start)} – {dayText(period.end)}</option>)}
            </select>
            {(search || department || cycle) && (
              <button
                type="button"
                onClick={() => { setSearch(''); setDepartment(''); setCycle('') }}
                className="rounded-full bg-[#EFF6FF] px-3 py-1 text-xs font-semibold text-[#1D4ED8] hover:bg-[#DBEAFE]"
              >
                Clear filter
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={resource.retry}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-semibold text-[#334155] hover:border-[#93C5FD] hover:text-[#1D4ED8]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${resource.loading ? 'animate-spin text-[#2563EB]' : ''}`} />
            Refresh
          </button>
        </div>

        {visible.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#EFF6FF] text-[#2563EB]">
              <CheckSquare className="h-6 w-6" />
            </div>
            <h3 className="mt-3 text-base font-semibold text-[#0F172A]">
              {tab === 'mine' ? 'No KPI plans awaiting your decision' : tab === 'history' ? 'No approval history yet' : 'No pending KPI approvals'}
            </h3>
            <p className="mt-1 text-xs text-[#64748B]">
              Submitted KPI plans appear here for reporting manager or HR approval.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full whitespace-nowrap text-left text-sm">
              <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11.5px] font-semibold uppercase tracking-wider text-[#64748B]">
                <tr>
                  <th className="px-5 py-3">Employee</th>
                  <th className="px-4 py-3">Cycle &amp; Status</th>
                  <th className="px-4 py-3">Submitted By</th>
                  <th className="px-4 py-3">Approver</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9]">
                {visible.map(row => (
                  <tr key={`${row.employeeId}:${row.cycleId}`} className="transition-colors hover:bg-[#F8FAFC]">
                    <td className="px-5 py-3">
                      <div className="flex items-center gap-3">
                        <PerformanceAvatar name={row.name} photoPath={row.photoPath} />
                        <div>
                          <p className="font-semibold text-[#0F172A]">{row.name}</p>
                          <p className="text-xs text-[#64748B]">{row.designation} · {row.department || 'No department'}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <p className="text-xs font-medium text-[#334155]">{dayText(row.period.start)} – {dayText(row.period.end)}</p>
                      <div className="mt-1">
                        <Status value={row.status} label={kpiTargetLabels[row.status]} />
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <p className="text-xs font-semibold text-[#0F172A]">{row.submittedByName}</p>
                      <p className="text-[11.5px] text-[#64748B]">
                        {row.submittedRole === 'MANAGER' ? 'Reporting manager' : row.submittedRole === 'HR' ? 'HR / admin' : 'Submitted'} · {dayText(row.submittedAt)}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="text-xs font-semibold text-[#334155]">{row.status === 'SUBMITTED' ? row.approver : 'Decision recorded'}</p>
                      <p className="max-w-xs truncate text-[11.5px] text-[#64748B]">{row.decisionHint}</p>
                    </td>
                    <td className="px-5 py-3 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => open(row)}
                          className="rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#334155] hover:border-[#93C5FD] hover:bg-[#EFF6FF] hover:text-[#1D4ED8]"
                        >
                          View KPIs
                        </button>
                        {row.canApprove && !readOnly && (
                          <>
                            <button
                              type="button"
                              onClick={() => open(row, 'approve')}
                              className="rounded-lg bg-[#2563EB] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#1D4ED8]"
                            >
                              Approve
                            </button>
                            <button
                              type="button"
                              onClick={() => open(row, 'changes')}
                              className="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100"
                            >
                              Return
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <Modal
        open={Boolean(request)}
        panelClassName="performance-kpi-dialog"
        size="xl"
        title={selected?.mode === 'changes' ? 'Request KPI Changes' : selected?.mode === 'approve' ? 'Approve KPI Targets' : 'Review KPI Targets'}
        onClose={() => { if (!busy) setSelected(null) }}
        footer={
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="secondary" disabled={busy} onClick={() => setSelected(null)}>Close</Button>
            {canDecide && (
              <>
                <Button
                  variant="secondary"
                  disabled={busy}
                  onClick={() => setSelected(current => ({ ...current, mode: current.mode === 'changes' ? 'view' : 'changes' }))}
                >
                  {selected.mode === 'changes' ? 'Back to Review' : 'Request Changes'}
                </Button>
                {selected.mode === 'changes' ? (
                  <Button loading={busy} disabled={busy || !comment.trim()} onClick={() => decide('changes')}>
                    Send Change Request
                  </Button>
                ) : (
                  <Button loading={busy} disabled={busy} onClick={() => decide('approve')}>
                    Approve Targets
                  </Button>
                )}
              </>
            )}
          </div>
        }
      >
        {request && (
          <div className="space-y-4">
            <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4">
              <h3 className="text-sm font-bold text-[#0F172A]">{request.name} · {request.designation}</h3>
              <p className="mt-0.5 text-xs text-[#64748B]">{request.department} · {dayText(request.period.start)} – {dayText(request.period.end)}</p>
              <p className="mt-2 text-xs text-[#334155]">Submitted by <strong>{request.submittedByName}</strong>. {request.decisionHint}</p>
            </div>
            {request.revisionPlan && (
              <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs font-medium text-amber-900">
                Proposed revision of approved KPI v{request.activeVersion}. Current targets remain active until approved.
              </p>
            )}
            <div className="overflow-x-auto rounded-xl border border-[#E2E8F0]">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] font-semibold uppercase text-[#64748B]">
                  <tr>
                    <th className="px-4 py-2.5">KPI</th>
                    <th className="px-4 py-2.5">Target / Measure</th>
                    <th className="px-4 py-2.5">Schedule</th>
                    {request.custom && <th className="px-4 py-2.5">Weight</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F5F9]">
                  {request.items.map((item, index) => (
                    <tr key={item.id || index}>
                      <td className="px-4 py-3 align-top font-semibold text-[#0F172A]">{item.description}</td>
                      <td className="whitespace-pre-wrap px-4 py-3 align-top text-[#334155]">{item.target}</td>
                      <td className="whitespace-nowrap px-4 py-3 align-top text-[#64748B]">
                        {dayText(item.startDate || request.period.start)} – {dayText(item.deadline || request.period.end)}
                      </td>
                      {request.custom && <td className="px-4 py-3 align-top font-semibold text-[#0F172A]">{item.weight}%</td>}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {selected.mode === 'changes' && canDecide && (
              <Field label="What needs to change? *">
                <textarea
                  className={control}
                  rows={3}
                  maxLength={3000}
                  value={comment}
                  onChange={event => setComment(event.target.value)}
                  placeholder="Explain the changes required before approval…"
                />
              </Field>
            )}
            {!request.canApprove && (
              <p className="rounded-xl border border-[#BFDBFE] bg-[#EFF6FF] p-3 text-xs text-[#1E3A8A]">
                {request.decisionHint}
              </p>
            )}
            {request.approvalEvents.length > 0 && (
              <details className="rounded-xl border border-[#E2E8F0] p-3">
                <summary className="cursor-pointer text-xs font-semibold text-[#334155]">Approval history</summary>
                <ol className="mt-2.5 space-y-2">
                  {request.approvalEvents.map((event, index) => (
                    <li key={index} className="text-xs text-[#334155]">
                      <Status value={event.action} /> <span className="ml-1 font-semibold">{event.actorName}</span> · {dayText(event.at)}
                      {event.comment && <p className="mt-1 whitespace-pre-wrap text-[#64748B]">{event.comment}</p>}
                    </li>
                  ))}
                </ol>
              </details>
            )}
            {error && <p role="alert" className="text-xs font-medium text-rose-700">{error}</p>}
            {stale && <Button variant="secondary" onClick={() => { setSelected(null); resource.retry() }}>Reload Requests</Button>}
            <Link
              aria-disabled={busy}
              onClick={event => { if (busy) event.preventDefault() }}
              className="inline-block text-xs font-semibold text-[#2563EB] hover:underline"
              to={`/performance/employees/${request.employeeId}?section=kpis&tab=kpis&cycle=${encodeURIComponent(request.cycleId)}`}
            >
              Open full employee KPI record →
            </Link>
          </div>
        )}
      </Modal>
    </div>
  )
}
