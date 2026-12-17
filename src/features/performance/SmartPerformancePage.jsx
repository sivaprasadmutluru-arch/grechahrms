import { useState } from 'react'
import { Link, Navigate, useLocation, useParams, useSearchParams } from 'react-router-dom'
import {
  Users,
  CheckCircle2,
  Clock,
  AlertTriangle,
  CalendarDays,
  Search,
  RefreshCw,
  ArrowRight,
  Award,
  ClipboardCheck,
  Target,
  LayoutGrid,
  BookOpen,
  Settings,
} from 'lucide-react'
import PageHeader from '../../components/common/PageHeader'
import useAuth from '../../hooks/useAuth'
import {
  BackToPerformance,
  dayText,
  Download,
  Empty,
  jdFields,
  KpisTabs,
  LoadState,
  panel,
  PerformanceAvatar,
  Status,
  usePerformance,
} from './SmartPerformanceUi'
import { PerformanceCreateJd, PerformanceOnboarding, PerformanceSettings } from './SmartPerformanceLibrary'
import PerformanceRecord from './SmartPerformanceRecord'
import PerformanceHome from './PerformanceHome'
import {
  performancePeople,
  performanceReviewState,
  performanceReviewLabels,
  kpiTargetLabels,
} from './performance-workspace'
import {
  PerformanceJdLibrary,
  PerformanceJdDocument,
  PerformanceJdVersions,
  PerformanceJdAssignments,
} from './PerformanceJdWorkspace'
import './performance-kpis.css'

const filterOptions = {
  kpi: [
    ['APPROVED', 'Active KPIs'],
    ['DRAFT', 'Draft'],
    ['NOT_ASSIGNED', 'Not set'],
  ],
  due: [['overdue', 'Overdue updates'], ['review', 'Review due']],
  review: Object.entries(performanceReviewLabels),
}

export default function SmartPerformancePage({ screen = 'overview' }) {
  const { effectiveCompanyId, hasRole } = useAuth()
  const [searchParams] = useSearchParams()
  const location = useLocation()
  const canManage = hasRole('PLATFORM_SUPER_ADMIN', 'SUPER_ADMIN', 'ENTERPRISE_ADMIN', 'COMPANY_ADMIN', 'BRANCH_ADMIN', 'HR_MANAGER', 'DEPARTMENT_MANAGER', 'MANAGER')
  const isHr = hasRole('PLATFORM_SUPER_ADMIN', 'SUPER_ADMIN', 'ENTERPRISE_ADMIN', 'COMPANY_ADMIN', 'BRANCH_ADMIN', 'HR_MANAGER')
  const kpiView = screen === 'kpis' || screen === 'reviews' || screen === 'approvals' || (screen === 'record' && (searchParams.get('section') === 'kpis' || searchParams.get('tab') === 'kpis'))
  const navItems = [
    { id: 'overview', label: 'Overview', to: '/performance', Icon: LayoutGrid, active: screen === 'overview' },
    { id: 'kpis', label: 'KPIs', to: '/performance/kpis', Icon: Target, active: screen === 'kpis' },
    { id: 'reviews', label: 'Reviews', to: '/performance/reviews', Icon: ClipboardCheck, active: screen === 'reviews' },
    ...(canManage ? [{ id: 'library', label: 'JD Library', to: '/performance/library', Icon: BookOpen, active: screen.startsWith('library') || screen === 'assignments' || screen === 'onboarding' }] : []),
    ...(isHr ? [{ id: 'settings', label: 'Settings', to: '/performance/settings', Icon: Settings, active: screen === 'settings' }] : []),
  ]
  return (
    <div className={`mx-auto max-w-[1440px] ${kpiView ? 'performance-kpis-view' : ''}`} key={effectiveCompanyId ?? 'no-company'}>
      {canManage && (
        <nav aria-label="Performance workspace" className="mb-5 flex items-center justify-between gap-4 border-b border-[#E2E8F0]">
          <div className="flex items-center gap-1 overflow-x-auto">
            {navItems.map(({ id, label, to, Icon, active }) => (
              <Link
                key={id}
                to={to}
                className={`inline-flex shrink-0 items-center gap-2 border-b-2 px-3.5 py-2.5 text-xs font-semibold transition-colors ${
                  active
                    ? 'border-[#6854E8] text-[#6854E8]'
                    : 'border-transparent text-[#64748B] hover:border-[#CBD5E1] hover:text-[#0F172A]'
                }`}
              >
                <Icon className="size-3.5" aria-hidden="true" />
                <span>{label}</span>
              </Link>
            ))}
          </div>
          {screen === 'record' && location.pathname !== '/performance' && (
            <Link
              to="/performance"
              className="hidden shrink-0 items-center gap-1 text-xs font-semibold text-[#64748B] hover:text-[#6854E8] sm:inline-flex"
            >
              ← Back to Overview
            </Link>
          )}
        </nav>
      )}
      {screen === 'overview' && <PerformanceHome />}
      {screen === 'kpis' && <KpisOverview />}
      {screen === 'reviews' && <ReviewsOverview />}
      {screen === 'approvals' && <Navigate replace to="/performance/kpis" />}
      {screen === 'library' && <PerformanceJdLibrary />}
      {screen === 'library-view' && <PerformanceJdDocument />}
      {screen === 'assignments' && <PerformanceJdAssignments />}
      {screen === 'library-create' && (
        <>
          {searchParams.get('returnTo') === 'onboarding' ? <PerformanceOnboarding /> : <PerformanceJdLibrary />}
          <PerformanceCreateJd />
        </>
      )}
      {screen === 'library-history' && <PerformanceJdVersions />}
      {screen === 'onboarding' && <PerformanceOnboarding />}
      {screen === 'settings' && <PerformanceSettings />}
      {screen === 'record' && <RecordRoute />}
      {screen === 'archive' && <Archive />}
    </div>
  )
}

