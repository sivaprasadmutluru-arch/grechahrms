import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Check, ExternalLink, X } from 'lucide-react'
import toast from 'react-hot-toast'
import api from '../../services/api'
import Modal from '../../components/common/Modal'
import Button from '../../components/common/Button'
import Badge from '../../components/common/Badge'
import Spinner from '../../components/common/Spinner'
import { formatDate } from '../../utils/formatters'

const RELATED_ID_FIELDS = ['relatedEntityId', 'relatedId', 'entityId', 'referenceId', 'targetId']

export function extractReviewTarget(notification) {
  if (!notification) return null
  let relatedId = null
  for (const field of RELATED_ID_FIELDS) {
    if (notification[field] != null && notification[field] !== '') {
      relatedId = notification[field]
      break
    }
  }
  if (!relatedId) return null

  const key = String(notification.relatedEntity || notification.type || notification.category || '')
    .replace(/[^a-z0-9]/gi, '')
    .toUpperCase()
  const text = `${notification.title || ''} ${notification.message || ''}`.toLowerCase()

  if (key === 'LEAVE' || key === 'LEAVEREQUEST' || (!key && text.includes('leave'))) {
    return { kind: 'leave', id: Number(relatedId), route: '/leave' }
  }
  if (
    key === 'REGULARISATIONREQUEST' ||
    key === 'ATTENDANCEREGULARISATION' ||
    key === 'ATTENDANCEREGULARISATIONREQUEST' ||
    (!key && (text.includes('regularis') || text.includes('regulariz')))
  ) {
    return { kind: 'regularisation', id: Number(relatedId), route: '/attendance/regularisation' }
  }
  return null
}

function statusBadgeVariant(status) {
  const s = String(status || '').toUpperCase()
  if (s === 'APPROVED') return 'success'
  if (s === 'REJECTED' || s === 'DECLINED' || s === 'CANCELLED') return 'danger'
  return 'warning'
}

