import { useCallback, useEffect, useMemo, useState } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { useNavigate } from 'react-router-dom'
import { Bell, Check, CheckCheck, Pencil, Trash2, X } from 'lucide-react'
import { fetchAll, markRead, markAllRead, deleteNotification, deleteAllNotifications, selectAll, selectLoading } from './notificationsSlice'
import api from '../../services/api'
import PageHeader from '../../components/common/PageHeader'
import Button from '../../components/common/Button'
import Input from '../../components/common/Input'
import Modal from '../../components/common/Modal'
import Spinner from '../../components/common/Spinner'
import EmptyState from '../../components/common/EmptyState'
import { formatDateTime } from '../../utils/formatters'
import toast from 'react-hot-toast'
import ConfirmModal from '../../components/common/ConfirmModal'
import { performanceNotificationTarget } from './performanceNotificationRoute'
import usePerformanceNotification from './usePerformanceNotification'

const ROUTE_FIELDS = ['redirectUrl', 'redirectPath', 'targetUrl', 'targetPath', 'actionUrl', 'actionPath', 'link', 'url', 'path']
const RELATED_ID_FIELDS = ['relatedEntityId', 'relatedId', 'entityId', 'referenceId', 'targetId']

const asLocalRoute = (value) => {
  if (!value || typeof value !== 'string') return null
  const trimmed = value.trim()
  if (!trimmed) return null

  try {
    const parsed = new URL(trimmed, window.location.origin)
    if (parsed.origin === window.location.origin) return `${parsed.pathname}${parsed.search}${parsed.hash}`
  } catch {
    // Fall through and handle plain relative paths.
  }

  if (trimmed.startsWith('/')) return trimmed
  if (!trimmed.includes('://')) return `/${trimmed.replace(/^\/+/, '')}`
  return null
}

const getRelatedId = (notification) => {
  for (const field of RELATED_ID_FIELDS) {
    if (notification[field] !== undefined && notification[field] !== null && notification[field] !== '') {
      return notification[field]
    }
  }
  return null
}

const entityKey = (value) => String(value || '').replace(/[^a-z0-9]/gi, '').toUpperCase()

const RELATED_ENTITY_ROUTES = {
  SMARTPERFORMANCE: (id) => `/performance/employees/${id}`,
  CARRAPPROVAL: (id) => `/performance/archive?id=${id}`,
  CARRACKNOWLEDGEMENT: (id) => `/performance/archive?id=${id}`,
  CARRCHANGES: (id) => `/performance/archive?id=${id}`,
  CARRREVIEW: (id) => `/performance/archive?id=${id}`,
  CARRWORKFLOWHISTORY: (id) => `/performance/archive?id=${id}`,
  CHECKOUTREMINDER: () => '/dashboard',
  REGULARISATIONREQUEST: () => '/attendance/regularisation',
  ATTENDANCEREGULARISATION: () => '/attendance/regularisation',
  ATTENDANCEREGULARISATIONREQUEST: () => '/attendance/regularisation',
  LEAVEREQUEST: () => '/leave',
  LEAVE: () => '/leave',
  DOCUMENTREQUEST: () => '/documents/requests',
  DOCUMENT: () => '/documents/my',
  DISCIPLINARYACTION: () => '/disciplinary-actions',
  HRPOLICY: () => '/policies',
  POLICY: () => '/policies',
  PAYSLIP: () => '/payroll/payslips',
  PAYROLL: () => '/payroll/payslips',
  ASSETREQUEST: () => '/assets/requests',
  ASSET: (id) => id ? `/assets/${id}` : '/assets',
  PROJECT: (id) => id ? `/projects/${id}` : '/projects',
  TICKET: (id) => id ? `/helpdesk/${id}` : '/helpdesk',
  HELPDESKTICKET: (id) => id ? `/helpdesk/${id}` : '/helpdesk',
  EMPLOYEE: (id, notification) => {
    const companyId = notification.companyId || notification.relatedCompanyId || notification.targetCompanyId
    const query = companyId ? `?companyId=${encodeURIComponent(companyId)}` : ''
    return id ? `/employees/${id}${query}` : '/employees'
  },
  CANDIDATE: () => '/recruitment/applicants',
  APPLICANT: () => '/recruitment/applicants',
  ONBOARDING: () => '/onboarding',
  OFFBOARDING: () => '/offboarding',
  RESIGNATION: () => '/offboarding/resignations',
  OBJECTIVE: () => '/performance/objectives',
  PERFORMANCEOBJECTIVE: () => '/performance/objectives',
  MEETING: () => '/performance/meetings',
}

