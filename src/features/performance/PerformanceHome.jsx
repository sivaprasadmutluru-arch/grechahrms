import { useMemo, useState } from 'react'
import { Link, Navigate, useSearchParams } from 'react-router-dom'
import toast from 'react-hot-toast'
import api from '../../services/api'
import { dayText, LoadState, PerformanceAvatar, panel, usePerformance } from './SmartPerformanceUi'
import { performancePeople } from './performance-workspace'

function addIsoDays(iso, days) {
  if (!iso) return ''
  const [y, m, d] = String(iso).slice(0, 10).split('-').map(Number)
  if (!y || !m || !d) return ''
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10)
}

function daysBetween(isoOrDate, todayStr) {
  if (!isoOrDate) return 0
  const d1 = new Date(`${String(isoOrDate).slice(0, 10)}T00:00:00Z`)
  const d2 = new Date(`${todayStr}T00:00:00Z`)
  if (Number.isNaN(d1.getTime()) || Number.isNaN(d2.getTime())) return 0
  return Math.floor((d2.getTime() - d1.getTime()) / 86400000)
}

function StepNode({ state, label }) {
  // state: 'done' | 'current' | 'overdue' | 'pending'
  const circleCls =
    state === 'done'
      ? 'bg-[#16A34A] text-white border-[#16A34A]'
      : state === 'overdue'
        ? 'bg-[#DC2626] text-white border-[#DC2626]'
        : state === 'current'
          ? 'bg-white text-[#6854E8] border-2 border-[#6854E8]'
          : 'bg-white text-[#94A3B8] border border-[#CBD5E1]'

  const labelCls =
    state === 'overdue'
      ? 'text-[#DC2626] font-semibold'
      : state === 'current'
        ? 'text-[#6854E8] font-semibold'
        : state === 'done'
          ? 'text-[#334155] font-medium'
          : 'text-[#94A3B8]'

  return (
    <div className="relative z-10 flex flex-col items-center gap-1.5">
      <span className={`flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-bold shadow-xs ${circleCls}`}>
        {state === 'done' && '✓'}
        {state === 'overdue' && '!'}
        {state === 'current' && <span className="h-2.5 w-2.5 rounded-full bg-[#6854E8]" />}
      </span>
      <span className={`whitespace-nowrap text-[10.5px] ${labelCls}`}>{label}</span>
    </div>
  )
}

function dominantProgressPill(row) {
  const counts = row.kpiStatusCounts || {}
  if ((row.totalKpiCount || 0) === 0 || (row.kpiCompletionPct ?? 0) === 0 && !counts.ON_TRACK && !counts.AT_RISK && !counts.COMPLETED && !counts.NOT_COMPLETED && !counts.BLOCKED) {
    return { label: 'Not started', cls: 'bg-[#F1F5F9] text-[#475569] border-[#E2E8F0]' }
  }
  if ((counts.NOT_COMPLETED || 0) > 0 || (counts.BLOCKED || 0) > 0) {
    return { label: 'Not completed', cls: 'bg-[#FEE2E2] text-[#B91C1C] border-[#FECACA]' }
  }
  if ((counts.AT_RISK || 0) > 0) {
    return { label: 'At risk', cls: 'bg-[#FEF3C7] text-[#B45309] border-[#FDE68A]' }
  }
  if ((row.completedKpiCount || 0) >= (row.totalKpiCount || 1) || (row.kpiCompletionPct ?? 0) >= 100) {
    return { label: 'Completed', cls: 'bg-[#DCFCE7] text-[#15803D] border-[#BBF7D0]' }
  }
  return { label: 'On track', cls: 'bg-[#DCFCE7] text-[#15803D] border-[#BBF7D0]' }
}

