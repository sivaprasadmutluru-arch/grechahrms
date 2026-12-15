import { useCallback, useEffect, useState, useMemo, memo } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useDispatch, useSelector } from 'react-redux'
import toast from 'react-hot-toast'
import {
  BarChart, Bar, XAxis, YAxis,
  CartesianGrid, Tooltip, ResponsiveContainer, Legend,
} from 'recharts'
import {
  Users, CalendarDays, Ticket, Building2, CheckCircle2, XCircle,
  Clock, Layers, BarChart3, Banknote, ChevronLeft, ChevronRight,
  Bell, Zap, FileText, X, LayoutDashboard,
} from 'lucide-react'
import { API_BASE_URL } from '../../config/constants'
import StatCard from '../../components/common/StatCard'
import Card from '../../components/common/Card'
import PageHeader from '../../components/common/PageHeader'
import IosAppInstallButton from '../../components/layout/IosAppInstallButton'
import Badge from '../../components/common/Badge'
import Spinner from '../../components/common/Spinner'
import Avatar from '../../components/common/Avatar'
import Button from '../../components/common/Button'
import { fetchAll as fetchLeave } from '../leave/leaveSlice'
import { fetchAll as fetchTickets } from '../helpdesk/helpdeskSlice'
import { fetchAll as fetchOrganizations } from '../organizations/organizationsSlice'
import { fetchBranchesSummary, selectBranchesSummary } from '../companies/companiesSlice'
import { selectPlatformCompanies } from '../platform/platformSlice'
import { fetchHeadcount as fetchHeadcountReport, fetchAttendanceReport } from '../reports/reportsSlice'
import { fetchEmployeeDashboard } from '../employees/employeesSlice'
import { fetchAttendanceDashboard, fetchCalendar, fetchToday, selectCalendarDays, selectCalendarLoading } from '../attendance/attendanceSlice'
import { CALENDAR_DAY_TYPE as CAL_DAY_TYPE, CALENDAR_LEGEND_ITEMS, getCalendarSubLabel, isRegularisedPresent } from '../attendance/calendarDayMeta'
import { fetchMyAttendance, fetchClockStatus, checkIn, checkOut, selectEssAttendance, selectEssClockStatus, fetchMyWorkInfo, selectEssWorkInfo } from '../ess/essSlice'
import { fetchAll as fetchNotifications, markRead as markNotificationRead, markAllRead as markAllNotificationsRead, selectAll as selectNotifications } from '../notifications/notificationsSlice'
import { performanceNotificationTarget } from '../notifications/performanceNotificationRoute'
import usePerformanceNotification from '../notifications/usePerformanceNotification'
import { formatAttendanceTime, formatDate } from '../../utils/formatters'
import { getProfileDisplayName } from '../../utils/profileDisplayName'
import TodayShiftSummary from '../../components/common/TodayShiftSummary'
import { STATUS_COLORS } from '../../config/constants'
import useAuth from '../../hooks/useAuth'
import { useLocationPermission } from '../../hooks/useLocationPermission'
import CalendarRegularisationModal from '../attendance/CalendarRegularisationModal'
import { calendarRegularisationAllowed } from '../attendance/calendarRegularisation'

// ─── Attendance calendar helpers (used inline on dashboard) ───────────────────
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

function buildCalendarGrid(year, month, days) {
  const dayMap = {}
  days.forEach(d => { dayMap[String(d.date)] = d })
  const firstDay = new Date(year, month - 1, 1)
  const daysInMonth = new Date(year, month, 0).getDate()
  const startWeekday = firstDay.getDay()
  const cells = []
  for (let i = 0; i < startWeekday; i++) cells.push(null)
  for (let d = 1; d <= daysInMonth; d++) {
    const dateStr = `${year}-${String(month).padStart(2, '0')}-${String(d).padStart(2, '0')}`
    cells.push({ day: d, dateStr, data: dayMap[dateStr] || null })
  }
  while (cells.length % 7 !== 0) cells.push(null)
  return cells
}