const resolveNotificationRoute = (notification) => {
  const performance = performanceNotificationTarget(notification)
  if (performance) return performance.path
  for (const field of ROUTE_FIELDS) {
    const route = asLocalRoute(notification[field])
    if (route) return route
  }

  const relatedId = getRelatedId(notification)
  const resolveRoute = RELATED_ENTITY_ROUTES[entityKey(notification.relatedEntity || notification.type || notification.category)]
  return resolveRoute ? resolveRoute(relatedId, notification) : null
}

export default function NotificationsPage() {
  const dispatch = useDispatch()
  const navigate = useNavigate()
  const openPerformanceNotification = usePerformanceNotification()
  const notifications = useSelector(selectAll)
  const loading = useSelector(selectLoading)
  const [filter, setFilter] = useState('all')
  const [confirmModal, setConfirmModal] = useState({ open: false })
  const [editModal, setEditModal] = useState(false)
  const [editTarget, setEditTarget] = useState(null)
  const [editForm, setEditForm] = useState({ title: '', body: '' })
  const [savingEdit, setSavingEdit] = useState(false)
  const [probationReview, setProbationReview] = useState(null)
  const [confirmingProbation, setConfirmingProbation] = useState(false)

  useEffect(() => {
    dispatch(fetchAll({ page: 0, size: 50 }))
  }, [dispatch])

  const unreadCount = useMemo(
    () => notifications.filter(n => !n.isRead).length,
    [notifications]
  )

  const visibleNotifications = useMemo(
    () => (filter === 'unread' ? notifications.filter(n => !n.isRead) : notifications),
    [filter, notifications]
  )

  const openEdit = useCallback((n) => {
    setEditTarget(n)
    setEditForm({ title: n.title || n.message || '', body: n.body || '' })
    setEditModal(true)
  }, [])

  const closeEdit = useCallback(() => {
    if (!savingEdit) {
      setEditModal(false)
      setEditTarget(null)
    }
  }, [savingEdit])

  const handleEditSave = useCallback(async () => {
    if (!editTarget || savingEdit) return
    setSavingEdit(true)
    try {
      await api.put(`/notifications/${editTarget.id}`, editForm)
      toast.success('Notification updated')
      setEditModal(false)
      setEditTarget(null)
      dispatch(fetchAll({ page: 0, size: 50 }))
    } catch {
      toast.error('Failed to update notification')
    } finally {
      setSavingEdit(false)
    }
  }, [dispatch, editForm, editTarget, savingEdit])

  const handleMarkRead = useCallback(async (id) => {
    try { await dispatch(markRead(id)).unwrap() } catch { toast.error('Failed') }
  }, [dispatch])

  const handleMarkAll = useCallback(async () => {
    try { await dispatch(markAllRead()).unwrap(); toast.success('All marked as read') } catch { toast.error('Failed') }
  }, [dispatch])

  const handleDelete = useCallback((id) => {
    dispatch(deleteNotification(id))
  }, [dispatch])

  const handleDeleteAll = useCallback(() => setConfirmModal({ open: true }), [])

  const onConfirmDeleteAll = useCallback(async () => {
    try { await dispatch(deleteAllNotifications()).unwrap(); toast.success('All notifications cleared') } catch { toast.error('Failed') }
    finally { setConfirmModal({ open: false }) }
  }, [dispatch])

  const handleOpen = useCallback((n) => {
    if (performanceNotificationTarget(n)) {
      openPerformanceNotification(n, async () => { if (!n.isRead) await handleMarkRead(n.id) })
      return
    }
    if (!n.isRead) handleMarkRead(n.id)
    const route = resolveNotificationRoute(n)
    if (route) navigate(route)
  }, [handleMarkRead, navigate, openPerformanceNotification])

  const confirmProbation = useCallback(async () => {
    if (!probationReview || confirmingProbation) return
    const { companyId, employeeId } = probationReview
    setConfirmingProbation(true)
    try {
      const { data } = await api.post(
        `/onboarding/probation/${companyId}/employees/${employeeId}/confirm`,
        null,
        { headers: { 'X-Company-Id': companyId } },
      )
      toast.success(data.confirmed ? 'Employee confirmed' : 'Employee is already confirmed')
      setProbationReview(null)
      dispatch(fetchAll({ page: 0, size: 50 }))
    } catch (err) {
      toast.error(err.response?.data?.message || 'Unable to confirm probation')
    } finally {
      setConfirmingProbation(false)
    }
  }, [confirmingProbation, dispatch, probationReview])

  if (loading) return <Spinner className="py-16" />

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader
        icon={Bell}
        title="Notifications"
        subtitle="Stay updated on approvals, reminders, and announcements"
        actions={
          <div className="flex items-center gap-2">
            {unreadCount > 0 && (
              <Button variant="secondary" size="sm" onClick={handleMarkAll}>
                <CheckCheck className="h-4 w-4" strokeWidth={1.85} />
                <span>Mark All Read</span>
              </Button>
            )}
            {notifications.length > 0 && (
              <Button variant="danger" size="sm" onClick={handleDeleteAll}>
                <Trash2 className="h-4 w-4" strokeWidth={1.85} />
                <span>Clear All</span>
              </Button>
            )}
          </div>
        }
      />

      {notifications.length > 0 && (
        <div className="mb-4 flex items-center gap-1.5">
          {[
            { id: 'all', label: `All (${notifications.length})` },
            { id: 'unread', label: `Unread (${unreadCount})` },
          ].map(tab => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors duration-150 ${
                filter === tab.id
                  ? 'bg-[#2563EB] text-white shadow-2xs'
                  : 'border border-[#E2E8F0] bg-white text-[#475569] hover:border-[#CBD5E1] hover:text-[#0F172A]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      )}

      {visibleNotifications.length === 0 ? (
        <div className="rounded-xl border border-[#E2E8F0] bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
          <EmptyState
            icon={Bell}
            title={filter === 'unread' ? 'No unread notifications' : 'No notifications'}
            description={filter === 'unread' ? "You've read everything." : "You're all caught up!"}
          />
        </div>
      ) : (
        <div className="divide-y divide-[#F1F5F9] overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
          {visibleNotifications.map(n => {
            const targetRoute = resolveNotificationRoute(n)
            const clickable = !!targetRoute
            const probationEmployeeId = n.relatedEntity === 'PROBATION_REVIEW' && getRelatedId(n)
            const unread = !n.isRead
            return (
              <div
                key={n.id}
                onClick={clickable ? () => handleOpen(n) : undefined}
                className={`group flex items-start justify-between gap-4 px-5 py-4 transition-colors duration-150 ${
                  unread ? 'bg-[#EFF6FF]/35' : 'bg-white'
                } ${clickable ? 'cursor-pointer hover:bg-[#F8FAFC]' : ''}`}
              >
                <div className="flex min-w-0 items-start gap-3.5">
                  <div
                    className={`mt-0.5 flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-xl ring-1 ${
                      unread
                        ? 'bg-[#EFF6FF] text-[#2563EB] ring-[#DBEAFE]'
                        : 'bg-[#F8FAFC] text-[#94A3B8] ring-[#E2E8F0]'
                    }`}
                  >
                    <Bell className="h-4 w-4" strokeWidth={1.8} />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      {unread && (
                        <span className="h-2 w-2 flex-shrink-0 rounded-full bg-[#2563EB]" aria-label="Unread" />
                      )}
                      <p className={`text-[13.5px] leading-snug ${unread ? 'font-semibold text-[#0F172A]' : 'font-medium text-[#334155]'}`}>
                        {n.title}
                      </p>
                    </div>
                    {n.message && (
                      <p className="mt-1 text-[13px] leading-relaxed text-[#64748B]">{n.message}</p>
                    )}
                    <p className="mt-1.5 text-[11.5px] text-[#94A3B8]">{formatDateTime(n.createdAt)}</p>
                    {probationEmployeeId && n.companyId && (
                      <div className="mt-3" onClick={e => e.stopPropagation()}>
                        <Button
                          size="sm"
                          onClick={() => setProbationReview({ companyId: n.companyId, employeeId: probationEmployeeId, message: n.message })}
                        >
                          Confirm employee
                        </Button>
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex flex-shrink-0 items-center gap-1" onClick={e => e.stopPropagation()}>
                  {unread && (
                    <button
                      type="button"
                      onClick={() => handleMarkRead(n.id)}
                      title="Mark as read"
                      className="inline-flex h-8 items-center gap-1 rounded-lg px-2.5 text-xs font-medium text-[#2563EB] transition-colors hover:bg-[#EFF6FF]"
                    >
                      <Check className="h-3.5 w-3.5" strokeWidth={2} />
                      <span className="hidden sm:inline">Mark read</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => openEdit(n)}
                    className="grid size-8 place-items-center rounded-full text-[#64748B] transition-colors hover:bg-[#EFF6FF] hover:text-[#2563EB]"
                    title="Edit notification"
                    aria-label="Edit notification"
                  >
                    <Pencil className="h-3.5 w-3.5" strokeWidth={1.85} />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(n.id)}
                    className="grid size-8 place-items-center rounded-full text-[#64748B] transition-colors hover:bg-[#FEF2F2] hover:text-[#DC2626]"
                    title="Delete notification"
                    aria-label="Delete notification"
                  >
                    <X className="h-4 w-4" strokeWidth={1.85} />
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      )}

      <Modal
        open={editModal}
        onClose={closeEdit}
        title="Edit Notification"
        loading={savingEdit}
        footer={
          <div className="flex justify-end gap-2.5">
            <Button type="button" variant="secondary" disabled={savingEdit} onClick={closeEdit}>Cancel</Button>
            <Button type="button" loading={savingEdit} onClick={handleEditSave}>Save Changes</Button>
          </div>
        }
      >
        <div className="space-y-4">
          <Input
            label="Title"
            value={editForm.title}
            onChange={e => setEditForm(f => ({ ...f, title: e.target.value }))}
          />
          <div>
            <label className="mb-1.5 block text-[12.5px] font-medium text-[#334155]">Body</label>
            <textarea
              rows={3}
              value={editForm.body}
              onChange={e => setEditForm(f => ({ ...f, body: e.target.value }))}
              className="block w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-[13.5px] text-[#0F172A] transition-all duration-150 hover:border-[#94A3B8] focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/15"
            />
          </div>
        </div>
      </Modal>

      <ConfirmModal
        open={!!probationReview}
        onClose={() => { if (!confirmingProbation) setProbationReview(null) }}
        onConfirm={confirmProbation}
        title="Confirm employee after probation"
        message={`${probationReview?.message || ''} Confirmation ends probation and starts the applicable leave entitlement.`}
        confirmLabel="Confirm employee"
        loading={confirmingProbation}
      />
      <ConfirmModal
        open={confirmModal.open}
        onClose={() => setConfirmModal({ open: false })}
        onConfirm={onConfirmDeleteAll}
        title="Clear All Notifications"
        message="Are you sure you want to delete all notifications? This action cannot be undone."
        confirmLabel="Clear All"
        loading={loading}
      />
    </div>
  )
}