function computeJourney(row, settings, activeCycle, todayStr, isAnnual) {
  const jdDone = row.jdStatus === 'PUBLISHED' || row.jdStatus === 'ACKNOWLEDGED'
  const kpiLive = row.kpiStatus === 'APPROVED' || row.kpiStatus === 'ACKNOWLEDGED'
  const kpiAccepted = row.kpiStatus === 'ACKNOWLEDGED' || Boolean(row.kpiAcceptedAt)

  const acceptDaysLimit = Number(settings?.employeeAcceptDays || 3)
  const ackDaysLimit = Number(settings?.employeeAckDays || 3)
  const kpiAcceptDays = kpiLive && !kpiAccepted ? daysBetween(row.kpiApprovedAt, todayStr) : 0
  const kpiAcceptOverdue = kpiLive && !kpiAccepted && kpiAcceptDays > acceptDaysLimit

  const jdStep = jdDone ? 'done' : 'current'
  const kpiStep = !jdDone ? 'pending' : kpiLive ? 'done' : 'current'
  const acceptStep = !kpiLive ? 'pending' : kpiAccepted ? 'done' : kpiAcceptOverdue ? 'overdue' : 'current'
  const goalComplete = jdDone && kpiLive && kpiAccepted

  // Performance review 4 steps: Manager -> Employee -> HR -> Final
  const revStatus = row.reviewStatus || 'NOT_STARTED'
  const isCurrentSettingsCycle = !activeCycle?.id || activeCycle.id === settings?.id
  const cycleEnd = isCurrentSettingsCycle ? (settings?.end || activeCycle?.end) : (activeCycle?.end || settings?.end)
  const hrOpensOn = isCurrentSettingsCycle
    ? (settings?.reviewDate || addIsoDays(cycleEnd, -3))
    : addIsoDays(cycleEnd, -3)
  const hrDeadline = isCurrentSettingsCycle
    ? (settings?.reviewEndDate || cycleEnd)
    : cycleEnd
  const managerDone = revStatus === 'SUBMITTED' || revStatus === 'RELEASED'
  const managerOverdueDays = kpiLive && !managerDone && hrDeadline ? daysBetween(hrDeadline, todayStr) : 0
  const managerOverdue = managerOverdueDays > 0
  const reviewOpen = kpiLive

  const empAckDone = Boolean(row.reviewAcknowledgedAt)
  const empAckRef = row.reviewReleasedAt || row.reviewSubmittedAt
  const empAckDays = (revStatus === 'RELEASED' && !empAckDone) ? daysBetween(empAckRef, todayStr) : 0
  const empAckOverdue = revStatus === 'RELEASED' && !empAckDone && empAckDays > ackDaysLimit

  const hrDone = revStatus === 'RELEASED'
  const hrOverdueDays = (revStatus === 'SUBMITTED' && hrDeadline) ? daysBetween(hrDeadline, todayStr) : 0
  const hrOverdue = revStatus === 'SUBMITTED' && hrOverdueDays > 0
  const finalDone = revStatus === 'RELEASED' && (empAckDone || !empAckOverdue)

  const mgrStep = !kpiLive ? 'pending' : managerDone ? 'done' : managerOverdue ? 'overdue' : reviewOpen ? 'current' : 'pending'
  const empStep = !managerDone ? 'pending' : empAckDone ? 'done' : revStatus === 'RELEASED' ? (empAckOverdue ? 'overdue' : 'current') : 'pending'
  const hrStep = !managerDone ? 'pending' : hrDone ? 'done' : hrOverdue ? 'overdue' : revStatus === 'SUBMITTED' ? 'current' : 'pending'
  const finalStep = finalDone ? 'done' : 'pending'

  const hasOverdue = kpiAcceptOverdue || managerOverdue || hrOverdue || empAckOverdue
  const reviewInProgress = kpiLive && !finalDone && (managerDone || reviewOpen || managerOverdue)

  const cycleParam = isAnnual
    ? '&cycle=annual'
    : (activeCycle?.id && activeCycle.id !== settings?.id ? `&cycle=${encodeURIComponent(activeCycle.id)}` : '')
  const kpiUrl = `/performance/employees/${row.id}?section=kpis&tab=kpis${cycleParam}`

  let nextAction = {
    label: 'Open record →',
    tone: 'purple-outline',
    waiting: 'In progress',
    type: 'link',
    to: isAnnual ? kpiUrl : `/performance/employees/${row.id}`,
  }

  if (!jdDone) {
    nextAction = {
      label: 'Assign JD →',
      tone: 'purple-outline',
      waiting: 'Waiting on HR / manager to assign JD',
      type: 'link',
      to: `/performance/employees/${row.id}`,
    }
  } else if (!kpiLive) {
    nextAction = {
      label: 'Create KPIs →',
      tone: 'purple-outline',
      waiting: 'Waiting on manager to share KPIs',
      type: 'link',
      to: `/performance/employees/${row.id}?section=kpis&tab=kpis`,
    }
  } else if (!kpiAccepted) {
    nextAction = kpiAcceptOverdue
      ? {
          label: 'Escalate to HR →',
          tone: 'red',
          waiting: `Overdue · moved to HR (${kpiAcceptDays} days)`,
          type: 'link',
          to: `/performance/employees/${row.id}?section=kpis&tab=kpis`,
        }
      : {
          label: 'Send reminder →',
          tone: 'purple-outline',
          waiting: 'Waiting on employee to accept KPIs',
          type: 'remind',
          target: 'EMPLOYEE',
        }
  } else if (!managerDone && (reviewOpen || managerOverdue)) {
    nextAction = managerOverdue
      ? {
          label: 'Complete review →',
          tone: 'red',
          waiting: `Waiting on manager · ${managerOverdueDays} ${managerOverdueDays === 1 ? 'day' : 'days'} overdue`,
          type: 'link',
          to: `/performance/employees/${row.id}?section=kpis&tab=kpis`,
        }
      : {
          label: 'Send reminder →',
          tone: 'purple-outline',
          waiting: 'Waiting on manager to submit review',
          type: 'remind',
          target: 'MANAGER',
        }
  } else if (revStatus === 'SUBMITTED') {
    nextAction = hrOverdue
      ? {
          label: 'Approve review →',
          tone: 'red',
          waiting: `Waiting on HR · ${hrOverdueDays} ${hrOverdueDays === 1 ? 'day' : 'days'} overdue${hrDeadline ? ` (due ${dayText(hrDeadline)})` : ''}`,
          type: 'link',
          to: `/performance/employees/${row.id}?section=kpis&tab=kpis`,
        }
      : {
          label: 'Approve review →',
          tone: 'purple-outline',
          waiting: hrOpensOn && hrDeadline ? `Waiting on HR · ${dayText(hrOpensOn)} – ${dayText(hrDeadline)}` : 'Waiting on HR to approve & share',
          type: 'link',
          to: `/performance/employees/${row.id}?section=kpis&tab=kpis`,
        }
  } else if (revStatus === 'RELEASED' && !empAckDone) {
    nextAction = empAckOverdue
      ? {
          label: 'Escalate to HR →',
          tone: 'red',
          waiting: `Employee ack overdue · moved to HR (${empAckDays}d)`,
          type: 'link',
          to: `/performance/employees/${row.id}?section=kpis&tab=kpis`,
        }
      : {
          label: 'Send reminder →',
          tone: 'purple-outline',
          waiting: 'Waiting on employee to acknowledge',
          type: 'remind',
          target: 'EMPLOYEE',
        }
  } else if (finalDone) {
    nextAction = {
      label: isAnnual ? 'View annual appraisal →' : 'View final review →',
      tone: 'green',
      waiting: 'Final appraisal ready',
      type: 'link',
      to: kpiUrl,
    }
  } else {
    nextAction = {
      label: 'View KPIs →',
      tone: 'purple-outline',
      waiting: `Tracking progress · review ${dayText(settings?.reviewDate)}`,
      type: 'link',
      to: kpiUrl,
    }
  }

  return {
    goalComplete,
    reviewInProgress,
    hasOverdue,
    finalReady: finalDone,
    goalSteps: [
      { label: 'JD', state: jdStep },
      { label: 'KPIs', state: kpiStep },
      { label: 'Accepted', state: acceptStep },
    ],
    reviewSteps: [
      { label: 'Manager', state: mgrStep },
      { label: 'Employee', state: empStep },
      { label: 'HR', state: hrStep },
      { label: 'Final', state: finalStep },
    ],
    progressPill: dominantProgressPill(row),
    pct: row.kpiCompletionPct ?? 0,
    nextAction,
  }
}