// ─── Isolated live clock ──────────────────────────────────────────────────────
function LiveClock() {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000)
    return () => clearInterval(timer)
  }, [])
  return (
    <>
      <p className="mt-1 whitespace-nowrap text-[17px] font-bold leading-tight text-[#0F172A] tabular-nums">
        {now.toLocaleTimeString('en', { hour: '2-digit', minute: '2-digit', second: '2-digit', timeZone: 'Asia/Dubai' })}
      </p>
      <p className="mt-1 whitespace-nowrap text-xs font-medium text-[#64748B]">
        {now.toLocaleDateString('en', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', timeZone: 'Asia/Dubai' })}
      </p>
    </>
  )
}

// ─── Check-In / Check-Out Widget — shown for all roles ───────────────────────
function useDashboardClock(user) {
  const dispatch = useDispatch()
  const myAttendance = useSelector(selectEssAttendance)
  const clockStatus = useSelector(selectEssClockStatus)
  const workInfo = useSelector(selectEssWorkInfo)
  const [actionLoading, setActionLoading] = useState(false)
  const [elapsed, setElapsed] = useState('')
  const { requestCoords, LocationModal } = useLocationPermission()

  useEffect(() => {
    function computeElapsed() {
      const todayStr = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Dubai' })
      const myRecord = myAttendance.find(r => r.attendanceDate === todayStr) || null
      const isOnline = !!clockStatus?.online
      const previousSeconds = clockStatus?.atWorkSecond || myRecord?.atWorkSecond || 0
      const currentStart = clockStatus?.currentSessionStartUtc || myRecord?.currentSessionStartUtc

      let totalMs = previousSeconds * 1000
      if (isOnline && currentStart) {
        const diffMs = Date.now() - new Date(currentStart).getTime()
        if (diffMs > 0) totalMs += diffMs
      }

      if (totalMs > 0) {
        const diffH = Math.floor(totalMs / 3600000)
        const diffM = Math.floor((totalMs % 3600000) / 60000)
        setElapsed(`${diffH}h ${diffM}m worked today`)
      } else {
        setElapsed('')
      }
    }
    computeElapsed()
    const timer = setInterval(computeElapsed, 60000)
    return () => clearInterval(timer)
  }, [myAttendance, clockStatus])

  useEffect(() => {
    dispatch(fetchClockStatus())
    dispatch(fetchMyAttendance())
    dispatch(fetchMyWorkInfo())
  }, [dispatch])

  const todayStr = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Dubai' })
  const myRecord = myAttendance.find(r => r.attendanceDate === todayStr) || null
  const isClockedIn = !!clockStatus?.online

  const handleCheckIn = useCallback(async () => {
    setActionLoading(true)
    try {
      const coords = await requestCoords()
      await dispatch(checkIn(coords)).unwrap()
      await dispatch(fetchClockStatus())
      dispatch(fetchMyAttendance())
    } catch (message) {
      toast.error(message || 'Check-in failed')
    } finally {
      setActionLoading(false)
    }
  }, [dispatch, requestCoords])

  const handleCheckOut = useCallback(async () => {
    setActionLoading(true)
    try {
      const coords = await requestCoords()
      await dispatch(checkOut(coords)).unwrap()
      await dispatch(fetchClockStatus())
      dispatch(fetchMyAttendance())
    } catch (message) {
      toast.error(message || 'Check-out failed')
    } finally {
      setActionLoading(false)
    }
  }, [dispatch, requestCoords])

  return {
    clockStatus,
    myRecord,
    workInfo,
    isClockedIn,
    elapsed,
    actionLoading,
    handleCheckIn,
    handleCheckOut,
    LocationModal,
  }
}

function ClockActionButton({ user, clockStatus, isClockedIn, actionLoading, handleCheckIn, handleCheckOut }) {
  if (!user?.employeeId) return null
  if (clockStatus?.attendanceRequired === false && !isClockedIn) {
    return <span className="whitespace-nowrap text-[13px] text-[#64748B]">Attendance exempt</span>
  }
  if (isClockedIn) {
    return (
      <Button variant="danger" className="whitespace-nowrap" onClick={handleCheckOut} loading={actionLoading}>
        {!actionLoading && <Clock className="h-4 w-4 shrink-0" strokeWidth={1.85} />}
        <span>{actionLoading ? 'Processing...' : 'Check Out'}</span>
      </Button>
    )
  }
  return (
    <Button variant="primary" className="whitespace-nowrap" onClick={handleCheckIn} loading={actionLoading}>
      {!actionLoading && <Clock className="h-4 w-4 shrink-0" strokeWidth={1.85} />}
      <span>{actionLoading ? 'Processing...' : 'Check In'}</span>
    </Button>
  )
}

const WelcomeAttendanceCard = memo(function WelcomeAttendanceCard({ user, clock }) {
  const { clockStatus, myRecord, workInfo, isClockedIn, elapsed } = clock
  const firstName = user?.firstName || user?.username || 'there'
  const companyName = user?.companyName
  const companyLogoUrl = user?.companyLogoUrl
  const photoUrl = useMemo(() => (
    user?.photoPath
      ? (user.photoPath.startsWith('http')
          ? user.photoPath
          : `${API_BASE_URL.replace('/api', '')}/media/${user.photoPath.replace(/^\//, '')}`)
      : null
  ), [user?.photoPath])
  const jobPosition = workInfo?.jobPositionName

  return (
    <div className="mb-5 flex w-full min-w-0 flex-col gap-4 rounded-xl border border-[#E2E8F0] bg-white px-5 py-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)] sm:px-6 lg:flex-row lg:items-center lg:justify-start lg:gap-8">
      {/* Left: Welcome Back Identity */}
      <div className="flex min-w-0 items-center gap-3.5">
        <Avatar name={firstName} src={photoUrl} size="lg" className="shrink-0 ring-2 ring-[#EFF6FF]" />
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#94A3B8]">Welcome back</p>
          <h2 className="truncate text-[17px] font-semibold leading-snug tracking-tight text-[#0F172A]">{firstName}</h2>
          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
            {jobPosition && <span className="truncate font-medium text-[#2563EB]">{jobPosition}</span>}
            {jobPosition && companyName && <span className="text-[#CBD5E1]" aria-hidden="true">·</span>}
            {companyName && (
              <span className="inline-flex min-w-0 items-center gap-1.5 text-[#64748B]">
                {companyLogoUrl && (
                  <img src={companyLogoUrl} alt="" className="h-3.5 w-3.5 shrink-0 rounded object-contain" />
                )}
                <span className="truncate">{companyName}</span>
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Right: Current Time, First In / Worked Today, Today's Shift */}
      <div className="flex flex-col gap-4 border-t border-[#F1F5F9] pt-3 sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-6 sm:gap-y-3 lg:border-t-0 lg:pt-0">
        <div className="shrink-0 lg:border-l lg:border-[#E2E8F0] lg:pl-6">
          <p className="whitespace-nowrap text-[11px] font-semibold uppercase tracking-[0.08em] text-[#94A3B8]">Current Time</p>
          <LiveClock />
        </div>

        <div className="min-w-0 border-t border-[#F1F5F9] pt-3 sm:border-l sm:border-t-0 sm:border-[#E2E8F0] sm:pl-6 sm:pt-0">
          {myRecord ? (
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center gap-4">
                <div className="shrink-0">
                  <p className="whitespace-nowrap text-[11px] font-semibold uppercase tracking-[0.08em] text-[#94A3B8]">First In</p>
                  <p className="mt-1 whitespace-nowrap text-[14px] font-semibold text-[#0F172A] tabular-nums">
                    {formatAttendanceTime(myRecord.checkIn, myRecord.checkInUtc)}
                  </p>
                </div>
                {myRecord.checkOut && (
                  <div className="shrink-0 border-l border-[#F1F5F9] pl-4">
                    <p className="whitespace-nowrap text-[11px] font-semibold uppercase tracking-[0.08em] text-[#94A3B8]">Last Out</p>
                    <p className="mt-1 whitespace-nowrap text-[14px] font-semibold text-[#0F172A] tabular-nums">
                      {formatAttendanceTime(myRecord.checkOut, myRecord.checkOutUtc)}
                    </p>
                  </div>
                )}
              </div>
              {isClockedIn && elapsed && (
                <div className="inline-flex w-fit items-center gap-1.5 whitespace-nowrap rounded-full bg-[#ECFDF5] px-2.5 py-0.5 text-[11.5px] font-semibold text-[#047857] tabular-nums">
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#10B981]" />
                  <span>{elapsed}</span>
                </div>
              )}
            </div>
          ) : (
            <div>
              <p className="whitespace-nowrap text-[11px] font-semibold uppercase tracking-[0.08em] text-[#94A3B8]">Status</p>
              <p className="mt-1 whitespace-nowrap text-[13.5px] font-medium text-[#64748B]">
                {clockStatus?.attendanceRequired === false ? 'Attendance not required' : 'Not checked in today'}
              </p>
            </div>
          )}
          {!user?.employeeId && (
            <p className="mt-0.5 whitespace-nowrap text-xs text-[#94A3B8]">No employee account</p>
          )}
        </div>

        <div className="shrink-0 border-t border-[#F1F5F9] pt-3 sm:border-l sm:border-t-0 sm:border-[#E2E8F0] sm:pl-6 sm:pt-0">
          <TodayShiftSummary status={clockStatus} fallbackName={workInfo?.shiftName} />
        </div>
      </div>
    </div>
  )
})

// ─── Sub-views ────────────────────────────────────────────────────────────────

function PlatformAdminDashboard({ organizations, headcount, leave, helpdesk }) {
  const activeOrgs = useMemo(() => (organizations?.data || []).filter(o => o.status === 'ACTIVE'), [organizations?.data])
  const pendingLeaves = useMemo(() => (leave.data || []).filter(l => l.status === 'PENDING'), [leave.data])
  const openTickets = useMemo(() => (helpdesk.data || []).filter(t => t.status === 'OPEN'), [helpdesk.data])

  return (
    <>
      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard title="Active Organizations" value={activeOrgs.length || '—'} icon={Building2} color="blue" />
        <StatCard title="Total Employees" value={headcount?.total ?? '—'} icon={Users} color="emerald" />
        <StatCard title="Pending Leaves" value={pendingLeaves.length} icon={CalendarDays} color="amber" />
        <StatCard title="Open Tickets" value={openTickets.length} icon={Ticket} color="red" />
      </div>

      <Card className="mb-6">
        <h3 className="mb-4 text-[14.5px] font-semibold text-[#0F172A]">All Client Organizations</h3>
        {organizations?.loading ? <Spinner size="sm" /> : (
          <div className="overflow-x-auto">
            <table className="w-full text-[13.5px]">
              <thead>
                <tr className="border-b border-[#E2E8F0] text-[11.5px] uppercase tracking-[0.05em] text-[#64748B]">
                  <th className="pb-2.5 text-left font-semibold">Organization</th>
                  <th className="pb-2.5 text-left font-semibold">Contact Email</th>
                  <th className="pb-2.5 text-left font-semibold">Plan</th>
                  <th className="pb-2.5 text-left font-semibold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9]">
                {(organizations?.data || []).slice(0, 10).map(org => (
                  <tr key={org.id} className="transition-colors hover:bg-[#F8FAFC]">
                    <td className="py-2.5 font-medium text-[#0F172A]">{org.name || '—'}</td>
                    <td className="py-2.5 text-[#64748B]">{org.contactEmail || '—'}</td>
                    <td className="py-2.5 capitalize text-[#475569]">{org.subscriptionPlan?.toLowerCase() || '—'}</td>
                    <td className="py-2.5">
                      <Badge label={org.status || 'Active'} variant={STATUS_COLORS[org.status?.toLowerCase()] || 'success'} />
                    </td>
                  </tr>
                ))}
                {(organizations?.data || []).length === 0 && (
                  <tr><td colSpan="4" className="py-8 text-center text-sm text-[#94A3B8]">No organizations found</td></tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Card>
          <h3 className="mb-4 text-[14.5px] font-semibold text-[#0F172A]">Recent Leave Requests</h3>
          <table className="w-full text-[13.5px]">
            <thead>
              <tr className="border-b border-[#E2E8F0] text-[11.5px] uppercase tracking-[0.05em] text-[#64748B]">
                <th className="pb-2 text-left font-semibold">Employee</th>
                <th className="pb-2 text-left font-semibold">Type</th>
                <th className="pb-2 text-left font-semibold">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9]">
              {(leave.data || []).slice(0, 6).map(l => (
                <tr key={l.id} className="transition-colors hover:bg-[#F8FAFC]">
                  <td className="py-2.5 font-medium text-[#0F172A]">{l.employeeName || '—'}</td>
                  <td className="py-2.5 text-[#64748B]">{l.leaveTypeName || '—'}</td>
                  <td className="py-2.5"><Badge label={l.status} variant={STATUS_COLORS[l.status?.toLowerCase()] || 'default'} /></td>
                </tr>
              ))}
              {(leave.data || []).length === 0 && <tr><td colSpan="3" className="py-6 text-center text-sm text-[#94A3B8]">No leave requests</td></tr>}
            </tbody>
          </table>
        </Card>

        <Card>
          <h3 className="mb-4 text-[14.5px] font-semibold text-[#0F172A]">Recent Support Tickets</h3>
          <table className="w-full text-[13.5px]">
            <thead>
              <tr className="border-b border-[#E2E8F0] text-[11.5px] uppercase tracking-[0.05em] text-[#64748B]">
                <th className="pb-2 text-left font-semibold">Subject</th>
                <th className="pb-2 text-left font-semibold">Priority</th>
                <th className="pb-2 text-left font-semibold">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9]">
              {(helpdesk.data || []).slice(0, 6).map(t => (
                <tr key={t.id} className="transition-colors hover:bg-[#F8FAFC]">
                  <td className="max-w-[170px] truncate py-2.5 font-medium text-[#0F172A]">{t.subject || t.title || '—'}</td>
                  <td className="py-2.5"><Badge label={t.priority} variant={t.priority === 'HIGH' || t.priority === 'URGENT' ? 'danger' : 'warning'} /></td>
                  <td className="py-2.5"><Badge label={t.status} variant={STATUS_COLORS[t.status?.toLowerCase()] || 'default'} /></td>
                </tr>
              ))}
              {(helpdesk.data || []).length === 0 && <tr><td colSpan="3" className="py-6 text-center text-sm text-[#94A3B8]">No tickets</td></tr>}
            </tbody>
          </table>
        </Card>
      </div>
    </>
  )
}

const EnterpriseAdminDashboard = memo(function EnterpriseAdminDashboard({ branchSummaryList, headcount, leave, attendanceReport, helpdesk, companies }) {
  const pendingLeaves = useMemo(() => (leave.data || []).filter(l => l.status === 'PENDING'), [leave.data])
  const openTickets = useMemo(() => (helpdesk.data || []).filter(t => t.status === 'OPEN'), [helpdesk.data])

  const deptData = useMemo(() => (headcount?.departmentBreakdown || []).map(d => ({
    name: d.department?.length > 12 ? d.department.slice(0, 12) + '…' : d.department,
    count: d.count,
  })), [headcount?.departmentBreakdown])

  const attendanceChartData = useMemo(() => (attendanceReport?.daily || []).slice(-7).map(d => ({
    day: new Date(d.date).toLocaleDateString('en', { weekday: 'short' }),
    present: d.present ?? 0,
    absent: d.absent ?? 0,
  })), [attendanceReport?.daily])

  return (
    <>
      <div className="mb-5 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard title="Total Employees" value={headcount?.total ?? '—'} icon={Users} color="blue" />
        <StatCard title="Active Employees" value={headcount?.active ?? '—'} icon={CheckCircle2} color="emerald" />
        <StatCard title="Inactive Employees" value={headcount?.inactive ?? '—'} icon={XCircle} color="red" />
        <StatCard title="Branch Companies" value={branchSummaryList.length} icon={Building2} color="slate" />
      </div>

      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <StatCard title="Pending Leaves" value={pendingLeaves.length} icon={CalendarDays} color="amber" />
        <StatCard title="Open Tickets" value={openTickets.length} icon={Ticket} color="red" />
        <StatCard title="Departments" value={deptData.length || '—'} icon={Layers} color="blue" />
      </div>

      <Card className="mb-6">
        <h3 className="mb-4 text-[14.5px] font-semibold text-[#0F172A]">
          Branch Companies <span className="font-normal text-[#94A3B8]">({branchSummaryList.length}/5)</span>
        </h3>
        {companies?.loading ? <Spinner size="sm" /> : (
          <div className="overflow-x-auto">
            <table className="w-full text-[13.5px]">
              <thead>
                <tr className="border-b border-[#E2E8F0] text-[11.5px] uppercase tracking-[0.05em] text-[#64748B]">
                  <th className="pb-2.5 text-left font-semibold">Branch</th>
                  <th className="pb-2.5 text-left font-semibold">Location</th>
                  <th className="pb-2.5 text-left font-semibold">Employees</th>
                  <th className="pb-2.5 text-left font-semibold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9]">
                {branchSummaryList.slice(0, 5).map(branch => (
                  <tr key={branch.id} className="transition-colors hover:bg-[#F8FAFC]">
                    <td className="py-2.5 font-medium text-[#0F172A]">{branch.name || '—'}</td>
                    <td className="py-2.5 text-[#64748B]">{branch.location || branch.address || '—'}</td>
                    <td className="py-2.5 font-semibold text-[#0F172A] tabular-nums">{branch.employeeCount ?? '—'}</td>
                    <td className="py-2.5">
                      <Badge label={branch.status || 'Active'} variant={STATUS_COLORS[branch.status?.toLowerCase()] || 'success'} />
                    </td>
                  </tr>
                ))}
                {branchSummaryList.length === 0 && (
                  <tr><td colSpan="4" className="py-8 text-center text-sm text-[#94A3B8]">No branches yet</td></tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <div className="mb-6 grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Card>
          <h3 className="mb-4 text-[14.5px] font-semibold text-[#0F172A]">Employees by Department</h3>
          {deptData.length > 0 ? (
            <ResponsiveContainer width="100%" height={200}>
              <BarChart data={deptData} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
                <XAxis type="number" tick={{ fontSize: 11, fill: '#64748B' }} allowDecimals={false} />
                <YAxis type="category" dataKey="name" tick={{ fontSize: 11, fill: '#475569' }} width={86} allowDecimals={false} />
                <Tooltip />
                <Bar dataKey="count" fill="#2563EB" radius={[0, 4, 4, 0]} name="Employees" />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <div className="flex h-[200px] items-center justify-center text-sm text-[#94A3B8]">No department data</div>
          )}
        </Card>

        <Card>
          <h3 className="mb-4 text-[14.5px] font-semibold text-[#0F172A]">Attendance Overview (This Week)</h3>
          <ResponsiveContainer width="100%" height={200}>
            <BarChart data={attendanceChartData.length > 0 ? attendanceChartData : [{ day: 'No data', present: 0, absent: 0 }]}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
              <XAxis dataKey="day" tick={{ fontSize: 11, fill: '#64748B' }} allowDecimals={false} />
              <YAxis tick={{ fontSize: 11, fill: '#64748B' }} allowDecimals={false} />
              <Tooltip />
              <Legend wrapperStyle={{ fontSize: 11 }} />
              <Bar dataKey="present" fill="#2563EB" radius={[4, 4, 0, 0]} name="Present" />
              <Bar dataKey="absent" fill="#F59E0B" radius={[4, 4, 0, 0]} name="Absent" />
            </BarChart>
          </ResponsiveContainer>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Card>
          <h3 className="mb-4 text-[14.5px] font-semibold text-[#0F172A]">Pending Leave Approvals</h3>
          <div className="space-y-3">
            {pendingLeaves.slice(0, 6).map(l => (
              <div key={l.id} className="flex items-center justify-between text-[13.5px]">
                <div className="flex items-center gap-3">
                  <Avatar name={l.employeeName || 'E'} size="sm" />
                  <div>
                    <p className="font-medium text-[#0F172A]">{l.employeeName || 'Employee'}</p>
                    <p className="text-xs text-[#64748B]">{formatDate(l.startDate)} – {formatDate(l.endDate)}</p>
                  </div>
                </div>
                <Badge label="Pending" variant="warning" />
              </div>
            ))}
            {pendingLeaves.length === 0 && <p className="py-6 text-center text-sm text-[#94A3B8]">No pending approvals</p>}
          </div>
        </Card>

        <Card>
          <h3 className="mb-4 text-[14.5px] font-semibold text-[#0F172A]">Recent Leave Requests</h3>
          <table className="w-full text-[13.5px]">
            <thead>
              <tr className="border-b border-[#E2E8F0] text-[11.5px] uppercase tracking-[0.05em] text-[#64748B]">
                <th className="pb-2 text-left font-semibold">Employee</th>
                <th className="pb-2 text-left font-semibold">Type</th>
                <th className="pb-2 text-left font-semibold">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9]">
              {(leave.data || []).slice(0, 6).map(l => (
                <tr key={l.id} className="transition-colors hover:bg-[#F8FAFC]">
                  <td className="py-2.5 font-medium text-[#0F172A]">{l.employeeName || '—'}</td>
                  <td className="py-2.5 text-[#64748B]">{l.leaveTypeName || '—'}</td>
                  <td className="py-2.5"><Badge label={l.status} variant={STATUS_COLORS[l.status?.toLowerCase()] || 'default'} /></td>
                </tr>
              ))}
              {(leave.data || []).length === 0 && <tr><td colSpan="3" className="py-6 text-center text-sm text-[#94A3B8]">No requests</td></tr>}
            </tbody>
          </table>
        </Card>
      </div>
    </>
  )
})

const BranchHRDashboard = memo(function BranchHRDashboard({ headcount, attendanceDashboard, attendanceReport, leave, helpdesk }) {
  const pendingLeaves = useMemo(() => (leave.data || []).filter(l => l.status === 'PENDING'), [leave.data])
  const openTickets = useMemo(() => (helpdesk.data || []).filter(t => t.status === 'OPEN'), [helpdesk.data])

  const deptData = useMemo(() => (headcount?.departmentBreakdown || []).map(d => ({
    name: d.department?.length > 14 ? d.department.slice(0, 14) + '…' : d.department,
    count: d.count,
  })), [headcount?.departmentBreakdown])

  const attendanceChartData = useMemo(() => (attendanceReport?.daily || []).slice(-7).map(d => ({
    day: new Date(d.date).toLocaleDateString('en', { weekday: 'short' }),
    present: d.present ?? 0,
    absent: d.absent ?? 0,
  })), [attendanceReport?.daily])

  return (
    <>
      <div className="mb-5 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard title="Total Employees" value={headcount?.total ?? '—'} icon={Users} color="blue" />
        <StatCard title="Active Employees" value={headcount?.active ?? '—'} icon={CheckCircle2} color="emerald" />
        <StatCard title="Checked In Today" value={attendanceDashboard?.employeesClockedInToday ?? '—'} icon={Clock} color="blue" />
        <StatCard title="Late Arrivals" value={attendanceDashboard?.lateEmployees ?? '—'} icon={XCircle} color="amber" />
      </div>

      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard title="Pending Leave Approvals" value={pendingLeaves.length} icon={CalendarDays} color="amber" />
        <StatCard title="Open Tickets" value={openTickets.length} icon={Ticket} color="red" />
        <StatCard title="Departments" value={deptData.length || '—'} icon={BarChart3} color="slate" />
      </div>

      <div className="mb-6 grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Card>
          <h3 className="mb-4 text-[14.5px] font-semibold text-[#0F172A]">Employees by Department</h3>
          {deptData.length > 0 ? (
            <ResponsiveContainer width="100%" height={200}>
              <BarChart data={deptData} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
                <XAxis type="number" tick={{ fontSize: 11, fill: '#64748B' }} allowDecimals={false} />
                <YAxis type="category" dataKey="name" tick={{ fontSize: 11, fill: '#475569' }} width={90} allowDecimals={false} />
                <Tooltip />
                <Bar dataKey="count" fill="#2563EB" radius={[0, 4, 4, 0]} name="Employees" />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <div className="flex h-[200px] items-center justify-center text-sm text-[#94A3B8]">No department data</div>
          )}
        </Card>

        <Card>
          <h3 className="mb-4 text-[14.5px] font-semibold text-[#0F172A]">Attendance Overview (This Week)</h3>
          <ResponsiveContainer width="100%" height={200}>
            <BarChart data={attendanceChartData.length > 0 ? attendanceChartData : [{ day: 'Mon', present: 0, absent: 0 }]}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
              <XAxis dataKey="day" tick={{ fontSize: 11, fill: '#64748B' }} allowDecimals={false} />
              <YAxis tick={{ fontSize: 11, fill: '#64748B' }} allowDecimals={false} />
              <Tooltip />
              <Legend wrapperStyle={{ fontSize: 11 }} />
              <Bar dataKey="present" fill="#2563EB" radius={[4, 4, 0, 0]} name="Present" />
              <Bar dataKey="absent" fill="#F59E0B" radius={[4, 4, 0, 0]} name="Absent" />
            </BarChart>
          </ResponsiveContainer>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Card>
          <h3 className="mb-4 text-[14.5px] font-semibold text-[#0F172A]">Pending Leave Approvals</h3>
          <div className="space-y-3">
            {pendingLeaves.slice(0, 6).map(l => (
              <div key={l.id} className="flex items-center justify-between text-[13.5px]">
                <div className="flex items-center gap-3">
                  <Avatar name={l.employeeName || 'E'} size="sm" />
                  <div>
                    <p className="font-medium text-[#0F172A]">{l.employeeName || 'Employee'}</p>
                    <p className="text-xs text-[#64748B]">{l.leaveTypeName} · {formatDate(l.startDate)} – {formatDate(l.endDate)}</p>
                  </div>
                </div>
                <Badge label="Pending" variant="warning" />
              </div>
            ))}
            {pendingLeaves.length === 0 && <p className="py-6 text-center text-sm text-[#94A3B8]">No pending approvals</p>}
          </div>
        </Card>

        <Card>
          <h3 className="mb-4 text-[14.5px] font-semibold text-[#0F172A]">Recent Support Tickets</h3>
          <table className="w-full text-[13.5px]">
            <thead>
              <tr className="border-b border-[#E2E8F0] text-[11.5px] uppercase tracking-[0.05em] text-[#64748B]">
                <th className="pb-2 text-left font-semibold">Subject</th>
                <th className="pb-2 text-left font-semibold">Priority</th>
                <th className="pb-2 text-left font-semibold">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9]">
              {(helpdesk.data || []).slice(0, 6).map(t => (
                <tr key={t.id} className="transition-colors hover:bg-[#F8FAFC]">
                  <td className="max-w-[170px] truncate py-2.5 font-medium text-[#0F172A]">{t.subject || t.title || '—'}</td>
                  <td className="py-2.5"><Badge label={t.priority} variant={t.priority === 'HIGH' || t.priority === 'URGENT' ? 'danger' : 'warning'} /></td>
                  <td className="py-2.5"><Badge label={t.status} variant={STATUS_COLORS[t.status?.toLowerCase()] || 'default'} /></td>
                </tr>
              ))}
              {(helpdesk.data || []).length === 0 && <tr><td colSpan="3" className="py-6 text-center text-sm text-[#94A3B8]">No tickets</td></tr>}
            </tbody>
          </table>
        </Card>
      </div>
    </>
  )
})

function AccountantDashboard({ leave, helpdesk }) {
  const pendingLeaves = useMemo(() => (leave.data || []).filter(l => l.status === 'PENDING'), [leave.data])
  const openTickets = useMemo(() => (helpdesk.data || []).filter(t => t.status === 'OPEN'), [helpdesk.data])
  return (
    <>
      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <StatCard title="Pending Leave Approvals" value={pendingLeaves.length} icon={CalendarDays} color="amber" />
        <StatCard title="Open Tickets" value={openTickets.length} icon={Ticket} color="red" />
        <StatCard title="Finance Overview" value="—" icon={Banknote} color="emerald" />
      </div>
      <Card>
        <h3 className="mb-4 text-[14.5px] font-semibold text-[#0F172A]">Recent Leave Requests</h3>
        <table className="w-full text-[13.5px]">
          <thead>
            <tr className="border-b border-[#E2E8F0] text-[11.5px] uppercase tracking-[0.05em] text-[#64748B]">
              <th className="pb-2 text-left font-semibold">Employee</th>
              <th className="pb-2 text-left font-semibold">Type</th>
              <th className="pb-2 text-left font-semibold">Dates</th>
              <th className="pb-2 text-left font-semibold">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#F1F5F9]">
            {(leave.data || []).slice(0, 8).map(l => (
              <tr key={l.id} className="transition-colors hover:bg-[#F8FAFC]">
                <td className="py-2.5 font-medium text-[#0F172A]">{l.employeeName || '—'}</td>
                <td className="py-2.5 text-[#64748B]">{l.leaveTypeName || '—'}</td>
                <td className="py-2.5 text-xs text-[#64748B]">{formatDate(l.startDate)} – {formatDate(l.endDate)}</td>
                <td className="py-2.5"><Badge label={l.status} variant={STATUS_COLORS[l.status?.toLowerCase()] || 'default'} /></td>
              </tr>
            ))}
            {(leave.data || []).length === 0 && <tr><td colSpan="4" className="py-6 text-center text-sm text-[#94A3B8]">No requests</td></tr>}
          </tbody>
        </table>
      </Card>
    </>
  )
}

function DeptManagerDashboard({ leave, headcount }) {
  const pendingLeaves = useMemo(() => (leave.data || []).filter(l => l.status === 'PENDING'), [leave.data])
  return (
    <>
      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard title="Team Employees" value={headcount?.total ?? '—'} icon={Users} color="blue" />
        <StatCard title="Pending Leave Approvals" value={pendingLeaves.length} icon={CalendarDays} color="amber" />
        <StatCard title="Active Employees" value={headcount?.active ?? '—'} icon={CheckCircle2} color="emerald" />
      </div>
      <Card>
        <h3 className="mb-4 text-[14.5px] font-semibold text-[#0F172A]">Pending Leave Requests</h3>
        <div className="space-y-3">
          {pendingLeaves.slice(0, 8).map(l => (
            <div key={l.id} className="flex items-center justify-between text-[13.5px]">
              <div className="flex items-center gap-3">
                <Avatar name={l.employeeName || 'E'} size="sm" />
                <div>
                  <p className="font-medium text-[#0F172A]">{l.employeeName || 'Employee'}</p>
                  <p className="text-xs text-[#64748B]">{l.leaveTypeName} · {formatDate(l.startDate)} – {formatDate(l.endDate)}</p>
                </div>
              </div>
              <Badge label="Pending" variant="warning" />
            </div>
          ))}
          {pendingLeaves.length === 0 && <p className="py-6 text-center text-sm text-[#94A3B8]">No pending leave requests</p>}
        </div>
      </Card>
    </>
  )
}

// ─── Personal attendance section — shown for ALL roles ────────────────────────
export function PersonalAttendanceSection() {
  const dispatch = useDispatch()
  const openPerformanceNotification = usePerformanceNotification()
  const notifications = useSelector(selectNotifications)
  const calendarDays = useSelector(selectCalendarDays)
  const calendarLoading = useSelector(selectCalendarLoading)

  const now = useMemo(() => new Date(), [])
  const [calYear, setCalYear] = useState(now.getFullYear())
  const [calMonth, setCalMonth] = useState(now.getMonth() + 1)
  const [dismissed, setDismissed] = useState(false)
  const [regDay, setRegDay] = useState(null)

  useEffect(() => {
    dispatch(fetchCalendar({ year: calYear, month: calMonth }))
  }, [dispatch, calYear, calMonth])

  useEffect(() => {
    dispatch(fetchNotifications({ page: 0, size: 20 }))
  }, [dispatch])

  const prevMonth = useCallback(() => {
    if (calMonth === 1) { setCalYear(y => y - 1); setCalMonth(12) }
    else setCalMonth(m => m - 1)
  }, [calMonth])

  const nextMonth = useCallback(() => {
    if (calMonth === 12) { setCalYear(y => y + 1); setCalMonth(1) }
    else setCalMonth(m => m + 1)
  }, [calMonth])

  const monthLabel = useMemo(
    () => new Date(calYear, calMonth - 1).toLocaleDateString('en', { month: 'long', year: 'numeric' }),
    [calYear, calMonth]
  )
  const cells = useMemo(() => buildCalendarGrid(calYear, calMonth, calendarDays), [calYear, calMonth, calendarDays])
  const todayStr = now.toLocaleDateString('en-CA', { timeZone: 'Asia/Dubai' })
  const visibleNotifications = dismissed ? [] : (notifications || [])

  function timeAgo(ts) {
    if (!ts) return ''
    const diff = Date.now() - new Date(ts).getTime()
    const mins = Math.floor(diff / 60000)
    if (mins < 60) return `${mins} min ago`
    const hrs = Math.floor(mins / 60)
    if (hrs < 24) return `${hrs} hour${hrs > 1 ? 's' : ''} ago`
    const days = Math.floor(hrs / 24)
    if (days < 7) return `${days} day${days > 1 ? 's' : ''} ago`
    const weeks = Math.floor(days / 7)
    if (weeks < 5) return `${weeks} week${weeks > 1 ? 's' : ''} ago`
    return `${Math.floor(days / 30)} month${Math.floor(days / 30) > 1 ? 's' : ''} ago`
  }

  return (
    <div className="mb-6 grid grid-cols-1 gap-5 xl:grid-cols-3">
      {/* Attendance Calendar */}
      <Card>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#EFF6FF] text-[#2563EB]">
              <CalendarDays className="h-4 w-4" strokeWidth={1.85} />
            </div>
            <h3 className="text-[14.5px] font-semibold text-[#0F172A]">Attendance Calendar</h3>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={prevMonth}
              aria-label="Previous month"
              className="grid size-7 place-items-center rounded-lg border border-[#E2E8F0] text-[#475569] transition-colors hover:border-[#CBD5E1] hover:bg-[#F8FAFC] hover:text-[#0F172A]"
            >
              <ChevronLeft className="h-3.5 w-3.5" strokeWidth={2} />
            </button>
            <button
              type="button"
              onClick={nextMonth}
              aria-label="Next month"
              className="grid size-7 place-items-center rounded-lg border border-[#E2E8F0] text-[#475569] transition-colors hover:border-[#CBD5E1] hover:bg-[#F8FAFC] hover:text-[#0F172A]"
            >
              <ChevronRight className="h-3.5 w-3.5" strokeWidth={2} />
            </button>
          </div>
        </div>
        <p className="mb-3 text-[13px] font-semibold text-[#334155]">{monthLabel}</p>
        {calendarLoading ? (
          <div className="flex justify-center py-10"><Spinner /></div>
        ) : (
          <>
            <div className="mb-1 grid grid-cols-7">
              {WEEKDAYS.map((wd, i) => (
                <div key={wd} className={`py-1 text-center text-[11px] font-semibold uppercase ${i === 0 ? 'text-[#DC2626]' : 'text-[#94A3B8]'}`}>
                  {wd}
                </div>
              ))}
            </div>
            <div className="grid grid-cols-7 gap-y-1">
              {cells.map((cell, idx) => {
                if (!cell) return <div key={`e-${idx}`} />
                const { day, dateStr: ds, data } = cell
                const isToday = ds === todayStr
                const isFuture = !data || data.dayType === 'future'
                const dayType = data?.dayType || (isFuture ? 'future' : 'absent')
                const meta = CAL_DAY_TYPE[dayType] || CAL_DAY_TYPE.future
                const canRegularise = !isFuture && calendarRegularisationAllowed({ ...data, date: ds, dayType }, todayStr)
                const isPendingReg = canRegularise && data?.status === 'regularisation_pending'
                const isRegPresent = !isFuture && isRegularisedPresent(dayType, data)
                const subLabel = getCalendarSubLabel(dayType, data)
                if (canRegularise) {
                  return (
                    <div key={ds} className="flex flex-col items-center justify-start py-0.5">
                      <button
                        type="button"
                        onClick={() => setRegDay({ ...data, date: ds, dayType })}
                        title={isPendingReg ? `${ds} — ${meta.label} (Regularisation pending)` : `${ds} — ${meta.label} · Click to request regularisation`}
                        aria-label={isPendingReg ? `Day ${day}, ${dayType}, regularisation pending` : `Day ${day}, ${dayType}, request regularisation`}
                        className={`relative flex h-8 w-8 max-w-full cursor-pointer items-center justify-center rounded-full text-xs font-semibold tabular-nums transition-all duration-150 hover:scale-110 hover:ring-2 hover:ring-[#F59E0B] hover:ring-offset-1 focus:outline-none focus:ring-2 focus:ring-[#2563EB] focus:ring-offset-1 ${meta.circle} ${isToday ? 'ring-2 ring-[#2563EB] ring-offset-2' : ''}`}
                      >
                        {day}
                        {isPendingReg && (
                          <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-[#2563EB] ring-2 ring-white" aria-hidden="true" />
                        )}
                      </button>
                      <span className="mt-0.5 h-3 text-[9.5px] font-bold leading-none text-[#64748B]">{subLabel}</span>
                    </div>
                  )
                }
                return (
                  <div key={ds} className="flex flex-col items-center justify-start py-0.5">
                    <span
                      title={data?.holidayName || data?.leaveTypeName || meta.label || undefined}
                      className={`relative flex h-8 w-8 max-w-full items-center justify-center rounded-full text-xs font-semibold tabular-nums transition-transform ${
                        isFuture ? 'text-[#CBD5E1]' : meta.circle
                      } ${isToday && !isFuture ? 'ring-2 ring-[#2563EB] ring-offset-2' : ''}`}
                    >
                      {day}
                      {isRegPresent && (
                        <span
                          aria-label="Regularised"
                          className="absolute -right-0.5 -top-0.5 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-emerald-700 text-[9px] font-bold text-white ring-1 ring-white"
                        >
                          ✓
                        </span>
                      )}
                    </span>
                    <span className="mt-0.5 h-3 text-[9.5px] font-bold leading-none text-[#64748B]">{subLabel}</span>
                  </div>
                )
              })}
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-x-2.5 gap-y-1.5 border-t border-[#F1F5F9] pt-3 text-[11.5px] text-[#64748B]">
              {CALENDAR_LEGEND_ITEMS.map((item, idx) => (
                <span key={item.key} className="inline-flex items-center gap-1.5">
                  <span className={`h-2 w-2 flex-shrink-0 rounded-full ${item.dot}`} />
                  <span>{item.label}</span>
                  {idx < CALENDAR_LEGEND_ITEMS.length - 1 && <span aria-hidden="true" className="text-[#CBD5E1]">·</span>}
                </span>
              ))}
              <span className="text-[#64748B]">(L = Leave, PH = Public holiday)</span>
            </div>
          </>
        )}
      </Card>
      <CalendarRegularisationModal
        day={regDay}
        open={Boolean(regDay)}
        onClose={() => setRegDay(null)}
        onSubmitted={() => dispatch(fetchCalendar({ year: calYear, month: calMonth }))}
      />

      {/* Quick Actions */}
      <Card>
        <div className="mb-4 flex items-center gap-2">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#EFF6FF] text-[#2563EB]">
            <Zap className="h-4 w-4" strokeWidth={1.85} />
          </div>
          <h3 className="text-[14.5px] font-semibold text-[#0F172A]">Quick Actions</h3>
        </div>
        <div className="space-y-2.5">
          <Link
            to="/payroll/payslips"
            className="flex w-full items-center justify-between rounded-xl border border-[#E2E8F0] bg-[#F8FAFC]/60 px-4 py-3 text-[13.5px] font-medium text-[#334155] transition-all duration-150 hover:border-[#93C5FD] hover:bg-[#EFF6FF] hover:text-[#1D4ED8]"
          >
            <span className="flex items-center gap-2.5">
              <FileText className="h-4 w-4 text-[#2563EB]" strokeWidth={1.75} />
              Download Payslip
            </span>
            <ChevronRight className="h-4 w-4 text-[#94A3B8]" strokeWidth={2} />
          </Link>
          <Link
            to="/leave"
            className="flex w-full items-center justify-between rounded-xl border border-[#E2E8F0] bg-[#F8FAFC]/60 px-4 py-3 text-[13.5px] font-medium text-[#334155] transition-all duration-150 hover:border-[#93C5FD] hover:bg-[#EFF6FF] hover:text-[#1D4ED8]"
          >
            <span className="flex items-center gap-2.5">
              <CalendarDays className="h-4 w-4 text-[#2563EB]" strokeWidth={1.75} />
              Apply Leave
            </span>
            <ChevronRight className="h-4 w-4 text-[#94A3B8]" strokeWidth={2} />
          </Link>
          <Link
            to="/help"
            className="flex w-full items-center justify-between rounded-xl border border-[#E2E8F0] bg-[#F8FAFC]/60 px-4 py-3 text-[13.5px] font-medium text-[#334155] transition-all duration-150 hover:border-[#93C5FD] hover:bg-[#EFF6FF] hover:text-[#1D4ED8]"
          >
            <span className="flex items-center gap-2.5">
              <Ticket className="h-4 w-4 text-[#2563EB]" strokeWidth={1.75} />
              Help &amp; Support Center
            </span>
            <ChevronRight className="h-4 w-4 text-[#94A3B8]" strokeWidth={2} />
          </Link>
        </div>
      </Card>

      {/* Notifications */}
      <Card>
        <div className="mb-4 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#EFF6FF] text-[#2563EB]">
              <Bell className="h-4 w-4" strokeWidth={1.85} />
            </div>
            <h3 className="text-[14.5px] font-semibold text-[#0F172A]">Notifications</h3>
          </div>
          <div className="flex items-center gap-2 text-xs text-[#64748B]">
            <button
              type="button"
              onClick={() => dispatch(markAllNotificationsRead())}
              className="inline-flex items-center gap-1 transition-colors hover:text-[#2563EB]"
            >
              <CheckCircle2 className="h-3.5 w-3.5" strokeWidth={1.85} /> Mark read
            </button>
            <span className="text-[#CBD5E1]">·</span>
            <button
              type="button"
              onClick={() => setDismissed(true)}
              className="inline-flex items-center gap-0.5 transition-colors hover:text-[#DC2626]"
            >
              <X className="h-3.5 w-3.5" strokeWidth={2} /> Clear
            </button>
          </div>
        </div>
        <div className="max-h-64 space-y-3 overflow-y-auto pr-1">
          {visibleNotifications.length === 0 ? (
            <p className="py-8 text-center text-sm text-[#94A3B8]">No notifications</p>
          ) : (
            visibleNotifications.slice(0, 8).map(n => (
              <div key={n.id} className="flex items-start gap-2.5">
                <span className={`mt-1.5 h-2 w-2 flex-shrink-0 rounded-full ${n.isRead ? 'bg-[#CBD5E1]' : 'bg-[#2563EB]'}`} />
                <div className="min-w-0 flex-1">
                  {performanceNotificationTarget(n) ? (
                    <button
                      type="button"
                      className="text-left text-xs font-medium leading-snug text-[#0F172A] hover:text-[#2563EB] hover:underline"
                      onClick={() => openPerformanceNotification(n, async () => {
                        if (!n.isRead) { try { await dispatch(markNotificationRead(n.id)).unwrap() } catch { /* ignore */ } }
                      })}
                    >
                      {n.message || n.title || 'Notification'}
                    </button>
                  ) : (
                    <p className="text-xs font-medium leading-snug text-[#0F172A]">{n.message || n.title || 'Notification'}</p>
                  )}
                  <p className="mt-0.5 text-[11px] text-[#94A3B8]">
                    {timeAgo(n.createdAt || n.timestamp)} by {n.triggeredBy || n.senderName || 'system'}
                  </p>
                </div>
                {!n.isRead && (
                  <button
                    type="button"
                    onClick={() => dispatch(markNotificationRead(n.id))}
                    aria-label="Mark notification as read"
                    className="flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full bg-[#EFF6FF] text-[#2563EB] transition-colors hover:bg-[#2563EB] hover:text-white"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" strokeWidth={2} />
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      </Card>
    </div>
  )
}

// ─── Main Dashboard ────────────────────────────────────────────────────────────

export default function DashboardPage() {
  const navigate = useNavigate()
  const dispatch = useDispatch()
  const { isPlatformAdmin, isEnterpriseAdmin, isBranchAdmin, isHRManager, isAccountant, isDeptManager, user, effectiveCompanyId } = useAuth()
  const leave = useSelector(s => s.leave)
  const helpdesk = useSelector(s => s.helpdesk)
  const organizations = useSelector(s => s.organizations)
  const companies = useSelector(s => s.companies)
  const headcount = useSelector(s => s.reports.headcount)
  const attendanceReport = useSelector(s => s.reports.attendance)
  const branchesSummary = useSelector(selectBranchesSummary)
  const employeeDashboard = useSelector(s => s.employees.employeeDashboard)
  const attendanceDashboard = useSelector(s => s.attendance.dashboard)

  const isSuperAdmin = isPlatformAdmin()
  const isEntAdmin = isEnterpriseAdmin()
  const isBranchMgr = isBranchAdmin()
  const isHR = isHRManager()
  const isAcc = isAccountant()
  const isDeptMgr = isDeptManager()
  const isManagerTier = isSuperAdmin || isEntAdmin || isBranchMgr || isHR || isAcc || isDeptMgr

  const selectedCompanyId = useSelector(s => s.auth.selectedCompanyId)
  const isSuperAdminViewingCompany = isSuperAdmin && !!selectedCompanyId

  const platformCompanies = useSelector(selectPlatformCompanies)
  const selectedCompany = useMemo(
    () => platformCompanies.find(c => String(c.id) === String(selectedCompanyId)),
    [platformCompanies, selectedCompanyId]
  )
  const effectiveHeadOfficeId = selectedCompany?.type === 'BRANCH' && selectedCompany?.parentCompanyId
    ? selectedCompany.parentCompanyId
    : selectedCompanyId

  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Dubai' })
  const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toLocaleDateString('en-CA', { timeZone: 'Asia/Dubai' })
  const headOfficeId = user?.companyId

  const branchSummaryList = useMemo(() => (
    isSuperAdminViewingCompany
      ? (branchesSummary[effectiveHeadOfficeId] || [])
      : headOfficeId ? (branchesSummary[headOfficeId] || []) : []
  ), [isSuperAdminViewingCompany, branchesSummary, effectiveHeadOfficeId, headOfficeId])

  useEffect(() => {
    dispatch(fetchLeave({ page: 0, size: 10 }))
    dispatch(fetchTickets({ page: 0, size: 10 }))
    if (isManagerTier) {
      dispatch(fetchHeadcountReport({}))
      dispatch(fetchAttendanceReport({ from: weekAgo, to: today }))
    }
    if (effectiveCompanyId && isManagerTier) {
      dispatch(fetchEmployeeDashboard({ companyId: effectiveCompanyId }))
      dispatch(fetchAttendanceDashboard({ companyId: effectiveCompanyId, date: today }))
      dispatch(fetchToday({ companyId: effectiveCompanyId }))
    }
    if (user?.employeeId) dispatch(fetchMyWorkInfo())
    if (isSuperAdmin && !selectedCompanyId) dispatch(fetchOrganizations({ page: 0, size: 100 }))
    if (isSuperAdminViewingCompany) dispatch(fetchBranchesSummary(effectiveHeadOfficeId))
    if (isEntAdmin && headOfficeId) dispatch(fetchBranchesSummary(headOfficeId))
  }, [dispatch, isSuperAdmin, isEntAdmin, isManagerTier, effectiveCompanyId, selectedCompanyId, effectiveHeadOfficeId, user?.employeeId]) // eslint-disable-line react-hooks/exhaustive-deps

  const subtitle = isSuperAdminViewingCompany
    ? 'Company admin view — head office & branches'
    : isSuperAdmin
    ? 'Platform overview — all client organizations'
    : isEntAdmin
      ? 'Head office overview — all branches'
      : isBranchMgr
        ? `Branch overview — ${user?.companyName || 'your branch'}`
        : isHR
          ? 'HR overview — your scope'
          : isAcc
            ? 'Finance overview'
            : isDeptMgr
              ? 'Department overview'
              : `Welcome back, ${getProfileDisplayName(user, 'there').split(/\s+/)[0]}`

  const clock = useDashboardClock(user)
  const { LocationModal } = clock

  return (
    <div>
      <LocationModal />
      <PageHeader
        icon={LayoutDashboard}
        title="Dashboard"
        subtitle={subtitle}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <ClockActionButton user={user} {...clock} />
            <IosAppInstallButton />
            <Button onClick={() => navigate('/performance')}>
              <span>Performance</span>
              <ChevronRight className="h-4 w-4" strokeWidth={2} />
            </Button>
          </div>
        }
      />

      <WelcomeAttendanceCard user={user} clock={clock} />

      <PersonalAttendanceSection />

      {isSuperAdmin && !selectedCompanyId && (
        <PlatformAdminDashboard
          organizations={organizations}
          headcount={headcount}
          leave={leave}
          helpdesk={helpdesk}
        />
      )}

      {isSuperAdminViewingCompany && (
        <EnterpriseAdminDashboard
          branchSummaryList={branchSummaryList}
          headcount={headcount}
          leave={leave}
          attendanceReport={attendanceReport}
          helpdesk={helpdesk}
          companies={companies}
        />
      )}

      {isEntAdmin && (
        <EnterpriseAdminDashboard
          branchSummaryList={branchSummaryList}
          headcount={headcount}
          leave={leave}
          attendanceReport={attendanceReport}
          helpdesk={helpdesk}
          companies={companies}
        />
      )}

      {(isBranchMgr || isHR) && (
        <BranchHRDashboard
          headcount={employeeDashboard || headcount}
          attendanceDashboard={attendanceDashboard}
          attendanceReport={attendanceReport}
          leave={leave}
          helpdesk={helpdesk}
        />
      )}

      {isAcc && (
        <AccountantDashboard leave={leave} helpdesk={helpdesk} />
      )}

      {isDeptMgr && (
        <DeptManagerDashboard leave={leave} headcount={employeeDashboard || headcount} />
      )}
    </div>
  )
}
