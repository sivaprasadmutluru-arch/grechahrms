import { useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  AlertTriangle,
  Building2,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  FileCheck2,
  ListFilter,
  MapPin,
  RefreshCw,
  Search,
  ShieldAlert,
  Smartphone,
  Sparkles,
  Umbrella,
  Users,
  X,
  XCircle,
} from 'lucide-react'
import api from '../../services/api'
import useAuth from '../../hooks/useAuth'
import Avatar from '../../components/common/Avatar'
import Modal from '../../components/common/Modal'
import Spinner from '../../components/common/Spinner'
import { formatAttendanceTime, formatDate } from '../../utils/formatters'
import { dayLabels, historyRows, summarize, sourceLabel, locationLabel, duration, isMissingCheckout } from './employeeAttendanceHistory'

const today = () =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Dubai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date())

const months = Array.from({ length: 12 }, (_, i) =>
  new Intl.DateTimeFormat('en', { month: 'long', timeZone: 'UTC' }).format(new Date(Date.UTC(2026, i, 1))),
)

const weekdayShort = dateStr => {
  if (!dateStr) return ''
  try {
    return new Intl.DateTimeFormat('en-GB', { weekday: 'short', timeZone: 'Asia/Dubai' }).format(
      new Date(`${dateStr}T12:00:00+04:00`),
    )
  } catch {
    return ''
  }
}

const glassCard =
  'rounded-2xl border border-[#E2E8F0] bg-white/95 shadow-[0_1px_3px_rgba(15,23,42,0.04)]'

const BADGE_STYLES = {
  present: 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200/80',
  irregular: 'bg-amber-50 text-amber-800 ring-1 ring-amber-200/80',
  absent: 'bg-rose-50 text-rose-700 ring-1 ring-rose-200/80',
  on_leave: 'bg-indigo-50 text-indigo-700 ring-1 ring-indigo-200/80',
  weekly_off: 'bg-slate-100 text-slate-600 ring-1 ring-slate-200/80',
  holiday: 'bg-sky-50 text-sky-700 ring-1 ring-sky-200/80',
  exempt: 'bg-violet-50 text-violet-700 ring-1 ring-violet-200/80',
  pending: 'bg-blue-50 text-blue-700 ring-1 ring-blue-200/80',
  future: 'bg-slate-50 text-slate-400 ring-1 ring-slate-200/60',
  not_employed: 'bg-slate-50 text-slate-400 ring-1 ring-slate-200/60',
  after_exit: 'bg-slate-50 text-slate-400 ring-1 ring-slate-200/60',
}

const DOT_COLORS = {
  present: 'bg-emerald-500',
  irregular: 'bg-amber-500',
  absent: 'bg-rose-500',
  on_leave: 'bg-indigo-500',
  weekly_off: 'bg-slate-400',
  holiday: 'bg-sky-500',
  exempt: 'bg-violet-500',
  pending: 'bg-blue-500',
}

const CALENDAR_TILE = {
  present: 'border-emerald-200/90 bg-emerald-50/55 hover:border-emerald-300 hover:bg-emerald-50',
  irregular: 'border-amber-200/90 bg-amber-50/65 hover:border-amber-300 hover:bg-amber-50',
  absent: 'border-rose-200/90 bg-rose-50/60 hover:border-rose-300 hover:bg-rose-50',
  on_leave: 'border-indigo-200/90 bg-indigo-50/60 hover:border-indigo-300 hover:bg-indigo-50',
  weekly_off: 'border-slate-200/80 bg-slate-50/75 hover:border-slate-300 hover:bg-slate-100/70',
  holiday: 'border-sky-200/90 bg-sky-50/65 hover:border-sky-300 hover:bg-sky-50',
  exempt: 'border-violet-200/90 bg-violet-50/60 hover:border-violet-300 hover:bg-violet-50',
  pending: 'border-blue-200/90 bg-blue-50/55 hover:border-blue-300 hover:bg-blue-50',
  future: 'border-slate-100 bg-slate-50/40 text-slate-400 hover:border-slate-200',
  not_employed: 'border-slate-100 bg-slate-50/40 text-slate-400',
  after_exit: 'border-slate-100 bg-slate-50/40 text-slate-400',
}

const time = (local, utc) => (local || utc ? formatAttendanceTime(local, utc) : '—')

