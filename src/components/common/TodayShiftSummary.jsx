import { useEffect, useState } from 'react'
import { CalendarDays } from 'lucide-react'
import WeeklyShiftDialog from './WeeklyShiftDialog'
import { shiftSummaryName } from '../../utils/shiftSummary'

function timeLabel(value) {
  if (!value) return ''
  const [hour, minute] = value.split(':').map(Number)
  if (!Number.isInteger(hour) || !Number.isInteger(minute)) return ''
  return `${hour % 12 || 12}:${String(minute).padStart(2, '0')} ${hour >= 12 ? 'PM' : 'AM'}`
}

export default function TodayShiftSummary({ status, fallbackName }) {
  const [now, setNow] = useState(Date.now)
  const [scheduleOpen, setScheduleOpen] = useState(false)
  const displayName = shiftSummaryName(status, fallbackName)
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30000)
    return () => clearInterval(timer)
  }, [])
  const start = timeLabel(status?.shiftStartTime)
  const end = timeLabel(status?.shiftEndTime)
  const beforeStart = !status?.online && status?.shiftStartsAt && now < new Date(status.shiftStartsAt).getTime()
  return (
    <div className="min-w-0">
      <p className="whitespace-nowrap text-[11px] font-semibold uppercase tracking-[0.08em] text-[#94A3B8]">
        Today’s Shift
      </p>
      {displayName ? (
        <button
          type="button"
          onClick={() => setScheduleOpen(true)}
          aria-haspopup="dialog"
          aria-expanded={scheduleOpen}
          title="View weekly shift schedule"
          className="mt-1 inline-flex max-w-full items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#EFF6FF] px-2.5 py-1 text-[13px] font-semibold text-[#1D4ED8] transition-colors hover:bg-[#DBEAFE] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30"
        >
          <CalendarDays className="h-3.5 w-3.5 shrink-0 text-[#2563EB]" aria-hidden="true" />
          <span className="truncate">{displayName}</span>
        </button>
      ) : (
        <p className="mt-1 whitespace-nowrap text-[13px] font-medium text-[#64748B]">Not assigned</p>
      )}
      {start && end && (
        <p className="mt-1 whitespace-nowrap text-xs font-medium text-[#475569] tabular-nums">
          {start} – {end}
          {status?.shiftEndsNextDay && <span className="ml-1 text-[11px] text-[#64748B]">(next day)</span>}
        </p>
      )}
      {status?.shiftDayOff ? (
        <p className="mt-0.5 whitespace-nowrap text-xs text-[#64748B]">Scheduled day off</p>
      ) : beforeStart && start && status?.attendanceRequired !== false && (
        <p className="mt-0.5 whitespace-nowrap text-xs font-medium text-[#2563EB]" role="status">
          Shift starts at {start}
        </p>
      )}
      <WeeklyShiftDialog open={scheduleOpen} onClose={() => setScheduleOpen(false)} />
    </div>
  )
}
