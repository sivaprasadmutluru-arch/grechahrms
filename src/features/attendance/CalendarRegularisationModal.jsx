import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useDispatch } from 'react-redux'
import { toast } from 'react-hot-toast'
import { regularisationOptions } from './calendarRegularisation'
import { Clock, AlertTriangle, CheckCircle2, ArrowRight, LogIn, LogOut, Info } from 'lucide-react'
import Modal from '../../components/common/Modal'
import Button from '../../components/common/Button'
import TimePicker from '../../components/common/TimePicker'
import { submitRequest, fetchMyRequests, fetchUnresolvedRegularisations } from './regularisationSlice'

function toTimeInput(val) {
  if (!val) return ''
  return String(val).slice(0, 5)
}

function formatDisplayTime(utcIso, fallback) {
  if (utcIso) {
    return new Date(utcIso).toLocaleTimeString('en', {
      hour: '2-digit',
      minute: '2-digit',
      timeZone: 'Asia/Dubai',
    })
  }
  if (fallback) return String(fallback).slice(0, 5)
  return 'Not recorded'
}

function formatHours(val) {
  if (val == null) return null
  const h = Math.floor(val)
  const m = Math.round((val - h) * 60)
  return `${String(h).padStart(2, '0')}h ${String(m).padStart(2, '0')}m`
}

function formatDayHeading(dateStr) {
  if (!dateStr) return ''
  const [y, m, d] = String(dateStr).split('-').map(Number)
  if (!y || !m || !d) return String(dateStr)
  return new Date(Date.UTC(y, m - 1, d, 12, 0, 0)).toLocaleDateString('en', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  })
}

function defaultRequestTypeForDay(day) {
  const options = regularisationOptions(day)
  if (!day?.attendanceId || !day?.checkIn || !day?.checkOut || day?.autoCheckedOut) {
    return options.find(o => o.value === 'MISSING_PUNCH')?.value || options[0]?.value || ''
  }
  return options[0]?.value || ''
}

function getPunchAnalysis(day) {
  const missingIn = !day?.checkIn
  const missingOut = !day?.checkOut
  const autoCheckedOut = Boolean(day?.autoCheckedOut)
  const lateIn = Boolean(day?.types?.includes('LATE_COME'))
  const earlyOut = Boolean(day?.types?.includes('EARLY_OUT'))
  const checkoutReview = Boolean(day?.checkoutNeedsReview) || Number(day?.lateCheckoutSeconds) > 0
  const shortHours = Number(day?.pendingHour) > 0

  const needsIn = missingIn || lateIn
  const needsOut = missingOut || autoCheckedOut || earlyOut || checkoutReview

  let neededLabel = 'Irregular attendance — review needed'
  if (needsIn && needsOut) neededLabel = 'Check-in & Check-out regularisation needed'
  else if (needsIn) neededLabel = 'Check-in regularisation needed'
  else if (needsOut) neededLabel = 'Check-out regularisation needed'
  else if (shortHours) neededLabel = 'Working hours shortfall — regularisation needed'

  return {
    missingIn,
    missingOut,
    autoCheckedOut,
    lateIn,
    earlyOut,
    checkoutReview,
    shortHours,
    needsIn,
    needsOut,
    neededLabel,
  }
}

