import { useEffect, useState } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { useForm } from 'react-hook-form'
import toast from 'react-hot-toast'
import {
  fetchDocumentRequests, createDocumentRequest, deleteDocumentRequest,
  fetchSubmissionStatus, fetchMyDocuments, approveDocument, rejectDocument,
  selectDocumentRequests, selectDocuments, selectDocumentsLoading,
  selectSubmissionStatus, selectSubmissionLoading,
} from './documentsSlice'
import { fetchAll as fetchEmployees, selectAll as selectEmployees } from '../employees/employeesSlice'
import api from '../../services/api'
import PageHeader from '../../components/common/PageHeader'
import Button from '../../components/common/Button'
import Badge from '../../components/common/Badge'
import DataTable from '../../components/common/DataTable'
import Modal from '../../components/common/Modal'
import Input from '../../components/common/Input'
import Select from '../../components/common/Select'
import ConfirmModal from '../../components/common/ConfirmModal'
import ProtectedFileActions from '../../components/common/ProtectedFileActions'
import useAuth from '../../hooks/useAuth'
import { formatDate } from '../../utils/formatters'
import { UAE_DOCUMENT_TYPES, documentTypeLabel, inferDocumentType } from './documentTypes'

const DOC_STATUS_VARIANT = { APPROVED: 'success', REJECTED: 'danger', SUBMITTED: 'info', REQUESTED: 'warning' }

const FORMAT_OPTIONS = [
  { value: 'ANY', label: 'Any' },
  { value: 'PDF', label: 'PDF' },
  { value: 'DOCX', label: 'DOCX' },
  { value: 'XLSX', label: 'XLSX' },
  { value: 'JPG', label: 'JPG' },
  { value: 'PNG', label: 'PNG' },
]