function StatusBadge({ day, size = 'sm' }) {
  const type = day?.dayType
  const dot = DOT_COLORS[type]
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full font-semibold ${
        size === 'md' ? 'px-3 py-1 text-xs' : 'px-2.5 py-0.5 text-[11.5px]'
      } ${BADGE_STYLES[type] || 'bg-slate-100 text-slate-600'}`}
    >
      {dot && <span className={`h-1.5 w-1.5 rounded-full ${dot}`} aria-hidden="true" />}
      {dayLabels[type] || type || 'Unknown'}
    </span>
  )
}

// Discard stale responses immediately on company, employee or period changes.
function useRead(path, params, companyId, refresh) {
  const key = path ? JSON.stringify([path, params, companyId, refresh]) : ''
  const [state, setState] = useState({ key: '', data: null, error: '' })
  useEffect(() => {
    if (!key) return
    const controller = new AbortController()
    api
      .get(path, { params, signal: controller.signal, headers: { 'X-Company-Id': companyId } })
      .then(({ data }) => {
        if (!controller.signal.aborted) setState({ key, data, error: '' })
      })
      .catch(error => {
        if (!controller.signal.aborted) {
          setState({
            key,
            data: null,
            error:
              error.response?.status === 403
                ? 'You do not have access to this employee in the selected company.'
                : 'Unable to load attendance. Please retry.',
          })
        }
      })
    return () => controller.abort()
    // Request identity is fully represented by key.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
  return state.key === key ? state : { data: null, error: '', loading: !!key }
}

export default function EmployeeAttendanceHistoryPage() {
  const { effectiveCompanyId, user, isPlatformAdmin } = useAuth()
  if (!isPlatformAdmin()) {
    return (
      <div
        role="alert"
        className="mx-auto max-w-2xl rounded-2xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-900"
      >
        This workspace is available to Platform Super Admins. Managers can use My Team Attendance.
      </div>
    )
  }
  if (!effectiveCompanyId) {
    return (
      <main className={`${glassCard} mx-auto max-w-2xl p-10 text-center`}>
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#EFF6FF] text-[#2563EB]">
          <Building2 className="h-6 w-6" />
        </div>
        <h1 className="mt-4 text-xl font-bold text-[#0F172A]">Employee Attendance History</h1>
        <p className="mt-2 text-sm text-[#64748B]">
          Select a company in the top bar to browse employee attendance records and exports.
        </p>
      </main>
    )
  }
  return <Workspace key={`${user?.userId ?? user?.id}:${effectiveCompanyId}`} companyId={effectiveCompanyId} />
}

function Workspace({ companyId }) {
  const [params, setParams] = useSearchParams()
  const current = today()
  const currentYear = Number(current.slice(0, 4))
  const currentMonth = Number(current.slice(5, 7))

  const [employeeId, setEmployeeId] = useState(() => {
    const id = params.get('employeeId') || ''
    return params.get('companyId') === String(companyId) && /^[1-9]\d*$/.test(id) && Number.isSafeInteger(Number(id))
      ? id
      : ''
  })
  const [pickerOpen, setPickerOpen] = useState(false)
  const [search, setSearch] = useState('')
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(0)
  const [year, setYear] = useState(currentYear)
  const [month, setMonth] = useState(currentMonth)
  const [mode, setMode] = useState('month') // 'month' | 'year'
  const [viewTab, setViewTab] = useState('records') // 'records' | 'calendar'
  const [hideFuture, setHideFuture] = useState(true)
  const [status, setStatus] = useState('')
  const [date, setDate] = useState('')
  const [refresh, setRefresh] = useState(0)
  const [exporting, setExporting] = useState(false)
  const [exportError, setExportError] = useState('')
  const exportRequest = useRef(null)
  const pickerRef = useRef(null)

  useEffect(() => () => exportRequest.current?.abort(), [])

  useEffect(() => {
    const timer = setTimeout(() => {
      setQuery(search)
      setPage(0)
    }, 250)
    return () => clearTimeout(timer)
  }, [search])

  // Close employee picker popover on outside click or Escape
  useEffect(() => {
    if (!pickerOpen) return
    function onPointerDown(e) {
      if (pickerRef.current && !pickerRef.current.contains(e.target)) {
        setPickerOpen(false)
      }
    }
    function onKeyDown(e) {
      if (e.key === 'Escape') setPickerOpen(false)
    }
    document.addEventListener('mousedown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('mousedown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [pickerOpen])

  const people = useRead('/attendance/history/employees', { companyId, search: query, page }, companyId, refresh)
  const employeeList = useMemo(() => people.data?.content || [], [people.data])

  // Auto-select the first employee on load so the screen immediately displays clean data
  useEffect(() => {
    if (!employeeId && !query && employeeList.length > 0) {
      const firstId = String(employeeList[0].id)
      setEmployeeId(firstId)
      setParams({ employeeId: firstId, companyId: String(companyId) }, { replace: true })
    }
  }, [employeeId, query, employeeList, companyId, setParams])

  const base = employeeId ? `/attendance/history/employees/${employeeId}` : null
  const period = { companyId, year, ...(mode === 'month' ? { month } : {}) }
  const history = useRead(base, period, companyId, refresh)
  const rows = useMemo(() => historyRows(history.data), [history.data])
  const summary = useMemo(() => summarize(rows), [rows])

  const visible = useMemo(() => {
    return rows.filter(day => {
      if (hideFuture && !status && (day.dayType === 'future' || day.dayType === 'not_employed' || day.dayType === 'after_exit')) {
        return false
      }
      if (!status) return true
      return status === 'missing' ? isMissingCheckout(day, current) : day.dayType === status
    })
  }, [rows, status, hideFuture, current])

  const selected = rows.find(day => day.date === date)
  const details = useRead(selected && date <= current ? `${base}/day` : null, { companyId, date }, companyId, refresh)
  const person = history.data?.employee || employeeList.find(e => String(e.id) === String(employeeId))

  const currentIdx = employeeList.findIndex(e => String(e.id) === String(employeeId))
  const prevEmp = currentIdx > 0 ? employeeList[currentIdx - 1] : null
  const nextEmp = currentIdx >= 0 && currentIdx < employeeList.length - 1 ? employeeList[currentIdx + 1] : null

  const totalWorkDays = summary.present + summary.irregular + summary.absent
  const attendancePct = totalWorkDays > 0 ? Math.round(((summary.present + summary.irregular) / totalWorkDays) * 100) : null
  const workedDaysCount = summary.present + summary.irregular
  const avgDailyHours = workedDaysCount > 0 ? summary.hours / workedDaysCount : null
  const totalPages = Math.max(1, Math.ceil((people.data?.totalElements ?? 0) / 30))

  function choose(id) {
    exportRequest.current?.abort()
    setExporting(false)
    setEmployeeId(String(id))
    setDate('')
    setStatus('')
    setExportError('')
    setPickerOpen(false)
    setParams({ employeeId: String(id), companyId: String(companyId) }, { replace: true })
  }

  function changePeriod(update) {
    exportRequest.current?.abort()
    setExporting(false)
    setDate('')
    setExportError('')
    update()
  }

  function stepMonth(delta) {
    changePeriod(() => {
      let nextMonth = month + delta
      let nextYear = year
      if (nextMonth < 1) {
        nextMonth = 12
        nextYear = Math.max(1900, year - 1)
      } else if (nextMonth > 12) {
        if (year >= currentYear) return
        nextMonth = 1
        nextYear = year + 1
      }
      setYear(nextYear)
      setMonth(nextMonth)
    })
  }

  function toggleStatusFilter(next) {
    setStatus(prev => (prev === next ? '' : next))
    if (mode === 'month') setViewTab('records')
  }

  async function exportHistory() {
    if (exporting || (exportRequest.current && !exportRequest.current.signal.aborted)) return
    const controller = new AbortController()
    exportRequest.current = controller
    setExporting(true)
    setExportError('')
    try {
      const response = await api.get(`${base}/export`, {
        params: period,
        signal: controller.signal,
        responseType: 'blob',
        headers: { 'X-Company-Id': companyId },
      })
      if (controller.signal.aborted) return
      const url = URL.createObjectURL(response.data)
      const link = document.createElement('a')
      link.href = url
      link.download = `attendance-${employeeId}-${year}${mode === 'month' ? `-${String(month).padStart(2, '0')}` : ''}.xlsx`
      link.click()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch {
      if (!controller.signal.aborted) setExportError('Export failed. Please retry.')
    } finally {
      if (exportRequest.current === controller) {
        exportRequest.current = null
        setExporting(false)
      }
    }
  }

  const primaryCards = [
    {
      key: 'present',
      label: 'Present',
      value: summary.present,
      hint: attendancePct != null ? `${attendancePct}% attendance rate` : 'Regular full days',
      Icon: CheckCircle2,
      iconBg: 'bg-emerald-50 text-emerald-600',
      activeRing: 'border-emerald-400 bg-emerald-50/35 ring-2 ring-emerald-200',
    },
    {
      key: 'irregular',
      label: 'Irregular',
      value: summary.irregular,
      hint: 'Late / early / short hours',
      Icon: AlertTriangle,
      iconBg: 'bg-amber-50 text-amber-600',
      activeRing: 'border-amber-400 bg-amber-50/35 ring-2 ring-amber-200',
    },
    {
      key: 'absent',
      label: 'Absent',
      value: summary.absent,
      hint: 'Unexcused absences',
      Icon: XCircle,
      iconBg: 'bg-rose-50 text-rose-600',
      activeRing: 'border-rose-400 bg-rose-50/35 ring-2 ring-rose-200',
    },
    {
      key: 'on_leave',
      label: 'On Leave',
      value: summary.on_leave,
      hint: 'Approved leave days',
      Icon: Umbrella,
      iconBg: 'bg-indigo-50 text-indigo-600',
      activeRing: 'border-indigo-400 bg-indigo-50/35 ring-2 ring-indigo-200',
    },
    {
      key: null,
      label: 'Worked Time',
      value: duration(summary.hours),
      hint: avgDailyHours != null ? `Avg ${duration(avgDailyHours)} / worked day` : 'Total logged hours',
      Icon: Clock,
      iconBg: 'bg-[#EFF6FF] text-[#2563EB]',
      activeRing: '',
    },
  ]

  const quickFilters = [
    ['', 'All', hideFuture ? rows.filter(d => !['future', 'not_employed', 'after_exit'].includes(d.dayType)).length : rows.length],
    ['present', 'Present', summary.present],
    ['irregular', 'Irregular', summary.irregular],
    ['absent', 'Absent', summary.absent],
    ['on_leave', 'Leave', summary.on_leave],
    ['holiday', 'Holiday', summary.holiday],
    ['weekly_off', 'Week off', summary.weekly_off],
    ...(summary.missing > 0 ? [['missing', 'Missing checkout', summary.missing]] : []),
  ]

  const canStepNextMonth = year < currentYear || month < 12

  return (
    <main className="mx-auto max-w-[1440px] space-y-5">
      {/* Executive Page Header */}
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#2563EB]">
            Attendance / Employee History
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#0F172A] sm:text-[26px]">
            Employee Attendance History
          </h1>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[#64748B]">
            <span>Inspect daily records, monthly calendars, yearly trends, GPS punch logs, and regularisations.</span>
            <span className="inline-flex items-center gap-1 rounded-full border border-[#E2E8F0] bg-white px-2.5 py-0.5 font-medium text-[#334155]">
              <Clock className="h-3 w-3 text-[#2563EB]" />
              Asia/Dubai (GST)
            </span>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setRefresh(v => v + 1)}
            className="inline-flex items-center gap-2 rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2 text-xs font-semibold text-[#334155] shadow-2xs transition-colors hover:border-[#93C5FD] hover:bg-[#F8FAFC] hover:text-[#1D4ED8]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${history.loading || people.loading ? 'animate-spin text-[#2563EB]' : ''}`} />
            Refresh
          </button>
          <button
            type="button"
            disabled={!history.data || exporting}
            onClick={exportHistory}
            className="inline-flex items-center gap-2 rounded-xl bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-[#1D4ED8] disabled:cursor-not-allowed disabled:opacity-45"
          >
            <Download className="h-3.5 w-3.5" />
            {exporting ? 'Exporting…' : 'Export Excel'}
          </button>
        </div>
      </header>

      {exportError && (
        <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800">
          {exportError}
        </div>
      )}

      {/* Unified Full-Width Employee Switcher & Period Control Bar */}
      <section className={`${glassCard} p-4 sm:p-5`} aria-label="Employee and period controls">
        <div className="flex flex-wrap items-center justify-between gap-4">
          {/* Searchable Employee Selector + Prev/Next Quick Switch */}
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2.5">
            <div ref={pickerRef} className="relative w-full max-w-md">
              <button
                type="button"
                aria-haspopup="listbox"
                aria-expanded={pickerOpen}
                onClick={() => setPickerOpen(o => !o)}
                className={`flex w-full items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-left transition-all ${
                  pickerOpen
                    ? 'border-[#2563EB] bg-white ring-2 ring-[#2563EB]/20'
                    : 'border-[#CBD5E1] bg-[#F8FAFC] hover:border-[#93C5FD] hover:bg-white'
                }`}
              >
                <div className="flex min-w-0 items-center gap-3">
                  {person ? (
                    <Avatar name={person.name || 'Employee'} src={person.photoPath} size="md" className="shrink-0" />
                  ) : (
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#EFF6FF] text-[#2563EB]">
                      <Users className="h-4 w-4" />
                    </span>
                  )}
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="truncate text-sm font-bold text-[#0F172A]">
                        {person?.name || (people.loading ? 'Loading employees…' : 'Select an employee')}
                      </span>
                      {person && (
                        <span
                          className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            person.active
                              ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200'
                              : 'bg-slate-200 text-slate-600'
                          }`}
                        >
                          {person.active ? 'Active' : 'Inactive'}
                        </span>
                      )}
                    </div>
                    <p className="truncate text-xs text-[#64748B]">
                      {person
                        ? [person.badgeId, person.designation, person.department || 'No department'].filter(Boolean).join(' · ')
                        : `${people.data?.totalElements ?? 0} employees available`}
                    </p>
                  </div>
                </div>
                <ChevronDown
                  className={`h-4 w-4 shrink-0 text-[#64748B] transition-transform ${pickerOpen ? 'rotate-180 text-[#2563EB]' : ''}`}
                />
              </button>

              {/* Searchable Dropdown Popover */}
              {pickerOpen && (
                <div className="absolute left-0 z-40 mt-2 w-full overflow-hidden rounded-2xl border border-[#CBD5E1] bg-white shadow-xl">
                  <div className="border-b border-[#F1F5F9] p-3">
                    <div className="relative">
                      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#94A3B8]" />
                      <input
                        autoFocus
                        aria-label="Search employees"
                        value={search}
                        maxLength={100}
                        onChange={e => setSearch(e.target.value)}
                        placeholder="Search by name or employee ID…"
                        className="w-full rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] py-2 pl-9 pr-8 text-xs font-medium text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#2563EB] focus:bg-white focus:outline-none"
                      />
                      {search && (
                        <button
                          type="button"
                          aria-label="Clear search"
                          onClick={() => setSearch('')}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-[#94A3B8] hover:text-[#475569]"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                    <p className="mt-1.5 text-[11px] text-[#64748B]">
                      Showing {employeeList.length} of {people.data?.totalElements ?? 0} employees (includes inactive for audits)
                    </p>
                  </div>

                  <div className="max-h-72 divide-y divide-[#F1F5F9] overflow-y-auto p-1.5" role="listbox">
                    {people.loading && (
                      <div className="flex items-center justify-center gap-2 py-6 text-xs text-[#64748B]">
                        <Spinner />
                        <span>Loading employees…</span>
                      </div>
                    )}
                    {people.error && (
                      <p role="alert" className="p-3 text-xs text-rose-700">{people.error}</p>
                    )}
                    {employeeList.map(emp => {
                      const isSel = String(emp.id) === String(employeeId)
                      return (
                        <button
                          key={emp.id}
                          type="button"
                          role="option"
                          aria-selected={isSel}
                          onClick={() => choose(emp.id)}
                          className={`flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left transition-colors ${
                            isSel ? 'bg-[#EFF6FF] text-[#1D4ED8]' : 'hover:bg-[#F8FAFC]'
                          }`}
                        >
                          <Avatar name={emp.name} src={emp.photoPath} size="sm" className="shrink-0" />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5">
                              <span className={`truncate text-xs font-bold ${isSel ? 'text-[#1D4ED8]' : 'text-[#0F172A]'}`}>
                                {emp.name}
                              </span>
                              {!emp.active && (
                                <span className="rounded-full bg-slate-200 px-1.5 py-0.5 text-[9.5px] font-semibold text-slate-600">
                                  Inactive
                                </span>
                              )}
                            </div>
                            <p className="truncate text-[11px] text-[#64748B]">
                              {emp.badgeId || 'No ID'}{emp.department ? ` · ${emp.department}` : ''}
                            </p>
                          </div>
                          {isSel && <Check className="h-4 w-4 shrink-0 text-[#2563EB]" />}
                        </button>
                      )
                    })}
                    {!people.loading && employeeList.length === 0 && (
                      <p className="py-6 text-center text-xs text-[#64748B]">No matching employees found.</p>
                    )}
                  </div>

                  {totalPages > 1 && (
                    <div className="flex items-center justify-between border-t border-[#F1F5F9] bg-[#F8FAFC] px-3 py-2 text-xs">
                      <button
                        type="button"
                        disabled={!page || people.loading}
                        onClick={() => setPage(p => p - 1)}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1 font-semibold text-[#334155] hover:bg-[#EFF6FF] disabled:opacity-40"
                      >
                        <ChevronLeft className="h-3.5 w-3.5" />
                        Prev
                      </button>
                      <span className="font-medium text-[#64748B] tabular-nums">
                        Page {page + 1} / {totalPages}
                      </span>
                      <button
                        type="button"
                        disabled={people.loading || (page + 1) * 30 >= (people.data?.totalElements ?? 0)}
                        onClick={() => setPage(p => p + 1)}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1 font-semibold text-[#334155] hover:bg-[#EFF6FF] disabled:opacity-40"
                      >
                        Next
                        <ChevronRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Quick Prev / Next Employee Arrows */}
            {employeeList.length > 1 && (
              <div className="inline-flex items-center overflow-hidden rounded-xl border border-[#CBD5E1] bg-white">
                <button
                  type="button"
                  title={prevEmp ? `Previous: ${prevEmp.name}` : 'No previous employee'}
                  aria-label="Previous employee"
                  disabled={!prevEmp}
                  onClick={() => prevEmp && choose(prevEmp.id)}
                  className="p-2.5 text-[#475569] transition-colors hover:bg-[#EFF6FF] hover:text-[#1D4ED8] disabled:opacity-35"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <span className="border-x border-[#E2E8F0] px-2.5 text-[11.5px] font-semibold text-[#64748B] tabular-nums">
                  {currentIdx >= 0 ? `${currentIdx + 1} / ${employeeList.length}` : `${employeeList.length}`}
                </span>
                <button
                  type="button"
                  title={nextEmp ? `Next: ${nextEmp.name}` : 'No next employee'}
                  aria-label="Next employee"
                  disabled={!nextEmp}
                  onClick={() => nextEmp && choose(nextEmp.id)}
                  className="p-2.5 text-[#475569] transition-colors hover:bg-[#EFF6FF] hover:text-[#1D4ED8] disabled:opacity-35"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            )}
          </div>

          {/* Right Period Switcher Controls */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-1" role="group" aria-label="Period mode">
              {[
                ['month', 'Monthly'],
                ['year', 'Yearly'],
              ].map(([val, label]) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => changePeriod(() => setMode(val))}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-all ${
                    mode === val
                      ? 'bg-[#2563EB] text-white shadow-xs'
                      : 'text-[#475569] hover:text-[#0F172A]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <select
              aria-label="Year"
              value={year}
              onChange={e => changePeriod(() => setYear(Number(e.target.value)))}
              className="rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-semibold text-[#0F172A] focus:border-[#2563EB] focus:outline-none"
            >
              {Array.from({ length: currentYear - 1899 }, (_, i) => currentYear - i).map(y => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>

            {mode === 'month' && (
              <div className="inline-flex items-center overflow-hidden rounded-xl border border-[#CBD5E1] bg-white">
                <button
                  type="button"
                  aria-label="Previous month"
                  onClick={() => stepMonth(-1)}
                  className="p-2 text-[#475569] transition-colors hover:bg-[#EFF6FF] hover:text-[#1D4ED8]"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <select
                  aria-label="Month"
                  value={month}
                  onChange={e => changePeriod(() => setMonth(Number(e.target.value)))}
                  className="border-x border-[#E2E8F0] bg-white px-2.5 py-2 text-xs font-semibold text-[#0F172A] focus:outline-none"
                >
                  {months.map((name, i) => (
                    <option key={name} value={i + 1}>
                      {name}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  aria-label="Next month"
                  disabled={!canStepNextMonth}
                  onClick={() => stepMonth(1)}
                  className="p-2 text-[#475569] transition-colors hover:bg-[#EFF6FF] hover:text-[#1D4ED8] disabled:opacity-35"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            )}

            {mode === 'month' && (year !== currentYear || month !== currentMonth) && (
              <button
                type="button"
                onClick={() =>
                  changePeriod(() => {
                    setYear(currentYear)
                    setMonth(currentMonth)
                  })
                }
                className="rounded-xl border border-[#BFDBFE] bg-[#EFF6FF] px-3 py-2 text-xs font-semibold text-[#1D4ED8] hover:bg-[#DBEAFE]"
              >
                Today
              </button>
            )}
          </div>
        </div>

        {/* Metadata strip for selected employee */}
        {person?.joiningDate && (
          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-[#F1F5F9] pt-2.5 text-[11.5px] text-[#64748B]">
            <span>Company: <strong className="text-[#334155]">{person.company}</strong></span>
            <span>Joined: <strong className="text-[#334155]">{formatDate(person.joiningDate)}</strong></span>
            {person.exitDate && (
              <span>Exited: <strong className="text-rose-700">{formatDate(person.exitDate)}</strong></span>
            )}
          </div>
        )}
      </section>

      {/* Main Content Area */}
      {!employeeId ? (
        <section className={`${glassCard} flex flex-col items-center justify-center px-6 py-14 text-center`}>
          {people.loading ? (
            <div className="flex items-center gap-2 text-sm text-[#64748B]">
              <Spinner />
              <span>Loading employees…</span>
            </div>
          ) : (
            <>
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#EFF6FF] text-[#2563EB]">
                <Users className="h-6 w-6" />
              </div>
              <h2 className="mt-3 text-base font-bold text-[#0F172A]">No employees found</h2>
              <p className="mt-1 text-xs text-[#64748B]">
                Select a different company or clear your employee search filter.
              </p>
            </>
          )}
        </section>
      ) : history.loading && !history.data ? (
        <section className={`${glassCard} flex items-center justify-center gap-2 py-16 text-sm text-[#64748B]`}>
          <Spinner />
          <span>Loading attendance history…</span>
        </section>
      ) : history.error ? (
        <div role="alert" className="flex items-center justify-between rounded-2xl border border-rose-200 bg-rose-50 px-5 py-4 text-sm text-rose-800">
          <span>{history.error}</span>
          <button
            type="button"
            className="font-semibold underline hover:text-rose-950"
            onClick={() => setRefresh(v => v + 1)}
          >
            Retry
          </button>
        </div>
      ) : history.data ? (
        <>
          {/* Clickable 5-Card KPI Strip */}
          <section aria-label="Period summary" className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 lg:grid-cols-5">
            {primaryCards.map(({ key, label, value, hint, Icon, iconBg, activeRing }) => {
              const active = key && status === key
              const interactive = Boolean(key)
              const Tag = interactive ? 'button' : 'div'
              return (
                <Tag
                  key={label}
                  type={interactive ? 'button' : undefined}
                  onClick={interactive ? () => toggleStatusFilter(key) : undefined}
                  className={`${glassCard} flex flex-col justify-between p-4 text-left transition-all ${
                    interactive
                      ? `cursor-pointer hover:-translate-y-0.5 hover:border-[#93C5FD] hover:shadow-[0_6px_18px_rgba(37,99,235,0.08)] ${
                          active ? activeRing : ''
                        }`
                      : ''
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className={`flex h-9 w-9 items-center justify-center rounded-xl ${iconBg}`}>
                      <Icon className="h-[18px] w-[18px]" strokeWidth={2} />
                    </span>
                    {active && (
                      <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-bold uppercase text-[#1D4ED8] ring-1 ring-[#BFDBFE]">
                        Filtered
                      </span>
                    )}
                  </div>
                  <div className="mt-3">
                    <p className="text-xs font-medium text-[#64748B]">{label}</p>
                    <p className="mt-0.5 text-2xl font-bold tracking-tight text-[#0F172A] tabular-nums">{value}</p>
                    <p className="mt-1 text-[11.5px] text-[#64748B]">{hint}</p>
                  </div>
                </Tag>
              )
            })}
          </section>

          {/* Unified Full-Width Records / Calendar / Yearly Workspace */}
          {mode === 'year' ? (
            <section className={`${glassCard} overflow-hidden`} aria-label="Year at a glance">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#F1F5F9] px-5 py-4">
                <div>
                  <h3 className="text-[15.5px] font-bold text-[#0F172A]">Yearly Attendance Breakdown · {year}</h3>
                  <p className="mt-0.5 text-xs text-[#64748B]">Click any month to open its daily records and punch logs.</p>
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full whitespace-nowrap text-left text-sm">
                  <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11.5px] font-semibold uppercase tracking-wider text-[#64748B]">
                    <tr>
                      {['Month', 'Attendance Rate', 'Present', 'Irregular', 'Absent', 'Leave', 'Week off', 'Holiday', 'Worked Time'].map(
                        title => (
                          <th key={title} className="px-4 py-3">
                            {title}
                          </th>
                        ),
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F1F5F9]">
                    {months.map((name, i) => {
                      const total = summarize(rows.filter(day => Number(day.date.slice(5, 7)) === i + 1))
                      const denom = total.present + total.irregular + total.absent
                      const pct = denom > 0 ? Math.round(((total.present + total.irregular) / denom) * 100) : null
                      return (
                        <tr
                          key={name}
                          onClick={() =>
                            changePeriod(() => {
                              setMonth(i + 1)
                              setMode('month')
                            })
                          }
                          className="cursor-pointer transition-colors hover:bg-[#F8FAFC]"
                        >
                          <td className="px-4 py-3 font-semibold text-[#2563EB] hover:underline">{name}</td>
                          <td className="px-4 py-3">
                            {pct != null ? (
                              <div className="flex items-center gap-2.5">
                                <div className="h-1.5 w-20 overflow-hidden rounded-full bg-slate-200">
                                  <div
                                    className={`h-full rounded-full ${
                                      pct >= 90 ? 'bg-emerald-500' : pct >= 75 ? 'bg-amber-500' : 'bg-rose-500'
                                    }`}
                                    style={{ width: `${pct}%` }}
                                  />
                                </div>
                                <span className="text-xs font-bold text-[#334155] tabular-nums">{pct}%</span>
                              </div>
                            ) : (
                              <span className="text-xs text-[#94A3B8]">—</span>
                            )}
                          </td>
                          <td className="px-4 py-3 font-semibold text-emerald-700 tabular-nums">{total.present}</td>
                          <td className="px-4 py-3 font-semibold text-amber-700 tabular-nums">{total.irregular}</td>
                          <td className="px-4 py-3 font-semibold text-rose-700 tabular-nums">{total.absent}</td>
                          <td className="px-4 py-3 font-medium text-indigo-700 tabular-nums">{total.on_leave}</td>
                          <td className="px-4 py-3 text-[#64748B] tabular-nums">{total.weekly_off}</td>
                          <td className="px-4 py-3 text-sky-700 tabular-nums">{total.holiday}</td>
                          <td className="px-4 py-3 font-semibold text-[#0F172A] tabular-nums">{duration(total.hours)}</td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          ) : (
            <section className={`${glassCard} overflow-hidden`}>
              {/* Clean Unified Toolbar: View Tabs + Status Filter Pills */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#F1F5F9] px-5 py-4">
                <div className="flex flex-wrap items-center gap-3">
                  <div className="inline-flex rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-1" role="tablist">
                    {[
                      ['records', 'Daily Records', ListFilter],
                      ['calendar', 'Monthly Calendar', CalendarDays],
                    ].map(([id, label, Icon]) => (
                      <button
                        key={id}
                        type="button"
                        role="tab"
                        aria-selected={viewTab === id}
                        onClick={() => setViewTab(id)}
                        className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all ${
                          viewTab === id
                            ? 'bg-[#2563EB] text-white shadow-xs'
                            : 'text-[#475569] hover:text-[#0F172A]'
                        }`}
                      >
                        <Icon className="h-3.5 w-3.5" />
                        {label}
                      </button>
                    ))}
                  </div>
                  <span className="text-xs font-semibold text-[#64748B]">
                    {months[month - 1]} {year}
                  </span>
                </div>

                {viewTab === 'records' && (
                  <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-[#475569]">
                    <input
                      type="checkbox"
                      checked={hideFuture}
                      onChange={e => setHideFuture(e.target.checked)}
                      className="h-3.5 w-3.5 rounded border-[#CBD5E1] text-[#2563EB] focus:ring-[#2563EB]"
                    />
                    Hide future / non-working future dates
                  </label>
                )}
              </div>

              {viewTab === 'records' ? (
                <>
                  {/* Single Clean Filter Row */}
                  <div className="flex flex-wrap items-center gap-1.5 border-b border-[#F1F5F9] bg-[#F8FAFC]/60 px-5 py-3">
                    {quickFilters.map(([code, label, count]) => (
                      <button
                        key={code || 'all'}
                        type="button"
                        onClick={() => setStatus(code)}
                        className={`rounded-full px-3 py-1 text-xs font-semibold transition-all ${
                          status === code
                            ? 'bg-[#2563EB] text-white shadow-2xs'
                            : 'bg-white text-[#475569] ring-1 ring-[#E2E8F0] hover:bg-[#EFF6FF] hover:text-[#1D4ED8]'
                        }`}
                      >
                        {label} <span className="ml-0.5 opacity-80 tabular-nums">({count})</span>
                      </button>
                    ))}
                    {status && (
                      <button
                        type="button"
                        onClick={() => setStatus('')}
                        className="ml-auto inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1 text-xs font-semibold text-[#2563EB] ring-1 ring-[#BFDBFE] hover:bg-[#EFF6FF]"
                      >
                        <X className="h-3 w-3" />
                        Reset
                      </button>
                    )}
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full whitespace-nowrap text-left text-sm">
                      <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11.5px] font-semibold uppercase tracking-wider text-[#64748B]">
                        <tr>
                          <th className="px-5 py-3">Date</th>
                          <th className="px-4 py-3">Status</th>
                          <th className="px-4 py-3">Check-in</th>
                          <th className="px-4 py-3">Checkout</th>
                          <th className="px-4 py-3">Worked Time</th>
                          <th className="px-4 py-3">Punch Source</th>
                          <th className="px-5 py-3 text-right">Details</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#F1F5F9]">
                        {visible.map(day => {
                          const isSelected = date === day.date
                          const missingOut = isMissingCheckout(day, current)
                          return (
                            <tr
                              key={day.date}
                              onClick={() => setDate(day.date)}
                              className={`cursor-pointer transition-colors ${
                                isSelected ? 'bg-[#EFF6FF]/90' : 'hover:bg-[#F8FAFC]'
                              }`}
                            >
                              <td className="px-5 py-3">
                                <div className="flex items-center gap-2">
                                  <span className="font-semibold text-[#0F172A] tabular-nums">{formatDate(day.date)}</span>
                                  <span className="rounded bg-[#F1F5F9] px-1.5 py-0.5 text-[10.5px] font-semibold text-[#64748B]">
                                    {weekdayShort(day.date)}
                                  </span>
                                </div>
                              </td>
                              <td className="px-4 py-3">
                                <div className="flex items-center gap-1.5">
                                  <StatusBadge day={day} />
                                  {missingOut && (
                                    <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                                      No checkout
                                    </span>
                                  )}
                                </div>
                              </td>
                              <td className="px-4 py-3 font-medium text-[#334155] tabular-nums">
                                {time(day.record?.checkIn, day.record?.checkInUtc)}
                              </td>
                              <td className="px-4 py-3 font-medium text-[#334155] tabular-nums">
                                {time(day.record?.checkOut, day.record?.checkOutUtc)}
                              </td>
                              <td className="px-4 py-3 font-semibold text-[#0F172A] tabular-nums">
                                {duration(day.record?.workedHour ?? day.workedHour)}
                              </td>
                              <td className="px-4 py-3 text-xs text-[#64748B]">
                                {day.record?.checkIn ? (
                                  <span>
                                    {sourceLabel(day.record?.clockInSource, day.record?.checkIn)}
                                    {day.record?.checkOut ? ` → ${sourceLabel(day.record?.clockOutSource, day.record?.checkOut)}` : ''}
                                  </span>
                                ) : (
                                  <span className="text-[#94A3B8]">—</span>
                                )}
                              </td>
                              <td className="px-5 py-3 text-right">
                                <button
                                  type="button"
                                  aria-label={`View details for ${day.date}`}
                                  onClick={e => {
                                    e.stopPropagation()
                                    setDate(day.date)
                                  }}
                                  className="inline-flex items-center gap-1 rounded-lg border border-[#DBEAFE] bg-[#EFF6FF]/60 px-2.5 py-1 text-xs font-semibold text-[#1D4ED8] transition-colors hover:bg-[#DBEAFE]"
                                >
                                  Inspect →
                                </button>
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                    {!visible.length && (
                      <div className="py-12 text-center text-sm text-[#64748B]">
                        No attendance records match the current filter.
                      </div>
                    )}
                  </div>
                </>
              ) : (
                /* Clean Full-Width Monthly Calendar Tab */
                <div className="p-5">
                  <div className="grid grid-cols-7 gap-2">
                    {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((wd, idx) => (
                      <span
                        key={wd}
                        className={`pb-1 text-center text-[11px] font-bold uppercase tracking-wider ${
                          idx >= 5 ? 'text-[#94A3B8]' : 'text-[#64748B]'
                        }`}
                      >
                        {wd}
                      </span>
                    ))}
                    {Array.from({ length: (new Date(Date.UTC(year, month - 1, 1)).getUTCDay() + 6) % 7 }, (_, i) => (
                      <span key={`pad-${i}`} className="min-h-20 rounded-xl bg-slate-50/50" />
                    ))}
                    {rows.map(day => {
                      const isSelected = date === day.date
                      const isToday = day.date === current
                      const missingOut = isMissingCheckout(day, current)
                      const hrs = day.record?.workedHour ?? day.workedHour
                      const dot = DOT_COLORS[day.dayType]
                      return (
                        <button
                          key={day.date}
                          type="button"
                          aria-label={`${day.date}: ${dayLabels[day.dayType]}`}
                          aria-pressed={isSelected}
                          onClick={() => setDate(day.date)}
                          className={`group relative flex min-h-[78px] flex-col justify-between rounded-xl border p-2.5 text-left transition-all ${
                            CALENDAR_TILE[day.dayType] || 'border-slate-200 bg-white hover:border-slate-300'
                          } ${isSelected ? 'ring-2 ring-[#2563EB] ring-offset-1 shadow-sm' : ''} ${
                            isToday && !isSelected ? 'ring-2 ring-[#60A5FA]/80' : ''
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span
                              className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold tabular-nums ${
                                isToday ? 'bg-[#2563EB] text-white' : 'text-[#0F172A]'
                              }`}
                            >
                              {Number(day.date.slice(-2))}
                            </span>
                            <div className="flex items-center gap-1">
                              {missingOut && (
                                <span title="Missing checkout" className="h-2 w-2 rounded-full bg-amber-500 ring-2 ring-white" />
                              )}
                              {dot && <span className={`h-2 w-2 rounded-full ${dot}`} />}
                            </div>
                          </div>
                          <div className="mt-1">
                            <p className="truncate text-[11px] font-semibold text-[#334155]">
                              {hrs != null && Number(hrs) > 0 ? duration(hrs) : dayLabels[day.dayType]}
                            </p>
                            {day.record?.checkIn && (
                              <p className="hidden truncate text-[10px] text-[#64748B] tabular-nums sm:block">
                                {time(day.record.checkIn, day.record.checkInUtc)}
                                {day.record.checkOut ? `–${time(day.record.checkOut, day.record.checkOutUtc)}` : ''}
                              </p>
                            )}
                          </div>
                        </button>
                      )
                    })}
                  </div>

                  <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-[#F1F5F9] pt-3 text-xs text-[#64748B]">
                    {['present', 'irregular', 'absent', 'on_leave', 'weekly_off', 'holiday'].map(key => (
                      <span key={key} className="inline-flex items-center gap-1.5 font-medium">
                        <span className={`h-2.5 w-2.5 rounded-full ${DOT_COLORS[key]}`} />
                        {dayLabels[key]}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </section>
          )}
        </>
      ) : null}

      {/* Daily Details Slide-Over Drawer */}
      <Modal
        open={Boolean(selected)}
        onClose={() => setDate('')}
        variant="drawer"
        size="lg"
        title={selected ? `${formatDate(date)} · ${weekdayShort(date)}` : 'Daily details'}
        subtitle={person ? `${person.name}${person.badgeId ? ` · ${person.badgeId}` : ''} · Asia/Dubai` : 'Daily attendance breakdown'}
      >
        {selected && (
          <div aria-label="Day details" className="space-y-5">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge day={selected} size="md" />
              {selected.leaveTypeName && (
                <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-800 ring-1 ring-indigo-200">
                  <Umbrella className="h-3.5 w-3.5" />
                  Leave: {selected.leaveTypeName}
                </span>
              )}
              {selected.holidayName && (
                <span className="inline-flex items-center gap-1 rounded-full bg-sky-50 px-3 py-1 text-xs font-semibold text-sky-800 ring-1 ring-sky-200">
                  <Sparkles className="h-3.5 w-3.5" />
                  Holiday: {selected.holidayName}
                </span>
              )}
            </div>

            {selected.record?.checkIn && !selected.record?.checkOut && (
              <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-sm text-amber-900">
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                <div>
                  <p className="font-semibold">Checkout not recorded</p>
                  <p className="mt-0.5 text-xs text-amber-800">
                    The employee clocked in but no matching checkout punch was logged for this date.
                  </p>
                </div>
              </div>
            )}

            {/* 6 Core Time Metrics */}
            <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {[
                ['Check-in', time(selected.record?.checkIn, selected.record?.checkInUtc)],
                ['Checkout', time(selected.record?.checkOut, selected.record?.checkOutUtc)],
                ['Worked time', duration(selected.record?.workedHour ?? selected.workedHour)],
                ['Shift', selected.record?.shiftName || selected.shiftName || 'Not recorded'],
                ['Required time', duration(selected.record?.minimumHour ?? selected.minimumHour)],
                ['Overtime', duration(selected.record?.attendanceOvertime ?? selected.overtime)],
              ].map(([label, value]) => (
                <div key={label} className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                  <dt className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">{label}</dt>
                  <dd className="mt-1 text-sm font-bold text-[#0F172A] tabular-nums">{value}</dd>
                </div>
              ))}
            </dl>

            {/* Punch Sources & GPS Locations */}
            {selected.record && (
              <section className="rounded-xl border border-[#E2E8F0] bg-white p-4">
                <h4 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#475569]">
                  <MapPin className="h-3.5 w-3.5 text-[#2563EB]" />
                  Punch sources &amp; locations
                </h4>
                <div className="mt-3 space-y-2.5 text-sm text-[#334155]">
                  <div className="grid gap-1 sm:grid-cols-[140px_minmax(0,1fr)]">
                    <span className="text-xs font-semibold text-[#64748B]">Check-in source</span>
                    <span className="inline-flex items-center gap-1.5 font-medium">
                      <Smartphone className="h-3.5 w-3.5 text-[#64748B]" />
                      {sourceLabel(selected.record.clockInSource, selected.record.checkIn)}
                    </span>
                  </div>
                  <div className="grid gap-1 sm:grid-cols-[140px_minmax(0,1fr)]">
                    <span className="text-xs font-semibold text-[#64748B]">Check-in location</span>
                    <span className="text-xs leading-5 text-[#334155]">{locationLabel(selected.record)}</span>
                  </div>
                  <div className="grid gap-1 border-t border-[#F1F5F9] pt-2.5 sm:grid-cols-[140px_minmax(0,1fr)]">
                    <span className="text-xs font-semibold text-[#64748B]">Checkout source</span>
                    <span className="inline-flex items-center gap-1.5 font-medium">
                      <Smartphone className="h-3.5 w-3.5 text-[#64748B]" />
                      {sourceLabel(selected.record.clockOutSource, selected.record.checkOut)}
                    </span>
                  </div>
                  <div className="grid gap-1 sm:grid-cols-[140px_minmax(0,1fr)]">
                    <span className="text-xs font-semibold text-[#64748B]">Checkout location</span>
                    <span className="text-xs leading-5 text-[#334155]">{locationLabel(selected.record, true)}</span>
                  </div>
                  <div className="grid gap-1 border-t border-[#F1F5F9] pt-2.5 sm:grid-cols-[140px_minmax(0,1fr)]">
                    <span className="text-xs font-semibold text-[#64748B]">Correction status</span>
                    <span className="text-xs font-semibold text-[#0F172A]">
                      {selected.record.regularisationStatus?.replaceAll('_', ' ') || 'None recorded'}
                    </span>
                  </div>
                  {!selected.record.clockInSource && (
                    <p className="rounded-lg bg-slate-50 p-2.5 text-xs text-[#64748B]">
                      This entry has no recorded punch source. Manual or imported times do not establish a GPS location.
                    </p>
                  )}
                </div>
              </section>
            )}

            {details.loading && (
              <div role="status" className="flex items-center gap-2 text-sm text-[#64748B]">
                <Spinner />
                <span>Loading punch sessions and regularisations…</span>
              </div>
            )}
            {details.error && (
              <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
                {details.error}
              </p>
            )}

            {details.data && (
              <div className="space-y-4">
                <section className="rounded-xl border border-[#E2E8F0] bg-white p-4">
                  <h4 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#475569]">
                    <Clock className="h-3.5 w-3.5 text-[#2563EB]" />
                    Punch sessions ({details.data.sessions?.length || 0})
                  </h4>
                  {!details.data.sessions?.length ? (
                    <p className="mt-2 text-xs text-[#64748B]">No separate punch sessions recorded for this date.</p>
                  ) : (
                    <div className="mt-3 space-y-2.5">
                      {details.data.sessions.map((session, i) => (
                        <div key={i} className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-sm">
                          <p className="font-semibold text-[#0F172A] tabular-nums">
                            {time(session.checkIn)} → {time(session.checkOut)}
                            {session.checkOutDate && session.checkOutDate !== date
                              ? ` (${formatDate(session.checkOutDate)})`
                              : ''}
                          </p>
                          <p className="mt-1 text-xs text-[#64748B]">
                            {session.checkInAddress || 'Location not captured'} →{' '}
                            {session.checkOutAddress || 'Location not captured'}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </section>

                <section className="rounded-xl border border-[#E2E8F0] bg-white p-4">
                  <h4 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#475569]">
                    <FileCheck2 className="h-3.5 w-3.5 text-[#2563EB]" />
                    Regularisation requests ({details.data.corrections?.length || 0})
                  </h4>
                  {!details.data.corrections?.length ? (
                    <p className="mt-2 text-xs text-[#64748B]">No regularisation requests submitted for this date.</p>
                  ) : (
                    <div className="mt-3 space-y-2.5">
                      {details.data.corrections.map(request => (
                        <div key={request.id} className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-sm">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-semibold text-[#0F172A]">
                              {request.requestType?.replaceAll('_', ' ')}
                            </span>
                            <span className="rounded-full bg-[#EFF6FF] px-2.5 py-0.5 text-[11px] font-semibold text-[#1D4ED8]">
                              {request.status?.replaceAll('_', ' ')}
                            </span>
                          </div>
                          {request.reason && <p className="mt-1.5 whitespace-pre-wrap text-xs text-[#334155]">{request.reason}</p>}
                          {request.managerRemarks && (
                            <p className="mt-1 text-xs text-[#64748B]">
                              <strong className="text-[#334155]">Manager:</strong> {request.managerRemarks}
                            </p>
                          )}
                          {request.hrRemarks && (
                            <p className="mt-1 text-xs text-[#64748B]">
                              <strong className="text-[#334155]">HR:</strong> {request.hrRemarks}
                            </p>
                          )}
                          {request.rejectionRemarks && (
                            <p className="mt-1 text-xs text-rose-700">
                              <strong>Decision:</strong> {request.rejectionRemarks}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              </div>
            )}
          </div>
        )}
      </Modal>
    </main>
  )
}