export default function RequestReviewDrawer({ notification, onClose, onActionComplete }) {
  const navigate = useNavigate()
  const target = extractReviewTarget(notification)
  const [loading, setLoading] = useState(false)
  const [details, setDetails] = useState(null)
  const [loadError, setLoadError] = useState(null)
  const [remarks, setRemarks] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!target) {
      setDetails(null)
      setLoadError(null)
      setRemarks('')
      return
    }
    let active = true
    setLoading(true)
    setLoadError(null)
    setRemarks('')

    const fetchDetails = async () => {
      try {
        if (target.kind === 'leave') {
          const res = await api.get(`/leave/requests/${target.id}`)
          if (active) setDetails(res.data || null)
        } else {
          const [allRes, pendingRes] = await Promise.all([
            api.get('/attendance/regularisation').catch(() => null),
            api.get('/attendance/regularisation/pending-approval').catch(() => null),
          ])
          const allRows = Array.isArray(allRes?.data?.content) ? allRes.data.content : (Array.isArray(allRes?.data) ? allRes.data : [])
          const pendingRows = Array.isArray(pendingRes?.data?.content) ? pendingRes.data.content : (Array.isArray(pendingRes?.data) ? pendingRes.data : [])
          const found = [...pendingRows, ...allRows].find(r => Number(r.id) === target.id) || null
          if (active) setDetails(found)
        }
      } catch {
        if (active) setLoadError('Unable to load request details.')
      } finally {
        if (active) setLoading(false)
      }
    }

    fetchDetails()
    return () => { active = false }
  }, [target?.kind, target?.id])

  if (!notification || !target) return null

  const rawStatus = String(details?.status || '').toUpperCase()
  const isPending = rawStatus === 'PENDING' || rawStatus === 'REQUESTED'

  const handleApprove = async () => {
    if (busy || !isPending) return
    setBusy(true)
    try {
      if (target.kind === 'leave') {
        await api.post(`/leave/requests/${target.id}/approve`)
        toast.success('Leave request approved')
      } else {
        await api.post(`/attendance/regularisation/${target.id}/approve`, { remarks: remarks.trim() })
        toast.success('Regularisation request approved')
      }
      onActionComplete?.('Approved', notification)
      onClose?.()
    } catch (err) {
      toast.error(err.response?.data?.message || 'Unable to approve request')
    } finally {
      setBusy(false)
    }
  }

  const handleDecline = async () => {
    if (busy || !isPending) return
    if (target.kind === 'regularisation' && !remarks.trim()) {
      toast.error('Please enter a reason for declining')
      return
    }
    setBusy(true)
    try {
      if (target.kind === 'leave') {
        await api.post(`/leave/requests/${target.id}/reject`, { reason: remarks.trim() })
        toast.success('Leave request declined')
      } else {
        await api.post(`/attendance/regularisation/${target.id}/reject`, { remarks: remarks.trim() })
        toast.success('Regularisation request declined')
      }
      onActionComplete?.('Declined', notification)
      onClose?.()
    } catch (err) {
      toast.error(err.response?.data?.message || 'Unable to decline request')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open
      onClose={() => { if (!busy) onClose?.() }}
      variant="drawer"
      size="md"
      title={target.kind === 'leave' ? 'Leave Request Review' : 'Regularisation Request Review'}
      subtitle={notification.title || notification.message || ''}
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => {
              onClose?.()
              navigate(target.route)
            }}
          >
            <ExternalLink className="h-3.5 w-3.5" />
            <span>Open full page</span>
          </Button>
          {isPending && (
            <div className="flex items-center gap-2">
              <Button type="button" variant="danger" size="sm" disabled={busy} onClick={handleDecline}>
                <X className="h-3.5 w-3.5" />
                <span>Decline</span>
              </Button>
              <Button type="button" size="sm" loading={busy} onClick={handleApprove}>
                <Check className="h-3.5 w-3.5" />
                <span>Approve</span>
              </Button>
            </div>
          )}
        </div>
      }
    >
      {loading ? (
        <Spinner className="py-12" />
      ) : loadError ? (
        <p className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700">{loadError}</p>
      ) : !details ? (
        <div className="space-y-3">
          <p className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600">
            {notification.message || 'Request details are no longer available.'}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex items-center justify-between rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wide text-[#64748B]">Employee</p>
              <p className="mt-0.5 text-sm font-semibold text-[#0F172A]">
                {details.employeeName || details.employee?.fullName || 'Employee'}
              </p>
            </div>
            <Badge label={rawStatus || 'PENDING'} variant={statusBadgeVariant(rawStatus)} />
          </div>

          {target.kind === 'leave' ? (
            <div className="grid grid-cols-2 gap-3 rounded-xl border border-[#E2E8F0] bg-white p-4 text-xs">
              <div>
                <p className="text-[#64748B]">Leave Type</p>
                <p className="mt-0.5 font-semibold text-[#0F172A]">{details.leaveTypeName || details.leaveType?.name || '—'}</p>
              </div>
              <div>
                <p className="text-[#64748B]">Duration</p>
                <p className="mt-0.5 font-semibold text-[#0F172A]">
                  {details.requestedDays != null ? `${details.requestedDays} day(s)` : (details.leaveDuration || '—')}
                </p>
              </div>
              <div>
                <p className="text-[#64748B]">From</p>
                <p className="mt-0.5 font-semibold text-[#0F172A]">{details.startDate ? formatDate(details.startDate) : '—'}</p>
              </div>
              <div>
                <p className="text-[#64748B]">To</p>
                <p className="mt-0.5 font-semibold text-[#0F172A]">{details.endDate ? formatDate(details.endDate) : '—'}</p>
              </div>
              {details.description && (
                <div className="col-span-2 border-t border-[#F1F5F9] pt-2.5">
                  <p className="text-[#64748B]">Reason</p>
                  <p className="mt-1 leading-relaxed text-[#334155]">{details.description}</p>
                </div>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3 rounded-xl border border-[#E2E8F0] bg-white p-4 text-xs">
              <div>
                <p className="text-[#64748B]">Attendance Date</p>
                <p className="mt-0.5 font-semibold text-[#0F172A]">{details.attendanceDate ? formatDate(details.attendanceDate) : '—'}</p>
              </div>
              <div>
                <p className="text-[#64748B]">Category</p>
                <p className="mt-0.5 font-semibold text-[#0F172A]">{details.reasonCategory || details.requestType || 'Regularisation'}</p>
              </div>
              <div>
                <p className="text-[#64748B]">Requested Check In</p>
                <p className="mt-0.5 font-semibold text-[#0F172A]">{details.requestedCheckIn || details.checkIn || '—'}</p>
              </div>
              <div>
                <p className="text-[#64748B]">Requested Check Out</p>
                <p className="mt-0.5 font-semibold text-[#0F172A]">{details.requestedCheckOut || details.checkOut || '—'}</p>
              </div>
              {(details.reason || details.explanation) && (
                <div className="col-span-2 border-t border-[#F1F5F9] pt-2.5">
                  <p className="text-[#64748B]">Employee Reason</p>
                  <p className="mt-1 leading-relaxed text-[#334155]">{details.reason || details.explanation}</p>
                </div>
              )}
            </div>
          )}

          {isPending ? (
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#334155]">
                Reviewer note {target.kind === 'regularisation' ? '(optional for approve, required for decline)' : '(optional)'}
              </label>
              <textarea
                rows={3}
                value={remarks}
                onChange={e => setRemarks(e.target.value)}
                placeholder="Add a note or reason..."
                className="block w-full rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0F172A] focus:border-[#6854E8] focus:outline-none focus:ring-2 focus:ring-[#6854E8]/15"
              />
            </div>
          ) : (
            <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600">
              This request has already been <strong>{rawStatus.toLowerCase()}</strong>.
            </div>
          )}
        </div>
      )}
    </Modal>
  )
}