export default function CalendarRegularisationModal({ day, open, onClose, onSubmitted }) {
  const dispatch = useDispatch()
  const [requestType, setRequestType] = useState('MISSING_PUNCH')
  const [reason, setReason] = useState('')
  const [requestedCheckIn, setRequestedCheckIn] = useState('')
  const [requestedCheckOut, setRequestedCheckOut] = useState('')
  const [attachmentUrl, setAttachmentUrl] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  const isPending = day?.status === 'regularisation_pending'
  const isAbsent = day?.dayType === 'absent'

  useEffect(() => {
    if (!open || !day) return
    setRequestType(defaultRequestTypeForDay(day))
    setReason('')
    setRequestedCheckIn(toTimeInput(day.checkIn))
    setRequestedCheckOut(day.autoCheckedOut ? '' : toTimeInput(day.checkOut))
    setAttachmentUrl('')
    setError('')
  }, [open, day])

  const availableTypes = regularisationOptions(day)
  const showTimings = !day?.attendanceId || ['MISSING_PUNCH', 'WORKING_HOURS_CORRECTION'].includes(requestType)
  const analysis = getPunchAnalysis(day)

  async function handleSubmit(event) {
    event.preventDefault()
    if (!day || submitting || isPending) return
    if (!requestType) {
      setError('Please select a regularisation reason type.')
      return
    }
    if (!reason.trim()) {
      setError('Please enter a reason for regularisation.')
      return
    }
    if (!availableTypes.some(type => type.value === requestType)) {
      setError('Choose a valid option for this date.')
      return
    }
    if (!day.attendanceId && !requestedCheckIn) {
      setError('Enter the requested check-in time for this absent date.')
      return
    }
    if (day.attendanceId && day.autoCheckedOut && showTimings && !requestedCheckOut) {
      setError('Enter your actual check-out time.')
      return
    }

    const payload = {
      ...(day.attendanceId ? { attendanceId: day.attendanceId } : { attendanceDate: String(day.date) }),
      requestType,
      reason: reason.trim(),
      ...(showTimings && requestedCheckIn ? { requestedCheckIn } : {}),
      ...(showTimings && requestedCheckOut ? { requestedCheckOut } : {}),
      ...(attachmentUrl.trim() ? { attachmentUrl: attachmentUrl.trim() } : {}),
    }

    setSubmitting(true)
    setError('')
    try {
      await dispatch(submitRequest(payload)).unwrap()
      toast.success('Regularisation request submitted')
      dispatch(fetchMyRequests())
      dispatch(fetchUnresolvedRegularisations())
      onSubmitted?.()
      onClose?.()
    } catch (err) {
      const msg = typeof err === 'string' ? err : err?.message || 'Failed to submit regularisation request'
      setError(msg)
      toast.error(msg)
    } finally {
      setSubmitting(false)
    }
  }

  const cardTheme = isPending
    ? 'border-blue-200 bg-blue-50/70'
    : isAbsent
    ? 'border-rose-200 bg-rose-50/70'
    : 'border-amber-200 bg-amber-50/70'

  const statusBadgeTheme = isPending
    ? 'bg-blue-600 text-white'
    : isAbsent
    ? 'bg-rose-600 text-white'
    : 'bg-amber-500 text-white'

  const statusBadgeText = isPending ? 'Pending Approval' : isAbsent ? 'Absent' : 'Irregular'

  return (
    <Modal
      open={Boolean(open && day)}
      onClose={() => { if (!submitting) onClose?.() }}
      title={isPending ? 'Regularisation Request Pending' : 'Request Attendance Regularisation'}
      size="md"
      footer={
        isPending ? (
          <div className="flex flex-wrap items-center justify-end gap-2">
            <Button type="button" variant="secondary" onClick={onClose}>Close</Button>
            <Link
              to="/attendance/regularisation"
              onClick={onClose}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#2563EB] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#1D4ED8]"
            >
              View My Requests
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-end gap-2">
            <Button type="button" variant="secondary" disabled={submitting} onClick={onClose}>Cancel</Button>
            <Button type="submit" form="calendar-regularisation-form" loading={submitting} disabled={submitting}>
              Submit Regularisation
            </Button>
          </div>
        )
      }
    >
      {day && (
        <div className="space-y-4">
          {/* Date & clear punch status summary */}
          <div className={`rounded-xl border p-3.5 ${cardTheme}`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-sm font-semibold text-[#0F172A]">{formatDayHeading(day.date)}</p>
                {day.shiftName && <p className="mt-0.5 text-xs text-[#64748B]">{day.shiftName}</p>}
              </div>
              <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${statusBadgeTheme}`}>
                <AlertTriangle className="h-3 w-3" />
                {statusBadgeText}
              </span>
            </div>

            {/* Clear action-needed banner */}
            <div className="mt-2.5 flex items-center gap-2 rounded-lg bg-white/85 px-2.5 py-1.5 text-xs font-semibold text-[#0F172A] ring-1 ring-slate-200/80">
              <Info className="h-3.5 w-3.5 shrink-0 text-[#2563EB]" />
              <span>{analysis.neededLabel}</span>
            </div>

            {/* Side-by-side Check-In & Check-Out cards */}
            <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
              {/* Check-In Box */}
              <div className="rounded-lg border border-slate-200/80 bg-white p-2.5">
                <div className="flex items-center justify-between gap-1">
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wide text-[#64748B]">
                    <LogIn className="h-3 w-3 text-emerald-600" />
                    Check-In
                  </span>
                  <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                    analysis.missingIn
                      ? 'bg-rose-100 text-rose-700'
                      : analysis.lateIn
                      ? 'bg-amber-100 text-amber-800'
                      : 'bg-emerald-100 text-emerald-700'
                  }`}>
                    {analysis.missingIn ? 'Missing' : analysis.lateIn ? 'Late In' : 'On Time'}
                  </span>
                </div>
                <p className="mt-1 text-sm font-bold text-[#0F172A]">
                  {formatDisplayTime(day.checkInUtc, day.checkIn)}
                </p>
                <p className="mt-0.5 text-[11px] text-[#64748B]">
                  {analysis.missingIn
                    ? 'Regularisation needed'
                    : analysis.lateIn
                    ? 'Late arrival · Regularisation needed'
                    : 'Recorded accurately'}
                </p>
              </div>

              {/* Check-Out Box */}
              <div className="rounded-lg border border-slate-200/80 bg-white p-2.5">
                <div className="flex items-center justify-between gap-1">
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wide text-[#64748B]">
                    <LogOut className="h-3 w-3 text-blue-600" />
                    Check-Out
                  </span>
                  <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                    analysis.missingOut
                      ? 'bg-rose-100 text-rose-700'
                      : analysis.autoCheckedOut || analysis.earlyOut || analysis.checkoutReview
                      ? 'bg-amber-100 text-amber-800'
                      : 'bg-emerald-100 text-emerald-700'
                  }`}>
                    {analysis.missingOut
                      ? 'Missing'
                      : analysis.autoCheckedOut
                      ? 'Auto-checked out'
                      : analysis.earlyOut
                      ? 'Early Out'
                      : analysis.checkoutReview
                      ? 'Needs Review'
                      : 'Recorded'}
                  </span>
                </div>
                <p className="mt-1 text-sm font-bold text-[#0F172A]">
                  {formatDisplayTime(day.checkOutUtc, day.checkOut)}
                  {analysis.autoCheckedOut && <span className="ml-1 text-xs font-medium text-amber-700">(Auto)</span>}
                </p>
                <p className="mt-0.5 text-[11px] text-[#64748B]">
                  {analysis.missingOut
                    ? 'Regularisation needed'
                    : analysis.autoCheckedOut
                    ? 'No manual punch · Enter actual out time'
                    : analysis.earlyOut
                    ? 'Early departure · Regularisation needed'
                    : analysis.checkoutReview
                    ? 'Late/unverified checkout · Needs review'
                    : 'Recorded accurately'}
                </p>
              </div>
            </div>

            {(day.workedHour != null || day.pendingHour > 0) && (
              <div className="mt-2.5 flex flex-wrap items-center gap-4 text-xs text-[#475569]">
                {day.workedHour != null && (
                  <span className="inline-flex items-center gap-1">
                    <Clock className="h-3.5 w-3.5 text-[#64748B]" />
                    Worked: <strong className="text-[#0F172A]">{formatHours(day.workedHour)}</strong>
                  </span>
                )}
                {day.pendingHour > 0 && (
                  <span>
                    Shortfall: <strong className="text-rose-600">{formatHours(day.pendingHour)}</strong>
                  </span>
                )}
              </div>
            )}
          </div>

          {isPending ? (
            <div className="flex items-start gap-2.5 rounded-xl border border-indigo-100 bg-indigo-50/70 p-3.5 text-sm text-indigo-950">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600" />
              <p>
                A regularisation request has already been submitted for this date and is awaiting approval. You can check its status under <strong>Attendance → Regularisation</strong>.
              </p>
            </div>
          ) : (
            <form id="calendar-regularisation-form" onSubmit={handleSubmit} className="space-y-3.5">
              <div>
                <label htmlFor="cal-reg-type" className="mb-1 block text-sm font-medium text-[#334155]">
                  Regularisation Type <span className="text-rose-500">*</span>
                </label>
                <select
                  id="cal-reg-type"
                  value={requestType}
                  onChange={e => setRequestType(e.target.value)}
                  disabled={submitting}
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-sm text-[#0F172A] focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20"
                >
                  {availableTypes.map(t => (
                    <option key={t.value} value={t.value}>{t.label}</option>
                  ))}
                </select>
                <p className="mt-1 text-xs text-slate-500">
                  {analysis.autoCheckedOut
                    ? 'Your check-in time is preserved. Enter your actual check-out time and explain why auto-checkout occurred.'
                    : requestType === 'OFFICIAL_DUTY'
                    ? 'Select this if you worked from a client site or outside the office.'
                    : requestType === 'MISSING_PUNCH'
                    ? 'Enter the missing check-in or check-out time and explain the reason below.'
                    : 'Enter the corrected punch time(s) and explain the reason below.'}
                </p>
              </div>

              {showTimings && (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="cal-reg-in" className="mb-1 block text-sm font-medium text-[#334155]">
                      Requested Check In {(!day.attendanceId || analysis.needsIn) && <span className="text-rose-500">*</span>}
                    </label>
                    <TimePicker
                      id="cal-reg-in"
                      value={requestedCheckIn}
                      onChange={setRequestedCheckIn}
                      disabled={submitting}
                      placeholder="Select check-in time"
                    />
                  </div>
                  <div>
                    <label htmlFor="cal-reg-out" className="mb-1 block text-sm font-medium text-[#334155]">
                      Requested Check Out {analysis.needsOut && <span className="text-rose-500">*</span>}
                    </label>
                    <TimePicker
                      id="cal-reg-out"
                      value={requestedCheckOut}
                      onChange={setRequestedCheckOut}
                      disabled={submitting}
                      placeholder="Select check-out time"
                    />
                  </div>
                </div>
              )}

              <div>
                <label htmlFor="cal-reg-reason" className="mb-1 block text-sm font-medium text-[#334155]">
                  {analysis.autoCheckedOut ? 'Reason for Auto-Checkout' : 'Reason'} <span className="text-rose-500">*</span>
                </label>
                <textarea
                  id="cal-reg-reason"
                  rows={3}
                  required
                  value={reason}
                  onChange={e => setReason(e.target.value)}
                  disabled={submitting}
                  placeholder={analysis.autoCheckedOut
                    ? 'Explain why you did not manually check out (e.g., forgot to punch out, left after client call)...'
                    : 'Explain why this attendance record needs regularisation...'}
                  className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-sm text-[#0F172A] focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20"
                />
              </div>

              <div>
                <label htmlFor="cal-reg-attachment" className="mb-1 block text-sm font-medium text-[#334155]">
                  Attachment URL <span className="font-normal text-[#94A3B8]">(optional)</span>
                </label>
                <input
                  id="cal-reg-attachment"
                  type="url"
                  value={attachmentUrl}
                  onChange={e => setAttachmentUrl(e.target.value)}
                  disabled={submitting}
                  placeholder="https://..."
                  className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-sm text-[#0F172A] focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20"
                />
              </div>

              {error && (
                <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
                  {error}
                </p>
              )}
            </form>
          )}
        </div>
      )}
    </Modal>
  )
}
