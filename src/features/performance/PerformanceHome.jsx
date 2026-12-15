import { Fragment, useCallback, useMemo, useState } from 'react'
import { Link, Navigate, useSearchParams } from 'react-router-dom'
import {
  Users,
  FileText,
  BarChart3,
  Clock,
  ChevronRight,
  CalendarDays,
  Flag,
  Search,
  RefreshCw,
  Plus,
  CheckCircle2,
  ArrowRight,
} from 'lucide-react'
import Button from '../../components/common/Button'
import { MasterJdDrawer } from './SmartPerformanceLibrary'
import { dayText, Download, LoadState, PerformanceAvatar, panel, Status, usePerformance } from './SmartPerformanceUi'
import {
  hasPublishedJd,
  kpiTargetLabels,
  needsPerformanceAttention,
  nextPerformanceAction,
  performanceLink,
  performancePeople,
  publishedJd,
} from './performance-workspace'

const ACTION_TONES = {
  indigo: 'border-[#BFDBFE] bg-[#EFF6FF] text-[#1D4ED8] hover:bg-[#DBEAFE]',
  amber: 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100',
  rose: 'border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100',
  emerald: 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100',
  slate: 'border-[#E2E8F0] bg-[#F8FAFC] text-[#334155] hover:bg-[#F1F5F9]',
}