export default function PerformanceHome() {
  const [selectedCycleId, setSelectedCycleId] = useState('')
  const overviewPath = selectedCycleId ? `/overview?cycleId=${encodeURIComponent(selectedCycleId)}` : '/overview'
  const resource = usePerformance(overviewPath)
  const { data } = resource
  const [params] = useSearchParams()
  const view = params.get('viewAs') || 'HR'
  const [teamFilter, setTeamFilter] = useState('')
  const [searchQuery, setSearchQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [remindingId, setRemindingId] = useState(null)

  const todayStr = useMemo(
    () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dubai', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()),
    [],
  )

  const cycles = data?.cycles || []
  const effectiveCycleId = selectedCycleId || data?.activeCycleId || data?.settings?.id || ''
  const activeCycle = cycles.find(c => c.id === effectiveCycleId) || {
    start: data?.settings?.start,
    end: data?.settings?.end,
    label: data?.settings?.start ? `${dayText(data.settings.start)} – ${dayText(data.settings.end)}` : 'Current cycle',
    annual: Boolean(data?.annualView),
  }

  const allEmployees = data?.employees || []
  const scoped = useMemo(
    () => performancePeople(allEmployees, data?.hr ? view : 'HR', data?.selfId),
    [allEmployees, data?.hr, data?.selfId, view],
  )
  const teams = useMemo(
    () => [...new Set(scoped.map(e => e.department).filter(Boolean))].sort(),
    [scoped],
  )
  const filtered = useMemo(
    () => scoped.filter(e => {
      if (teamFilter && e.department !== teamFilter) return false
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase()
        const hay = `${e.name || ''} ${e.designation || ''} ${e.department || ''} ${e.manager || ''}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    }),
    [scoped, teamFilter, searchQuery],
  )

  const enriched = useMemo(
    () => filtered.map(row => ({
      row,
      journey: computeJourney(row, data?.settings, activeCycle, todayStr, Boolean(activeCycle?.annual)),
    })),
    [filtered, data?.settings, activeCycle, todayStr],
  )

  const displayed = useMemo(
    () => enriched.filter(({ journey }) => {
      if (statusFilter === 'overdue') return journey.hasOverdue
      if (statusFilter === 'action') return !journey.finalReady
      if (statusFilter === 'done') return journey.finalReady
      return true
    }),
    [enriched, statusFilter],
  )

  if (!data) return <LoadState {...resource} />
  if (!data.editor && data.selfId) {
    return <Navigate replace to={`/performance/employees/${data.selfId}?section=kpis&tab=kpis`} />
  }

  const goalCompleteCount = enriched.filter(x => x.journey.goalComplete).length
  const reviewsInProgressCount = enriched.filter(x => x.journey.reviewInProgress).length
  const overdueCount = enriched.filter(x => x.journey.hasOverdue).length
  const finalReadyCount = enriched.filter(x => x.journey.finalReady).length

  const sendReminder = async (employeeId, target, name) => {
    setRemindingId(employeeId)
    try {
      const res = await api.post(`/smart-performance/employees/${employeeId}/remind`, { target })
      toast.success(`Reminder sent to ${res.data?.recipient || name}`)
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not send reminder')
    } finally {
      setRemindingId(null)
    }
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#6854E8]">
            Performance / Overview
          </p>
          <h1 className="mt-0.5 text-2xl font-bold tracking-tight text-[#0F172A]">
            Performance journey
          </h1>
          <p className="mt-0.5 text-xs text-[#64748B]">
            Where each person is, from JD to final appraisal · {dayText(activeCycle.start)} – {dayText(activeCycle.end)} · {data.company}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-2">
            <span className="text-xs font-medium text-[#64748B]">Review cycle</span>
            <select
              aria-label="Review cycle"
              value={effectiveCycleId}
              onChange={e => setSelectedCycleId(e.target.value)}
              className="rounded-xl border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-semibold text-[#0F172A] focus:border-[#6854E8] focus:outline-none"
            >
              {cycles.map(c => (
                <option key={c.id} value={c.id}>{c.label}</option>
              ))}
            </select>
          </div>
          <select
            aria-label="Filter by team"
            value={teamFilter}
            onChange={e => setTeamFilter(e.target.value)}
            className="rounded-xl border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-semibold text-[#334155] focus:border-[#6854E8] focus:outline-none"
          >
            <option value="">All teams</option>
            {teams.map(t => <option key={t} value={t}>{t}</option>)}
          </select>
        </div>
      </header>

      {/* 4 Summary Cards */}
      <section className="grid grid-cols-2 gap-3.5 lg:grid-cols-4">
        <div className={`${panel} p-4`}>
          <p className="text-xs font-medium text-[#64748B]">Goal setting complete</p>
          <p className="mt-1.5 text-2xl font-bold text-[#0F172A] tabular-nums">
            {goalCompleteCount} <span className="text-sm font-semibold text-[#64748B]">/ {enriched.length}</span>
          </p>
        </div>
        <div className={`${panel} p-4`}>
          <p className="text-xs font-medium text-[#64748B]">Reviews in progress</p>
          <p className="mt-1.5 text-2xl font-bold text-[#0F172A] tabular-nums">{reviewsInProgressCount}</p>
        </div>
        <div className={`${panel} p-4`}>
          <p className="text-xs font-medium text-[#64748B]">Overdue steps</p>
          <p className={`mt-1.5 text-2xl font-bold tabular-nums ${overdueCount > 0 ? 'text-[#DC2626]' : 'text-[#0F172A]'}`}>
            {overdueCount}
          </p>
        </div>
        <div className={`${panel} p-4`}>
          <p className="text-xs font-medium text-[#64748B]">Final appraisals ready</p>
          <p className="mt-1.5 text-2xl font-bold text-[#15803D] tabular-nums">
            {finalReadyCount} <span className="text-sm font-semibold text-[#64748B]">/ {enriched.length}</span>
          </p>
        </div>
      </section>

      {/* 5-Column Journey Table */}
      <section className={`${panel} overflow-hidden`}>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] bg-[#F8FAFC]/60 px-4 py-3 sm:px-5">
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              ['all', `All (${enriched.length})`],
              ['action', `In progress (${enriched.filter(x => !x.journey.finalReady).length})`],
              ['overdue', `Overdue (${overdueCount})`],
              ['done', `Finalized (${finalReadyCount})`],
            ].map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setStatusFilter(id)}
                className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
                  statusFilter === id
                    ? 'bg-[#6854E8] text-white'
                    : 'bg-white text-[#475569] ring-1 ring-[#E2E8F0] hover:text-[#0F172A]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <input
            type="search"
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            placeholder="Search people, roles…"
            aria-label="Search employees"
            className="w-full rounded-xl border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#6854E8] focus:outline-none sm:w-56"
          />
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[940px] border-collapse text-left">
            <thead>
              <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[10.5px] font-bold uppercase tracking-wider text-[#64748B]">
                <th className="px-5 py-3">Employee</th>
                <th className="px-4 py-3">1 · Goal setting</th>
                <th className="px-4 py-3">2 · KPI progress</th>
                <th className="px-4 py-3">3 · Performance review</th>
                <th className="px-5 py-3 text-right">Next action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9]">
              {displayed.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-5 py-10 text-center text-sm text-[#94A3B8]">
                    No employees found for this filter.
                  </td>
                </tr>
              ) : (
                displayed.map(({ row, journey }) => (
                  <tr key={row.id} className="transition-colors hover:bg-[#F8FAFC]/70">
                    {/* Col 1: Employee + Q1-Q4 tags */}
                    <td className="px-5 py-4 align-middle">
                      <div className="flex items-start gap-3">
                        <PerformanceAvatar person={row} size="md" />
                        <div className="min-w-0">
                          <Link
                            to={activeCycle?.annual ? `/performance/employees/${row.id}?section=kpis&tab=kpis&cycle=annual` : `/performance/employees/${row.id}`}
                            className="block truncate text-sm font-semibold text-[#0F172A] hover:text-[#6854E8]"
                          >
                            {row.name}
                          </Link>
                          <p className="truncate text-xs text-[#64748B]">
                            {[row.designation, row.department].filter(Boolean).join(' · ') || 'Employee'}
                          </p>
                          <div className="mt-1.5 flex flex-wrap items-center gap-1">
                            {(row.cycleBadges || []).map(b => (
                              <span
                                key={b.id}
                                title={`${b.shortLabel}${b.finalRating ? ` · Rating ${b.finalRating}` : ''}`}
                                className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                                  b.state === 'DONE'
                                    ? 'bg-[#DCFCE7] text-[#15803D]'
                                    : b.state === 'CURRENT'
                                      ? 'bg-[#EDE9FE] text-[#6854E8]'
                                      : 'bg-[#F1F5F9] text-[#64748B]'
                                }`}
                              >
                                {b.shortLabel}
                              </span>
                            ))}
                          </div>
                        </div>
                      </div>
                    </td>

                    {/* Col 2: 1 · Goal setting (JD, KPIs, Accepted) */}
                    <td className="px-4 py-4 align-middle">
                      <div className="relative flex w-44 items-start justify-between">
                        <div className="absolute left-3 right-3 top-3 h-[2px] bg-[#E2E8F0]" />
                        {journey.goalSteps.map(step => (
                          <StepNode key={step.label} label={step.label} state={step.state} />
                        ))}
                      </div>
                    </td>

                    {/* Col 3: 2 · KPI progress */}
                    <td className="px-4 py-4 align-middle">
                      <div className="w-40 space-y-1.5">
                        <div className="flex items-center gap-2.5">
                          <div className="h-2 flex-1 overflow-hidden rounded-full bg-[#F1F5F9]">
                            <div
                              className="h-full rounded-full bg-[#6854E8] transition-all duration-300"
                              style={{ width: `${Math.min(100, Math.max(0, journey.pct))}%` }}
                            />
                          </div>
                          <span className="text-xs font-semibold text-[#6854E8] tabular-nums">{journey.pct}%</span>
                        </div>
                        <span className={`inline-block rounded-full border px-2.5 py-0.5 text-[10.5px] font-semibold ${journey.progressPill.cls}`}>
                          {journey.progressPill.label}
                        </span>
                      </div>
                    </td>

                    {/* Col 4: 3 · Performance review (Manager, Employee, HR, Final) */}
                    <td className="px-4 py-4 align-middle">
                      <div className="space-y-1.5">
                        {activeCycle?.annual && (
                          <p className="text-[10.5px] font-medium text-[#64748B]">
                            Year appraisal · {row.annualCyclesDone || 0}/{row.annualCyclesTotal || 0} cycles
                            {row.annualAvgRating ? ` · Avg ${row.annualAvgRating}` : ''}
                          </p>
                        )}
                        <div className="relative flex w-56 items-start justify-between">
                          <div className="absolute left-3 right-3 top-3 h-[2px] bg-[#E2E8F0]" />
                          {journey.reviewSteps.map(step => (
                            <StepNode key={step.label} label={step.label} state={step.state} />
                          ))}
                        </div>
                      </div>
                    </td>

                    {/* Col 5: Next action */}
                    <td className="px-5 py-4 text-right align-middle">
                      <div className="inline-flex flex-col items-end gap-1">
                        {journey.nextAction.type === 'remind' ? (
                          <button
                            type="button"
                            disabled={remindingId === row.id}
                            onClick={() => sendReminder(row.id, journey.nextAction.target, row.name)}
                            className="rounded-xl border border-[#6854E8]/35 bg-white px-3.5 py-1.5 text-xs font-semibold text-[#6854E8] transition-colors hover:bg-[#6854E8] hover:text-white disabled:opacity-50"
                          >
                            {remindingId === row.id ? 'Sending…' : journey.nextAction.label}
                          </button>
                        ) : (
                          <Link
                            to={journey.nextAction.to}
                            className={`inline-flex items-center rounded-xl px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                              journey.nextAction.tone === 'red'
                                ? 'bg-[#DC2626] text-white hover:bg-[#B91C1C]'
                                : journey.nextAction.tone === 'green'
                                  ? 'border border-[#BBF7D0] bg-[#DCFCE7] text-[#15803D] hover:bg-[#BBF7D0]'
                                  : 'border border-[#6854E8]/35 bg-white text-[#6854E8] hover:bg-[#6854E8] hover:text-white'
                            }`}
                          >
                            {journey.nextAction.label}
                          </Link>
                        )}
                        <span className={`max-w-[190px] text-[10.5px] leading-tight ${
                          journey.nextAction.tone === 'red' ? 'font-medium text-[#DC2626]' : 'text-[#64748B]'
                        }`}>
                          {journey.nextAction.waiting}
                        </span>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Footer Legend */}
      <footer className="flex flex-wrap items-center gap-4 text-xs text-[#64748B]">
        <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-[#16A34A]" />Done</span>
        <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full border-2 border-[#6854E8] bg-white" />Current step</span>
        <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-[#DC2626]" />Overdue</span>
        <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full border border-[#CBD5E1] bg-white" />Not started</span>
        <span className="text-[#94A3B8]">· Q1–Q4 tags show this year&apos;s review cycles</span>
      </footer>
    </div>
  )
}