export default function DocumentRequestsPage() {
  const dispatch = useDispatch()
  const { user } = useAuth()
  const requests = useSelector(selectDocumentRequests)
  const uploadedDocs = useSelector(selectDocuments)
  const loading = useSelector(selectDocumentsLoading)
  const employees = useSelector(selectEmployees)
  const submissionStatus = useSelector(selectSubmissionStatus)
  const submissionLoading = useSelector(selectSubmissionLoading)
  const [activeTab, setActiveTab] = useState('uploads')
  const [docStatusFilter, setDocStatusFilter] = useState('ALL')
  const [docTypeFilter, setDocTypeFilter] = useState('ALL')
  const [modalOpen, setModalOpen] = useState(false)
  const [editTarget, setEditTarget] = useState(null)
  const [confirmModal, setConfirmModal] = useState({ open: false, id: null })
  const [selectedEmployeeIds, setSelectedEmployeeIds] = useState([])
  const [statusModal, setStatusModal] = useState({ open: false, requestTitle: '' })
  const { register, handleSubmit, reset, formState: { errors } } = useForm()

  useEffect(() => {
    dispatch(fetchDocumentRequests())
    dispatch(fetchMyDocuments())
    dispatch(fetchEmployees({ page: 0, size: 200 }))
  }, [dispatch])

  const handleApproveDoc = async (id) => {
    try { await dispatch(approveDocument(id)).unwrap(); toast.success('Document approved') }
    catch (e) { toast.error(e || 'Failed to approve document') }
  }

  const handleRejectDoc = async (id) => {
    const reason = window.prompt('Reject reason (optional):')
    if (reason === null) return
    try { await dispatch(rejectDocument({ id, rejectReason: reason })).unwrap(); toast.success('Document rejected') }
    catch (e) { toast.error(e || 'Failed to reject document') }
  }

  const openEdit = (row) => {
    setEditTarget(row)
    reset({
      title: row.title,
      documentFormat: row.documentFormat || 'ANY',
      maxSizeMb: row.maxSizeMb || '',
      description: row.description || '',
    })
    setSelectedEmployeeIds([])
    setModalOpen(true)
  }

  const handleViewSubmissions = (row) => {
    dispatch(fetchSubmissionStatus(row.id))
    setStatusModal({ open: true, requestTitle: row.title })
  }

  const handleDelete = (id) => setConfirmModal({ open: true, id })
  const onConfirmDelete = async () => {
    try { await dispatch(deleteDocumentRequest(confirmModal.id)).unwrap(); toast.success('Deleted') }
    catch (e) { toast.error(e || 'Failed') }
    finally { setConfirmModal({ open: false, id: null }) }
  }

  const toggleEmployee = (id) => {
    setSelectedEmployeeIds(prev =>
      prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
    )
  }

  const onSubmit = async (data) => {
    try {
      if (editTarget) {
        await api.put(`/documents/requests/${editTarget.id}`, {
          ...data,
          company: { id: user?.companyId },
        })
        toast.success('Document request updated')
        setEditTarget(null)
        dispatch(fetchDocumentRequests())
      } else {
        const employees_payload = selectedEmployeeIds.map(id => ({ id }))
        await dispatch(createDocumentRequest({
          ...data,
          company: { id: user?.companyId },
          employees: employees_payload,
        })).unwrap()
        toast.success(`Document request created${employees_payload.length > 0 ? ` — ${employees_payload.length} employee(s) notified` : ''}`)
      }
      setModalOpen(false)
      reset()
      setSelectedEmployeeIds([])
    } catch (e) { toast.error(e || 'Error') }
  }

  const columns = [
    { accessorKey: 'title', header: 'Title' },
    { accessorKey: 'documentFormat', header: 'Format', cell: ({ getValue }) => getValue() || 'ANY' },
    { accessorKey: 'maxSizeMb', header: 'Max Size (MB)', cell: ({ getValue }) => getValue() ? `${getValue()} MB` : '—' },
    { accessorKey: 'description', header: 'Description', cell: ({ getValue }) => (
      <span className="max-w-xs truncate block">{getValue() || '—'}</span>
    )},
    { accessorKey: 'createdAt', header: 'Created Date', cell: ({ getValue }) => (
      <span className="text-xs text-[#64748B] tabular-nums">{formatDate(getValue())}</span>
    )},
    { id: 'actions', header: '', cell: ({ row }) => (
      <div className="flex gap-2">
        <Button size="sm" variant="secondary" onClick={() => handleViewSubmissions(row.original)}>Submissions</Button>
        <Button size="sm" variant="secondary" onClick={() => openEdit(row.original)}>Edit</Button>
        <Button size="sm" variant="danger" onClick={() => handleDelete(row.original.id)}>Delete</Button>
      </div>
    )},
  ]

  const actualUploadedDocs = uploadedDocs.filter(d => Boolean(d.filePath))
  const pendingUploadCount = actualUploadedDocs.filter(d => d.status === 'SUBMITTED' || d.status === 'REQUESTED').length
  const filteredUploads = actualUploadedDocs
    .filter(d =>
      (docStatusFilter === 'ALL' || (d.status || 'SUBMITTED') === docStatusFilter)
      && (docTypeFilter === 'ALL' || inferDocumentType(d) === docTypeFilter)
    )
    .slice()
    .sort((a, b) => (b.id || 0) - (a.id || 0))

  const uploadColumns = [
    { id: 'employee', header: 'Employee', cell: ({ row }) => {
      const emp = row.original.employee
      return emp ? `${emp.firstName || ''} ${emp.lastName || ''}`.trim() || '—' : '—'
    }},
    { accessorKey: 'title', header: 'Document Title' },
    { id: 'documentType', header: 'Type', cell: ({ row }) => (
      <span className="rounded bg-indigo-50 px-2 py-0.5 text-[11px] font-medium text-indigo-700">
        {documentTypeLabel(row.original.documentType, row.original.title)}
      </span>
    )},
    { id: 'source', header: 'Source', cell: ({ row }) => (
      <span className="text-xs text-gray-600">
        {row.original.documentRequest?.title ? `Request: ${row.original.documentRequest.title}` : 'Direct Upload'}
      </span>
    )},
    { id: 'file', header: 'File', cell: ({ row }) => (
      <ProtectedFileActions filePath={row.original.filePath} companyId={row.original.company?.id} />
    )},
    { accessorKey: 'createdAt', header: 'Uploaded', cell: ({ getValue }) => (
      <span className="text-xs text-[#64748B] tabular-nums">{formatDate(getValue())}</span>
    )},
    { accessorKey: 'expiryDate', header: 'Expires', cell: ({ getValue }) => formatDate(getValue()) },
    { id: 'status', header: 'Status', cell: ({ row }) => (
      <Badge label={row.original.status || 'SUBMITTED'} variant={DOC_STATUS_VARIANT[row.original.status] || 'default'} />
    )},
    { id: 'actions', header: '', cell: ({ row }) => {
      const s = row.original.status
      if (s === 'APPROVED' || s === 'REJECTED') return null
      return (
        <div className="flex gap-2">
          <Button size="sm" variant="success" onClick={() => handleApproveDoc(row.original.id)}>Approve</Button>
          <Button size="sm" variant="danger" onClick={() => handleRejectDoc(row.original.id)}>Reject</Button>
        </div>
      )
    }},
  ]

  return (
    <div className="space-y-4">
      <PageHeader title="Document Requests & Approvals" subtitle="Review and approve all uploaded employee documents or manage requests"
        actions={<Button onClick={() => { setEditTarget(null); reset(); setModalOpen(true) }}>+ New Request</Button>} />

      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-200 pb-3">
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('uploads')}
            className={`px-3.5 py-1.5 rounded-lg text-sm font-medium transition ${activeTab === 'uploads' ? 'bg-indigo-600 text-white' : 'bg-white border border-gray-200 text-gray-700 hover:bg-gray-50'}`}
          >
            All Uploaded Documents ({actualUploadedDocs.length}){pendingUploadCount > 0 ? ` · ${pendingUploadCount} Pending` : ''}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('requests')}
            className={`px-3.5 py-1.5 rounded-lg text-sm font-medium transition ${activeTab === 'requests' ? 'bg-indigo-600 text-white' : 'bg-white border border-gray-200 text-gray-700 hover:bg-gray-50'}`}
          >
            Document Requests ({requests.length})
          </button>
        </div>

        {activeTab === 'uploads' && (
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter by document type"
              value={docTypeFilter}
              onChange={e => setDocTypeFilter(e.target.value)}
              className="rounded-lg border border-gray-200 bg-white px-2.5 py-1 text-xs font-medium text-gray-700 focus:border-indigo-500 focus:outline-none"
            >
              <option value="ALL">All Document Types</option>
              {UAE_DOCUMENT_TYPES.map(t => (
                <option key={t.value} value={t.value}>{t.label}</option>
              ))}
            </select>
            <div className="flex gap-1.5">
            {[
              { key: 'ALL', label: 'All' },
              { key: 'SUBMITTED', label: 'Pending Approval' },
              { key: 'APPROVED', label: 'Approved' },
              { key: 'REJECTED', label: 'Rejected' },
            ].map(f => (
              <button
                key={f.key}
                type="button"
                onClick={() => setDocStatusFilter(f.key)}
                className={`px-2.5 py-1 rounded-md text-xs font-medium ${docStatusFilter === f.key ? 'bg-indigo-100 text-indigo-700' : 'text-gray-600 hover:bg-gray-100'}`}
              >
                {f.label}
              </button>
            ))}
            </div>
          </div>
        )}
      </div>

      {activeTab === 'uploads' ? (
        <DataTable columns={uploadColumns} data={filteredUploads} loading={loading} />
      ) : (
        <DataTable columns={columns} data={requests} loading={loading} />
      )}
      <ConfirmModal
        open={confirmModal.open}
        onClose={() => setConfirmModal({ open: false, id: null })}
        onConfirm={onConfirmDelete}
        title="Delete Document Request"
        message="Are you sure you want to delete this document request? This action cannot be undone."
        confirmLabel="Delete"
        loading={loading}
      />
      <Modal
        open={statusModal.open}
        onClose={() => setStatusModal({ open: false, requestTitle: '' })}
        title={`Submissions — ${statusModal.requestTitle}`}
        size="lg"
        footer={
          <div className="flex justify-end">
            <Button variant="secondary" onClick={() => setStatusModal({ open: false, requestTitle: '' })}>Close</Button>
          </div>
        }
      >
        {submissionLoading ? (
          <div className="flex justify-center py-8">
            <svg className="animate-spin h-6 w-6 text-indigo-500" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z" />
            </svg>
          </div>
        ) : submissionStatus.length === 0 ? (
          <p className="text-sm text-gray-500 py-4 text-center">No employees tagged to this request.</p>
        ) : (
          <div className="divide-y divide-gray-100">
            {submissionStatus.map((item) => {
              const isPending = !item.status
              const statusConfig = {
                SUBMITTED: { label: 'Submitted', cls: 'bg-blue-100 text-blue-700' },
                APPROVED:  { label: 'Approved',  cls: 'bg-green-100 text-green-700' },
                REJECTED:  { label: 'Rejected',  cls: 'bg-red-100 text-red-700' },
              }
              const badge = isPending
                ? { label: 'Pending', cls: 'bg-yellow-100 text-yellow-700' }
                : (statusConfig[item.status] || { label: item.status, cls: 'bg-gray-100 text-gray-700' })

              return (
                <div key={item.employeeId} className="flex items-center justify-between py-3">
                  <div>
                    <p className="text-sm font-medium text-gray-900">{item.employeeName}</p>
                    <p className="text-xs text-gray-400">{item.badgeId} · {item.email}</p>
                    {item.rejectReason && (
                      <p className="text-xs text-red-500 mt-0.5">Reason: {item.rejectReason}</p>
                    )}
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${badge.cls}`}>
                      {badge.label}
                    </span>
                    {item.submittedAt && (
                      <span className="text-xs text-gray-400">
                        Uploaded {formatDate(item.submittedAt)}
                      </span>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </Modal>

      <Modal open={modalOpen} onClose={() => { setModalOpen(false); setEditTarget(null); setSelectedEmployeeIds([]) }} title={editTarget ? 'Edit Document Request' : 'Create Document Request'}
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => { setModalOpen(false); setEditTarget(null); setSelectedEmployeeIds([]) }}>Cancel</Button>
            <Button onClick={handleSubmit(onSubmit)}>{editTarget ? 'Update' : 'Create'}</Button>
          </div>
        }>
        <div className="space-y-4">
          <Input label="Title" error={errors.title?.message} {...register('title', { required: 'Required' })} />
          <Select label="Format" options={FORMAT_OPTIONS} {...register('documentFormat')} />
          <Input label="Max Size (MB)" type="number" {...register('maxSizeMb')} />
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Description</label>
            <textarea className="block w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              rows={3} {...register('description')} />
          </div>
          {!editTarget && <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Notify Employees <span className="text-gray-400 font-normal">(select to send notifications)</span>
            </label>
            <div className="border border-gray-200 rounded-lg max-h-40 overflow-y-auto">
              {employees.length === 0 ? (
                <p className="text-xs text-gray-400 p-3">No employees found</p>
              ) : (
                employees.map(emp => (
                  <label key={emp.id} className="flex items-center gap-2 px-3 py-2 hover:bg-gray-50 cursor-pointer">
                    <input
                      type="checkbox"
                      className="rounded border-gray-300 text-indigo-600 focus:ring-indigo-500"
                      checked={selectedEmployeeIds.includes(emp.id)}
                      onChange={() => toggleEmployee(emp.id)}
                    />
                    <span className="text-sm text-gray-700">{emp.fullName || emp.firstName}</span>
                    {emp.departmentName && <span className="text-xs text-gray-400 ml-auto">{emp.departmentName}</span>}
                  </label>
                ))
              )}
            </div>
            {selectedEmployeeIds.length > 0 && (
              <p className="text-xs text-indigo-600 mt-1">{selectedEmployeeIds.length} employee(s) selected</p>
            )}
          </div>}
        </div>
      </Modal>
    </div>
  )
}