function RecordRoute() {
  const { employeeId } = useParams()
  return <PerformanceRecord key={employeeId} employeeId={employeeId} />
}

function activeCycleMeta(data, selectedCycleId) {
  const cycles = (data?.cycles || []).filter(c => !c.annual && c.state !== 'FUTURE')
  const activeId = selectedCycleId || data?.activeCycleId || data?.settings?.id || ''
  const cur = cycles.find(c => c.id === activeId) || cycles.find(c => c.state === 'CURRENT') || cycles[0]
  return { cycles, cur, activeId: cur?.id || activeId }
}

function KpisOverview() {
  const [selectedCycleId, setSelectedCycleId] = useState('')
  const resource = usePerformance(selectedCycleId ? `/overview?cycleId=${encodeURIComponent(selectedCycleId)}` : '/overview')
  const [params] = useSearchParams()
  const [query, setQuery] = useState('')
  const [department, setDepartment] = useState('')
  const [kpi, setKpi] = useState(() => params.get('kpi') || '')
  const [due, setDue] = useState(() => params.get('due') || '')
  const { data } = resource

  if (!data) return <LoadState {...resource} />
  if (!data.editor && data.selfId) {
    return <Navigate replace to={`/performance/employees/${data.selfId}?section=kpis&tab=kpis`} />
  }

  const newJoiners = params.get('newJoiners') === '1'
  const viewAs = params.get('viewAs') || 'HR'
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dubai', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
  const employees = data.employees || []
  const scopedEmployees = performancePeople(employees, data.hr ? viewAs : 'HR', data.selfId)
  const registered = newJoiners ? scopedEmployees.filter(e => e.joined && e.joined >= data.settings.start) : scopedEmployees
  const departments = [...new Set(registered.map(e => e.department).filter(Boolean))].sort()

  const visible = registered.filter(e =>
    (!query || `${e.name} ${e.designation} ${e.department} ${e.manager}`.toLowerCase().includes(query.trim().toLowerCase())) &&
    (!department || e.department === department) &&
    (!kpi || e.kpiStatus === kpi || (kpi === 'APPROVED' && e.kpiStatus === 'ACKNOWLEDGED') || (kpi === 'NOT_ASSIGNED' && !['APPROVED', 'ACKNOWLEDGED'].includes(e.kpiStatus))) &&
    (!due || (due === 'overdue' ? e.overdue : e.reviewDue && e.reviewDue <= today && e.reviewStatus !== 'RELEASED')),
  )

  const approvedKpis = registered.filter(e => ['APPROVED', 'ACKNOWLEDGED'].includes(e.kpiStatus)).length
  const notSetCount = registered.filter(e => !['APPROVED', 'ACKNOWLEDGED'].includes(e.kpiStatus)).length
  const overdueCount = registered.filter(e => e.overdue).length

  const kpiCards = [
    {
      key: 'all',
      label: 'Employees in View',
      value: registered.length,
      hint: 'Active KPI plans',
      Icon: Users,
      numCls: 'text-[#0F172A]',
      iconBg: 'bg-[#EDE9FE] text-[#6854E8]',
      active: false,
      onClick: () => { setKpi(''); setDue('') },
    },
    {
      key: 'approved',
      label: 'Active KPIs',
      value: `${approvedKpis} / ${registered.length}`,
      hint: 'Live to employees',
      Icon: CheckCircle2,
      numCls: 'text-[#15803D]',
      iconBg: 'bg-[#DCFCE7] text-[#15803D]',
      active: kpi === 'APPROVED',
      activeRing: 'border-[#6854E8] bg-[#6854E8]/[0.03] ring-1 ring-[#6854E8]/30',
      onClick: () => { setDue(''); setKpi(prev => (prev === 'APPROVED' ? '' : 'APPROVED')) },
    },
    {
      key: 'not_set',
      label: 'Not Set / Draft',
      value: notSetCount,
      hint: 'Needs assignment',
      Icon: Clock,
      numCls: notSetCount > 0 ? 'text-[#B45309]' : 'text-[#0F172A]',
      iconBg: 'bg-[#FEF3C7] text-[#B45309]',
      active: kpi === 'NOT_ASSIGNED',
      activeRing: 'border-[#6854E8] bg-[#6854E8]/[0.03] ring-1 ring-[#6854E8]/30',
      onClick: () => { setDue(''); setKpi(prev => (prev === 'NOT_ASSIGNED' ? '' : 'NOT_ASSIGNED')) },
    },
    {
      key: 'overdue',
      label: 'Overdue Updates',
      value: overdueCount,
      hint: 'Needs check-in',
      Icon: AlertTriangle,
      numCls: overdueCount > 0 ? 'text-[#DC2626]' : 'text-[#0F172A]',
      iconBg: overdueCount > 0 ? 'bg-[#FEE2E2] text-[#DC2626]' : 'bg-[#F1F5F9] text-[#64748B]',
      active: due === 'overdue',
      activeRing: 'border-[#DC2626] bg-[#FEF2F2]/60 ring-1 ring-[#DC2626]/30',
      onClick: () => { setKpi(''); setDue(prev => (prev === 'overdue' ? '' : 'overdue')) },
    },
  ]

  return (
    <div className="space-y-5">
      {/* Executive Header — matching /documents/hub */}
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#6854E8]">
            Performance / KPIs
          </p>
          <div className="mt-0.5 flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight text-[#0F172A]">
              {newJoiners ? 'New Joiner KPIs' : 'Employee KPIs'}
            </h1>
            {(() => {
              const { cur } = activeCycleMeta(data, selectedCycleId)
              return cur?.label ? (
                <span className="inline-flex items-center rounded-full bg-[#EDE9FE] px-2.5 py-0.5 text-xs font-bold text-[#6854E8]">
                  {cur.label}
                </span>
              ) : null
            })()}
          </div>
          <p className="mt-0.5 text-xs text-[#64748B]">
            {data.company} · {(() => {
              const { cur } = activeCycleMeta(data, selectedCycleId)
              return `${dayText(cur?.start || data.settings.start)} – ${dayText(cur?.end || data.settings.end)}`
            })()}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {(() => {
            const { cycles, activeId } = activeCycleMeta(data, selectedCycleId)
            if (cycles.length <= 1) return null
            return (
              <select
                aria-label="Select review cycle"
                value={activeId}
                onChange={e => setSelectedCycleId(e.target.value)}
                className="rounded-xl border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-semibold text-[#0F172A] focus:border-[#6854E8] focus:outline-none"
              >
                {cycles.map(c => (
                  <option key={c.id} value={c.id}>{c.label}</option>
                ))}
              </select>
            )
          })()}
          <Download path="/report.xlsx" filename="performance-overview.xlsx">
            Export Excel
          </Download>
        </div>
      </header>

      {data.hr && viewAs !== 'HR' && (
        <div role="status" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-900">
          Previewing the {viewAs} view in read-only mode.
        </div>
      )}

      {/* 4 Compact Asana-style KPI Cards */}
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {kpiCards.map(({ key, label, value, hint, Icon, numCls, iconBg, active, activeRing, onClick }) => (
          <button
            key={key}
            type="button"
            onClick={onClick}
            className={`${panel} flex flex-col justify-between px-4 py-3 text-left transition-all hover:border-[#6854E8]/40 ${
              active ? activeRing : ''
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-medium text-[#64748B]">{label}</p>
              <span className={`flex h-6 w-6 items-center justify-center rounded-lg ${iconBg}`}>
                <Icon className="h-3.5 w-3.5" strokeWidth={2} />
              </span>
            </div>
            <div className="mt-1.5 flex items-baseline justify-between gap-2">
              <p className={`text-xl font-bold tabular-nums ${numCls || 'text-[#0F172A]'}`}>{value}</p>
              <span className="truncate text-[11px] text-[#94A3B8]">{active ? 'Filtered' : hint}</span>
            </div>
          </button>
        ))}
      </section>

      {/* Unified KPIs Table Card */}
      <section aria-label="Employee KPI records" className={`${panel} overflow-hidden`}>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#F1F5F9] px-5 py-4">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#94A3B8]" />
              <input
                value={query}
                onChange={e => setQuery(e.target.value)}
                placeholder="Search employee, role, manager…"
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
              {departments.map(d => <option key={d} value={d}>{d}</option>)}
            </select>
            <select
              value={kpi}
              onChange={e => setKpi(e.target.value)}
              aria-label="KPI status"
              className="rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-semibold text-[#334155] focus:border-[#2563EB] focus:outline-none"
            >
              <option value="">All KPI statuses</option>
              {filterOptions.kpi.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
            </select>
            {(query || department || kpi || due) && (
              <button
                type="button"
                onClick={() => { setQuery(''); setDepartment(''); setKpi(''); setDue('') }}
                className="rounded-full bg-[#EFF6FF] px-3 py-1 text-xs font-semibold text-[#1D4ED8] hover:bg-[#DBEAFE]"
              >
                Clear filter
              </button>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={resource.retry}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-semibold text-[#334155] hover:border-[#93C5FD] hover:text-[#1D4ED8]"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${resource.loading ? 'animate-spin text-[#2563EB]' : ''}`} />
              Refresh
            </button>
          </div>
        </div>

        {!visible.length ? (
          <div className="px-6 py-14 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#EFF6FF] text-[#2563EB]">
              <Target className="h-6 w-6" />
            </div>
            <h3 className="mt-3 text-base font-semibold text-[#0F172A]">No matching KPI records</h3>
            <p className="mt-1 text-xs text-[#64748B]">
              {registered.length ? 'Try clearing filters or searching another employee.' : 'No employee records are available in this view.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full whitespace-nowrap text-left text-sm">
              <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11.5px] font-semibold uppercase tracking-wider text-[#64748B]">
                <tr>
                  <th className="px-5 py-3">Employee &amp; Reporting Manager</th>
                  <th className="px-4 py-3">Department</th>
                  <th className="px-4 py-3">KPI &amp; Review Status</th>
                  <th className="px-4 py-3">Progress</th>
                  <th className="px-4 py-3">Next progress update</th>
                  <th className="px-4 py-3">HR review window</th>
                  <th className="px-5 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9]">
                {visible.map(row => {
                  const targetUrl = `/performance/employees/${row.id}?section=kpis&tab=kpis${viewAs === 'HR' ? '' : `&viewAs=${viewAs}`}`
                  const isUpdate = viewAs === 'HR' && (row.managerEdit || row.editor) && ['APPROVED', 'ACKNOWLEDGED'].includes(row.kpiStatus) && row.reviewStatus !== 'RELEASED'
                  const hrWinStart = data.settings?.reviewDate
                  const hrWinEnd = data.settings?.reviewEndDate || row.reviewDue
                  return (
                    <tr key={row.id} className="transition-colors hover:bg-[#F8FAFC]">
                      <td className="px-5 py-3">
                        <div className="flex items-center gap-3">
                          <PerformanceAvatar name={row.name} photoPath={row.photoPath} />
                          <div>
                            <Link to={targetUrl} className="font-semibold text-[#0F172A] hover:text-[#2563EB]">
                              {row.name}
                            </Link>
                            <p className="text-xs text-[#64748B]">
                              {row.designation || 'Position not set'}
                              {row.manager ? ` · Reports to ${row.manager}` : ' · No reporting manager'}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs font-medium text-[#475569]">{row.department || '—'}</td>
                      <td className="px-4 py-3">
                        <div className="flex flex-col items-start gap-1">
                          <Status value={row.kpiStatus} label={kpiTargetLabels[row.kpiStatus]} />
                          {row.kpiStatus === 'ACKNOWLEDGED' && (
                            <span className="text-[11px] font-medium text-emerald-700">
                              Accepted{row.kpiAcceptedAt ? ` ${dayText(row.kpiAcceptedAt)}` : ''}
                            </span>
                          )}
                          {row.kpiStatus === 'APPROVED' && (
                            <span className="text-[11px] font-medium text-amber-700">Awaiting employee acceptance</span>
                          )}
                          {row.reviewStatus === 'RELEASED' && (
                            <span className="text-[11px] font-semibold text-emerald-700">Review finalized</span>
                          )}
                          {row.reviewStatus === 'SUBMITTED' && (
                            <span className="text-[11px] font-semibold text-[#6854E8]">Awaiting HR approval</span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        {data.settings?.showProgressPercentage !== false && typeof row.kpiCompletionPct === 'number' ? (
                          <div className="flex items-center gap-2">
                            <div className="h-1.5 w-20 overflow-hidden rounded-full bg-[#E2E8F0]">
                              <div
                                className="h-full rounded-full bg-[#6854E8]"
                                style={{ width: `${row.kpiCompletionPct}%` }}
                              />
                            </div>
                            <span className="text-xs font-bold text-[#6854E8] tabular-nums">{row.kpiCompletionPct}%</span>
                          </div>
                        ) : row.totalKpiCount > 0 ? (
                          <span className="text-xs font-semibold text-[#475569] tabular-nums">
                            {row.completedKpiCount || 0} / {row.totalKpiCount} done
                          </span>
                        ) : (
                          <span className="text-xs text-[#94A3B8]">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs font-medium tabular-nums">
                        <span className={row.overdue ? 'font-semibold text-rose-600' : 'text-[#475569]'}>
                          {dayText(row.nextUpdate)}
                        </span>
                        {row.nextUpdate && (
                          <p className="mt-1 text-[11px] font-normal text-slate-500">
                            Check-in by {row.manager || 'Reporting manager'}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs font-medium text-slate-600">
                        {hrWinStart && hrWinEnd && hrWinStart !== hrWinEnd
                          ? `${dayText(hrWinStart)} – ${dayText(hrWinEnd)}`
                          : dayText(hrWinStart || hrWinEnd)}
                      </td>
                      <td className="px-5 py-3 text-right">
                        <Link
                          to={targetUrl}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-[#BFDBFE] bg-[#EFF6FF] px-3 py-1.5 text-xs font-semibold text-[#1D4ED8] transition-colors hover:bg-[#DBEAFE]"
                        >
                          {isUpdate ? 'Update Progress' : 'Open KPIs'}
                          <ArrowRight className="h-3.5 w-3.5" />
                        </Link>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}

function ReviewsOverview() {
  const [selectedCycleId, setSelectedCycleId] = useState('')
  const resource = usePerformance(selectedCycleId ? `/overview?cycleId=${encodeURIComponent(selectedCycleId)}` : '/overview')
  const [query, setQuery] = useState('')
  const [department, setDepartment] = useState('')
  const [review, setReview] = useState('')
  const [params] = useSearchParams()
  const { data } = resource

  if (!data) return <LoadState {...resource} />
  if (!data.editor && data.selfId) {
    return <Navigate replace to={`/performance/employees/${data.selfId}?section=kpis&tab=kpis&review=1`} />
  }

  const viewAs = params.get('viewAs') || 'HR'
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dubai', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
  const employees = data.employees || []
  const registered = performancePeople(employees, data.hr ? viewAs : 'HR', data.selfId)
  const departments = [...new Set(registered.map(e => e.department).filter(Boolean))].sort()
  const reviewState = employee => performanceReviewState(employee, data.settings, today)

  const visible = registered.filter(e =>
    (!query || `${e.name} ${e.designation} ${e.department} ${e.manager}`.toLowerCase().includes(query.trim().toLowerCase())) &&
    (!department || e.department === department) &&
    (!review || reviewState(e) === review),
  )

  const kpiCards = [
    {
      key: 'READY',
      label: 'Ready for Review',
      value: registered.filter(e => reviewState(e) === 'READY').length,
      hint: 'Targets agreed & cycle open',
      Icon: CalendarDays,
      iconBg: 'bg-[#EFF6FF] text-[#2563EB]',
      activeRing: 'border-[#60A5FA] bg-[#EFF6FF]/40 ring-2 ring-[#BFDBFE]',
    },
    {
      key: 'DRAFT',
      label: 'In Progress',
      value: registered.filter(e => reviewState(e) === 'DRAFT').length,
      hint: 'Manager review started',
      Icon: Clock,
      iconBg: 'bg-amber-50 text-amber-600',
      activeRing: 'border-amber-400 bg-amber-50/40 ring-2 ring-amber-200',
    },
    {
      key: 'SUBMITTED',
      label: 'Awaiting HR Approval',
      value: registered.filter(e => reviewState(e) === 'SUBMITTED').length,
      hint: 'Ready for calibration & release',
      Icon: ClipboardCheck,
      iconBg: 'bg-orange-50 text-orange-600',
      activeRing: 'border-orange-400 bg-orange-50/40 ring-2 ring-orange-200',
    },
    {
      key: 'RELEASED',
      label: 'Reviews Approved',
      value: `${registered.filter(e => reviewState(e) === 'RELEASED').length} / ${registered.length}`,
      hint: 'Finalized for this cycle',
      Icon: Award,
      iconBg: 'bg-emerald-50 text-emerald-600',
      activeRing: 'border-emerald-400 bg-emerald-50/40 ring-2 ring-emerald-200',
    },
  ]

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#6854E8]">
            Performance / Reviews
          </p>
          <div className="mt-0.5 flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight text-[#0F172A]">
              Performance Reviews
            </h1>
            {(() => {
              const { cur } = activeCycleMeta(data, selectedCycleId)
              return cur?.label ? (
                <span className="inline-flex items-center rounded-full bg-[#EDE9FE] px-2.5 py-0.5 text-xs font-bold text-[#6854E8]">
                  {cur.label}
                </span>
              ) : null
            })()}
          </div>
          <p className="mt-0.5 text-xs text-[#64748B]">
            {data.company} · {(() => {
              const { cur } = activeCycleMeta(data, selectedCycleId)
              return `${dayText(cur?.start || data.settings.start)} – ${dayText(cur?.end || data.settings.end)}`
            })()} · HR review window {dayText(data.settings.reviewDate)}{data.settings.reviewEndDate && data.settings.reviewEndDate !== data.settings.reviewDate ? ` – ${dayText(data.settings.reviewEndDate)}` : ''}
          </p>
        </div>
        {(() => {
          const { cycles, activeId } = activeCycleMeta(data, selectedCycleId)
          if (cycles.length <= 1) return null
          return (
            <select
              aria-label="Select review cycle"
              value={activeId}
              onChange={e => setSelectedCycleId(e.target.value)}
              className="rounded-xl border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-semibold text-[#0F172A] focus:border-[#6854E8] focus:outline-none"
            >
              {cycles.map(c => (
                <option key={c.id} value={c.id}>{c.label}</option>
              ))}
            </select>
          )
        })()}
      </header>

      {data.hr && viewAs !== 'HR' && (
        <div role="status" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-900">
          Previewing the {viewAs} view in read-only mode.
        </div>
      )}

      {/* 4 Compact Asana-style Review Cards */}
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {kpiCards.map(({ key, label, value, hint, Icon, iconBg }) => {
          const active = review === key
          return (
            <button
              key={key}
              type="button"
              onClick={() => setReview(prev => (prev === key ? '' : key))}
              className={`${panel} flex flex-col justify-between px-4 py-3 text-left transition-all hover:border-[#6854E8]/40 ${
                active ? 'border-[#6854E8] bg-[#6854E8]/[0.03] ring-1 ring-[#6854E8]/30' : ''
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-medium text-[#64748B]">{label}</p>
                <span className={`flex h-6 w-6 items-center justify-center rounded-lg ${iconBg}`}>
                  <Icon className="h-3.5 w-3.5" strokeWidth={2} />
                </span>
              </div>
              <div className="mt-1.5 flex items-baseline justify-between gap-2">
                <p className={`text-xl font-bold tabular-nums ${key === 'RELEASED' ? 'text-[#15803D]' : key === 'SUBMITTED' ? 'text-[#6854E8]' : 'text-[#0F172A]'}`}>{value}</p>
                <span className="truncate text-[11px] text-[#94A3B8]">{active ? 'Filtered' : hint}</span>
              </div>
            </button>
          )
        })}
      </section>

      {/* Unified Reviews Table Card */}
      <section aria-label="Employee performance reviews" className={`${panel} overflow-hidden`}>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#F1F5F9] px-5 py-4">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#94A3B8]" />
              <input
                value={query}
                onChange={e => setQuery(e.target.value)}
                placeholder="Search employee, role, manager…"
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
              {departments.map(d => <option key={d} value={d}>{d}</option>)}
            </select>
            <select
              value={review}
              onChange={e => setReview(e.target.value)}
              aria-label="Review status"
              className="rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-semibold text-[#334155] focus:border-[#2563EB] focus:outline-none"
            >
              <option value="">All reviews</option>
              {filterOptions.review.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
            </select>
            {(query || department || review) && (
              <button
                type="button"
                onClick={() => { setQuery(''); setDepartment(''); setReview('') }}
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

        {!visible.length ? (
          <div className="px-6 py-14 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#EFF6FF] text-[#2563EB]">
              <Award className="h-6 w-6" />
            </div>
            <h3 className="mt-3 text-base font-semibold text-[#0F172A]">No matching review records</h3>
            <p className="mt-1 text-xs text-[#64748B]">
              {registered.length ? 'Try clearing filters or searching another employee.' : 'No employee review records are available yet.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full whitespace-nowrap text-left text-sm">
              <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11.5px] font-semibold uppercase tracking-wider text-[#64748B]">
                <tr>
                  <th className="px-5 py-3">Employee</th>
                  <th className="px-4 py-3">Department</th>
                  <th className="px-4 py-3">KPI Targets</th>
                  <th className="px-4 py-3">Review Status</th>
                  <th className="px-4 py-3">Rating</th>
                  <th className="px-5 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9]">
                {visible.map(row => {
                  const state = reviewState(row)
                  const canStartOrContinue = viewAs === 'HR' && row.managerEdit && !row.own && ['READY', 'DRAFT'].includes(state)
                  const canApproveReview = viewAs === 'HR' && data.hr && !row.own && state === 'SUBMITTED'
                  const actionLabel = state === 'DRAFT' && canStartOrContinue
                    ? 'Continue Review'
                    : state === 'READY' && canStartOrContinue
                      ? 'Start Review'
                      : canApproveReview
                        ? 'Approve Review'
                        : state === 'RELEASED'
                          ? 'View Review'
                          : 'Open Record'
                  const reviewUrl = `/performance/employees/${row.id}?section=kpis&tab=kpis${['READY', 'DRAFT', 'SUBMITTED', 'RELEASED'].includes(state) ? '&review=1' : ''}${viewAs === 'HR' ? '' : `&viewAs=${viewAs}`}`
                  return (
                    <tr key={row.id} className="transition-colors hover:bg-[#F8FAFC]">
                      <td className="px-5 py-3">
                        <div className="flex items-center gap-3">
                          <PerformanceAvatar name={row.name} photoPath={row.photoPath} />
                          <div>
                            <Link to={reviewUrl} className="font-semibold text-[#0F172A] hover:text-[#2563EB]">
                              {row.name}
                            </Link>
                            <p className="text-xs text-[#64748B]">
                              {row.designation || 'Position not set'}
                              {row.manager ? ` · Reports to ${row.manager}` : ' · No reporting manager'}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs font-medium text-[#475569]">{row.department || '—'}</td>
                      <td className="px-4 py-3">
                        <Status value={row.kpiStatus} label={kpiTargetLabels[row.kpiStatus]} />
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-col gap-0.5">
                          <Status value={state} label={performanceReviewLabels[state]} />
                          {(data.settings?.reviewDate || row.reviewDue) && (
                            <span className="text-[11px] text-[#64748B]">
                              HR window: {dayText(data.settings?.reviewDate || row.reviewDue)}
                              {data.settings?.reviewEndDate && data.settings.reviewEndDate !== data.settings.reviewDate
                                ? ` – ${dayText(data.settings.reviewEndDate)}`
                                : ''}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs font-semibold text-[#0F172A] tabular-nums">
                        {row.finalRating ? `${row.finalRating} / 3` : '—'}
                      </td>
                      <td className="px-5 py-3 text-right">
                        <Link
                          to={reviewUrl}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-[#BFDBFE] bg-[#EFF6FF] px-3 py-1.5 text-xs font-semibold text-[#1D4ED8] transition-colors hover:bg-[#DBEAFE]"
                        >
                          {actionLabel}
                          <ArrowRight className="h-3.5 w-3.5" />
                        </Link>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}

function Archive() {
  const [params] = useSearchParams()
  const preview = (params.get('viewAs') || 'HR') !== 'HR'
  const id = params.get('id')
  const employee = params.get('employee')
  const resource = usePerformance(
    preview ? null : '/archive' + (id ? `?id=${encodeURIComponent(id)}` : employee ? `?employeeId=${encodeURIComponent(employee)}` : ''),
  )
  const { data } = resource
  if (preview) {
    return (
      <div className="space-y-4">
        <BackToPerformance />
        <p role="status" className={`${panel} p-5 text-sm text-[#64748B]`}>
          The legacy archive is not available in role preview.
        </p>
      </div>
    )
  }
  return (
    <div className="space-y-4">
      <BackToPerformance />
      <PageHeader title="Previous Performance Records" subtitle="Read-only archive from earlier performance cycles." />
      <LoadState {...resource} />
      {data && (
        <section className={`${panel} p-5`}>
          {Array.isArray(data) ? (
            data.length ? (
              <ul className="divide-y divide-[#F1F5F9]">
                {data.map(row => (
                  <li key={row.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                    <Link to={`/performance/archive?id=${row.id}`} className="font-semibold text-[#2563EB] hover:underline">
                      {row.title}
                    </Link>
                    <span className="text-xs text-[#64748B]">{row.employee} · {dayText(row.date)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <Empty>No previous records are available.</Empty>
            )
          ) : (
            <div className="space-y-4 text-sm">
              <div>
                <h2 className="text-lg font-bold text-[#0F172A]">{data.title}</h2>
                <p className="text-xs text-[#64748B]">{data.employee} · Version {data.version}</p>
              </div>
              <dl className="grid gap-3 sm:grid-cols-2">
                {jdFields.filter(([key]) => !['purpose', 'responsibilities'].includes(key)).map(([key, label]) => (
                  <div key={key}>
                    <dt className="text-xs font-semibold text-[#64748B]">{label}</dt>
                    <dd className="mt-0.5 whitespace-pre-wrap text-sm text-[#0F172A]">{data[key] || '—'}</dd>
                  </div>
                ))}
              </dl>
              {data.purpose && (
                <div>
                  <p className="text-xs font-semibold text-[#64748B]">Role purpose</p>
                  <p className="mt-1 whitespace-pre-wrap text-sm text-[#0F172A]">{data.purpose}</p>
                </div>
              )}
              {data.responsibilities?.length > 0 && (
                <ul className="list-disc space-y-1 pl-5 text-sm text-[#334155]">
                  {data.responsibilities.map((line, index) => <li key={index}>{line}</li>)}
                </ul>
              )}
              {data.measures?.map((row, index) => (
                <div key={index} className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                  <p className="font-semibold text-[#0F172A]">{row.description}</p>
                  <p className="text-xs text-[#475569]">{row.measure}</p>
                  <p className="mt-1 text-xs font-medium text-[#64748B]">Target {row.target ?? '—'} · Actual {row.actual ?? '—'}</p>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  )
}