export default function PerformanceHome() {
  const resource = usePerformance('/overview')
  const { data } = resource
  const library = usePerformance(data?.editor ? '/library' : null)
  const [params] = useSearchParams()
  const view = params.get('viewAs') || 'HR'
  const [createOpen, setCreateOpen] = useState(false)
  const [search, setSearch] = useState('')
  const [department, setDepartment] = useState('')
  const [cardFilter, setCardFilter] = useState('')

  const closeCreate = useCallback(() => setCreateOpen(false), [])
  const handleSaved = useCallback(() => {
    library.retry()
    resource.retry()
  }, [library, resource])

  const effectiveView = data ? (data.hr ? view : data.editor ? 'Manager' : 'Employee') : 'HR'
  const team = useMemo(
    () => (data ? performancePeople(data.employees, data.hr ? view : 'HR', data.selfId) : []),
    [data, view],
  )

  const departments = useMemo(
    () => [...new Set(team.map(e => e.department).filter(Boolean))].sort(),
    [team],
  )

  const filteredTeam = useMemo(() => {
    const q = search.trim().toLowerCase()
    return team
      .filter(e => {
        if (department && e.department !== department) return false
        if (cardFilter === 'jd_published' && !hasPublishedJd(e)) return false
        if (cardFilter === 'kpi_agreed' && !['APPROVED', 'ACKNOWLEDGED'].includes(e.kpiStatus)) return false
        if (cardFilter === 'pending' && !needsPerformanceAttention(e)) return false
        if (!q) return true
        return `${e.name} ${e.designation || ''} ${e.department || ''} ${e.employeeCode || ''}`
          .toLowerCase()
          .includes(q)
      })
      .sort((a, b) => Number(Boolean(b.overdue)) - Number(Boolean(a.overdue)))
  }, [team, search, department, cardFilter])

  if (!data) return <LoadState {...resource} />
  if (!data.editor && data.selfId) return <Navigate replace to={`/performance/employees/${data.selfId}`} />

  const today = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Dubai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date())

  const roleIds = new Set(team.map(e => e.roleId))
  const roles = (library.data?.roles || []).filter(role => effectiveView === 'HR' || roleIds.has(role.id))
  const readyJds = roles.filter(r => publishedJd(r)).length
  const published = team.filter(hasPublishedJd).length
  const kpis = team.filter(e => ['APPROVED', 'ACKNOWLEDGED'].includes(e.kpiStatus)).length
  const releasedReviews = team.filter(e => e.reviewStatus === 'RELEASED').length
  const pending = team.filter(needsPerformanceAttention)
  const teamIds = new Set(team.map(e => e.id))
  const scopedAlerts = (data.alerts || []).filter(a => teamIds.has(a.employeeId))
  const blockedAlertCount = scopedAlerts.filter(a => a.status === 'BLOCKED').length
  const atRiskAlertCount = scopedAlerts.length - blockedAlertCount
  const link = (path, extra) => performanceLink(path, view, extra)

  const activeKpiEmployees = team.filter(e => (e.totalKpiCount || 0) > 0)
  const totalKpiCount = team.reduce((s, e) => s + (e.totalKpiCount || 0), 0)
  const totalPctSum = team.reduce((s, e) => s + (e.kpiPctSum || 0), 0)
  const avgCompletionPct = totalKpiCount > 0 ? Math.round(totalPctSum / totalKpiCount) : 0
  const showPercentage = data.settings?.showProgressPercentage !== false
  const configuredStatuses = Array.isArray(data.settings?.progressStatuses) ? data.settings.progressStatuses : []
  const statusMap = Object.fromEntries(configuredStatuses.map(s => [s.code, s]))
  const aggregatedStatusCounts = {}
  team.forEach(e => {
    Object.entries(e.kpiStatusCounts || {}).forEach(([code, cnt]) => {
      aggregatedStatusCounts[code] = (aggregatedStatusCounts[code] || 0) + cnt
    })
  })
  const canonicalOrder = ['NOT_STARTED', 'ON_TRACK', 'AT_RISK', 'COMPLETED', 'NOT_COMPLETED']
  const orderedStatusCodes = [
    ...canonicalOrder,
    ...Object.keys(aggregatedStatusCounts).filter(c => !canonicalOrder.includes(c)),
  ]
  const kpiStatusPills = orderedStatusCodes
    .filter((code, idx, arr) => arr.indexOf(code) === idx && aggregatedStatusCounts[code] > 0)
    .map(code => {
      const cfg = statusMap[code]
      const fallbackLabels = {
        NOT_STARTED: 'Not started',
        ON_TRACK: 'On track',
        AT_RISK: 'At risk',
        COMPLETED: 'Completed',
        NOT_COMPLETED: 'Not completed',
      }
      return {
        code,
        count: aggregatedStatusCounts[code],
        label: fallbackLabels[code] || cfg?.label || code,
        tone: cfg?.tone,
      }
    })

  const stages = effectiveView === 'HR'
    ? [
        ['01', 'Master JDs', library.loading ? '…' : `${readyJds} ready`, '/performance/library'],
        ['02', 'Assign JDs', `${published} / ${team.length} active`, '/performance/assignments'],
        ['03', 'Employee KPIs', `${kpis} / ${team.length} active`, '/performance/kpis'],
        ['04', 'Reviews', `${releasedReviews} / ${team.length} done`, '/performance/reviews'],
      ]
    : effectiveView === 'Manager'
      ? [
          ['01', 'Team JDs', `${published} / ${team.length} active`, '/performance/library'],
          ['02', 'Team KPIs', `${kpis} / ${team.length} active`, '/performance/kpis'],
          ['03', 'Reviews', `${releasedReviews} / ${team.length} done`, '/performance/reviews'],
        ]
      : [
          ['01', 'My JD', published ? 'Published' : 'Pending', '/performance/library'],
          ['02', 'My KPIs', kpis ? 'Active' : 'Not set', '/performance/kpis'],
        ]

  return (
    <div className="mx-auto max-w-[1440px] space-y-5">
      {/* Executive Header */}
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#6854E8]">
            Performance / Overview
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#0F172A] sm:text-[26px]">
            Performance overview
          </h1>
          <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-[#64748B]">
            <span className="font-medium text-[#475569]">
              {data.company} · {dayText(data.settings.start)} – {dayText(data.settings.end)}
            </span>
            {data.settings.reviewDate && (
              <span className="inline-flex items-center rounded-full border border-[#6854E8]/20 bg-[#6854E8]/10 px-2.5 py-0.5 font-medium text-[#6854E8]">
                Review opens {dayText(data.settings.reviewDate)}
              </span>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {view === 'HR' && (
            <Download path="/report.xlsx" filename="performance-overview.xlsx">
              Export Excel
            </Download>
          )}
          {data.hr && effectiveView === 'HR' && (
            <Button type="button" onClick={() => setCreateOpen(true)}>
              <Plus className="mr-1.5 h-4 w-4" />
              Create Master JD
            </Button>
          )}
        </div>
      </header>

      {view !== 'HR' && data.hr && (
        <p role="status" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-900">
          Read-only {view.toLowerCase()} preview. Your account permissions have not changed.
        </p>
      )}

      {/* 4 Summary Cards */}
      <section aria-label="Performance coverage" className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-[0.9fr_0.9fr_1.45fr_0.9fr]">
        <button
          type="button"
          onClick={() => setCardFilter('')}
          className={`${panel} flex flex-col justify-between p-4 text-left transition-all hover:-translate-y-0.5 hover:border-[#6854E8]/40 ${
            cardFilter === '' ? '' : ''
          }`}
        >
          <p className="text-xs font-medium text-[#64748B]">People in this view</p>
          <p className="mt-2 text-3xl font-bold text-[#0F172A] tabular-nums">{activeKpiEmployees.length}</p>
          <p className="mt-2 text-[11.5px] text-[#64748B]">Employees with active KPIs</p>
        </button>

        <div className={`${panel} flex flex-col justify-between p-4`}>
          <p className="text-xs font-medium text-[#64748B]">Average completion</p>
          <p className="mt-2 text-3xl font-bold text-[#6854E8] tabular-nums">
            {showPercentage ? `${avgCompletionPct}%` : `${team.reduce((s, e) => s + (e.completedKpiCount || 0), 0)} / ${totalKpiCount}`}
          </p>
          {showPercentage ? (
            <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-[#E2E8F0]">
              <div className="h-full rounded-full bg-[#6854E8] transition-all duration-300" style={{ width: `${avgCompletionPct}%` }} />
            </div>
          ) : (
            <p className="mt-2 text-[11.5px] text-[#64748B]">KPIs completed</p>
          )}
        </div>

        <div className={`${panel} flex flex-col justify-between p-4`}>
          <p className="text-xs font-medium text-[#64748B]">KPI status</p>
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            {kpiStatusPills.length > 0 ? (
              kpiStatusPills.map(pill => (
                <Status
                  key={pill.code}
                  value={pill.code}
                  label={pill.code === 'COMPLETED' ? `✓ ${pill.count} ${pill.label}` : `${pill.count} ${pill.label}`}
                  tone={pill.tone}
                />
              ))
            ) : (
              <span className="text-xs font-medium text-[#94A3B8]">No KPIs yet</span>
            )}
          </div>
          <p className="mt-2 text-[11.5px] text-[#64748B]">{totalKpiCount} KPI{totalKpiCount === 1 ? '' : 's'} this period</p>
        </div>

        <button
          type="button"
          onClick={() => setCardFilter(prev => (prev === 'pending' ? '' : 'pending'))}
          className={`${panel} flex flex-col justify-between p-4 text-left transition-all hover:-translate-y-0.5 hover:border-[#6854E8]/40 ${
            cardFilter === 'pending' ? 'border-[#6854E8] ring-2 ring-[#6854E8]/20' : ''
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-[#64748B]">Pending work</p>
            {cardFilter === 'pending' && (
              <span className="rounded-full bg-[#6854E8]/10 px-2 py-0.5 text-[10px] font-bold uppercase text-[#6854E8]">
                Filtered
              </span>
            )}
          </div>
          <p className="mt-2 text-3xl font-bold text-[#0F172A] tabular-nums">{pending.length}</p>
          <p className="mt-2 text-[11.5px] text-[#64748B]">Drafts, approvals and overdue updates</p>
        </button>
      </section>

      {/* Clean Step-by-Step Navigation Bar */}
      <section aria-label="Performance workflow" className={`${panel} p-4`}>
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3">
          <p className="text-xs font-semibold uppercase tracking-[0.08em] text-[#64748B]">
            Performance Workflow
          </p>
        </div>
        <div className="flex flex-col gap-2 md:flex-row md:items-center">
          {stages.map(([n, title, meta, to], idx) => (
            <Fragment key={n}>
              {idx > 0 && (
                <ChevronRight className="hidden h-4 w-4 shrink-0 text-[#CBD5E1] md:block" strokeWidth={2} aria-hidden="true" />
              )}
              <Link
                to={link(to)}
                className="group flex flex-1 items-center justify-between gap-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 transition-all hover:border-[#6854E8]/40 hover:bg-[#6854E8]/5"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[10.5px] font-bold text-[#6854E8]">{n}</span>
                    <span className="truncate text-xs font-bold text-[#0F172A] group-hover:text-[#6854E8]">{title}</span>
                  </div>
                  <p className="mt-0.5 text-[11px] font-medium text-[#64748B]">{meta}</p>
                </div>
                <ArrowRight className="h-3.5 w-3.5 shrink-0 text-[#94A3B8] transition-transform group-hover:translate-x-0.5 group-hover:text-[#6854E8]" />
              </Link>
            </Fragment>
          ))}
        </div>
      </section>

      {/* KPIs Needing Attention */}
      {scopedAlerts.length > 0 && (
        <section
          aria-label="KPIs needing attention"
          className={`${panel} overflow-hidden p-5`}
        >
          <div className="flex flex-wrap items-center gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#6854E8]/10 text-[#6854E8]">
              <Flag className="h-4 w-4" strokeWidth={2} />
            </span>
            <div>
              <h2 className="text-sm font-bold text-[#0F172A]">KPIs needing attention</h2>
              <p className="text-xs text-[#64748B]">Flagged items that may need manager or HR support</p>
            </div>
          </div>

          <div className="mt-4 overflow-x-auto rounded-xl border border-[#E2E8F0]">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                <tr>
                  <th className="px-4 py-2.5">Employee and KPI</th>
                  {showPercentage && <th className="px-4 py-2.5">Progress</th>}
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5 text-right"><span className="sr-only">Action</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9] bg-white">
                {scopedAlerts.slice(0, 8).map(alert => {
                  const alertLabel = alert.statusLabel || (alert.status === 'NOT_COMPLETED' ? 'Not completed' : alert.status === 'BLOCKED' ? 'Blocked' : 'At risk')
                  const pct = typeof alert.progressPercent === 'number' ? alert.progressPercent : 0
                  return (
                    <tr key={`${alert.employeeId}-${alert.kpiId}`} className="transition-colors hover:bg-[#F8FAFC]">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <PerformanceAvatar name={alert.employeeName} photoPath={alert.employeePhotoPath} />
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-[#0F172A]">{alert.employeeName}</p>
                            <p className="mt-0.5 line-clamp-2 max-w-md text-xs text-[#64748B]">{alert.kpiTitle}</p>
                          </div>
                        </div>
                      </td>
                      {showPercentage && (
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2.5">
                            <div className="h-2 w-24 overflow-hidden rounded-full bg-[#E2E8F0]">
                              <div className="h-full rounded-full bg-[#6854E8]" style={{ width: `${pct}%` }} />
                            </div>
                            <span className="text-xs font-bold text-[#6854E8] tabular-nums">{pct}%</span>
                          </div>
                        </td>
                      )}
                      <td className="px-4 py-3">
                        <Status
                          value={alert.status}
                          label={alertLabel}
                          tone={alert.statusTone}
                        />
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Link
                          to={link(`/performance/employees/${alert.employeeId}`, { tab: 'kpis' })}
                          className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-[#6854E8] px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#5743D6]"
                        >
                          Review <ArrowRight className="h-3.5 w-3.5" />
                        </Link>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Unified Full-Width Employee Performance Table Card — matching /documents/hub */}
      <section className={`${panel} overflow-hidden`}>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#F1F5F9] px-5 py-4">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#94A3B8]" />
              <input
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder="Search employee, role, dept…"
                className="w-full rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] py-2 pl-9 pr-3 text-xs font-medium text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#2563EB] focus:bg-white focus:outline-none"
              />
            </div>
            {departments.length > 0 && (
              <select
                value={department}
                onChange={e => setDepartment(e.target.value)}
                aria-label="Filter by department"
                className="rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-semibold text-[#334155] focus:border-[#2563EB] focus:outline-none"
              >
                <option value="">All departments</option>
                {departments.map(d => <option key={d} value={d}>{d}</option>)}
              </select>
            )}
            {(cardFilter || department || search) && (
              <button
                type="button"
                onClick={() => { setCardFilter(''); setDepartment(''); setSearch('') }}
                className="rounded-full bg-[#EFF6FF] px-3 py-1 text-xs font-semibold text-[#1D4ED8] hover:bg-[#DBEAFE]"
              >
                Clear filters
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={handleSaved}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-semibold text-[#334155] hover:border-[#93C5FD] hover:text-[#1D4ED8]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${resource.loading ? 'animate-spin text-[#2563EB]' : ''}`} />
            Refresh
          </button>
        </div>

        {filteredTeam.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#EFF6FF] text-[#2563EB]">
              <CheckCircle2 className="h-6 w-6" />
            </div>
            <h3 className="mt-3 text-base font-semibold text-[#0F172A]">
              {team.length ? 'No matching employees' : 'No employee records yet'}
            </h3>
            <p className="mt-1 text-xs text-[#64748B]">
              {team.length ? 'Try adjusting your search or clearing the active filter.' : 'Select a company with active employees to begin.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full whitespace-nowrap text-left text-sm">
              <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11.5px] font-semibold uppercase tracking-wider text-[#64748B]">
                <tr>
                  <th className="px-5 py-3">Employee</th>
                  <th className="px-4 py-3">Job Description</th>
                  <th className="px-4 py-3">KPI Targets</th>
                  <th className="px-4 py-3">KPI Progress</th>
                  <th className="px-5 py-3 text-right">Next Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9]">
                {filteredTeam.map(e => {
                  const action = nextPerformanceAction(e, today)
                  const toneClass = ACTION_TONES[action.tone] || ACTION_TONES.indigo
                  const jdOk = hasPublishedJd(e)
                  return (
                    <tr key={e.id} className="transition-colors hover:bg-[#F8FAFC]">
                      <td className="px-5 py-3">
                        <div className="flex items-center gap-3">
                          <PerformanceAvatar name={e.name} photoPath={e.photoPath} />
                          <div className="min-w-0">
                            <Link
                              to={link(`/performance/employees/${e.id}`, { tab: action.tab })}
                              className="font-semibold text-[#0F172A] hover:text-[#2563EB]"
                            >
                              {e.name}
                            </Link>
                            <p className="text-xs text-[#64748B]">
                              {e.designation || 'Position not set'}{e.department ? ` · ${e.department}` : ''}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <Status
                          value={jdOk ? 'PUBLISHED' : e.jdStatus === 'DRAFT' ? 'DRAFT' : 'NOT_ASSIGNED'}
                          label={jdOk ? 'Active JD' : e.jdStatus === 'DRAFT' ? 'Draft JD' : 'Not assigned'}
                        />
                      </td>
                      <td className="px-4 py-3">
                        <Status value={e.kpiStatus} label={kpiTargetLabels[e.kpiStatus]} />
                      </td>
                      <td className="px-4 py-3">
                        {data.settings?.showProgressPercentage !== false && typeof e.kpiCompletionPct === 'number' ? (
                          <div className="flex items-center gap-2.5">
                            <div className="h-1.5 w-20 overflow-hidden rounded-full bg-[#E2E8F0]">
                              <div
                                className="h-full rounded-full bg-[#6854E8]"
                                style={{ width: `${e.kpiCompletionPct}%` }}
                              />
                            </div>
                            <span className="text-xs font-bold text-[#6854E8] tabular-nums">{e.kpiCompletionPct}%</span>
                          </div>
                        ) : e.totalKpiCount > 0 ? (
                          <span className="text-xs font-semibold text-[#475569] tabular-nums">
                            {e.completedKpiCount || 0} / {e.totalKpiCount} done
                          </span>
                        ) : (
                          <span className="text-xs text-[#94A3B8]">—</span>
                        )}
                      </td>
                      <td className="px-5 py-3 text-right">
                        <Link
                          to={link(`/performance/employees/${e.id}`, { tab: action.tab })}
                          className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${toneClass}`}
                        >
                          {action.label}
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

      <MasterJdDrawer open={createOpen} onClose={closeCreate} onSaved={handleSaved} />
    </div>
  )
}
