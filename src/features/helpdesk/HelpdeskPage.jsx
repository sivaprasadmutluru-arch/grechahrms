import { useCallback, useEffect, useMemo, useState } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { useNavigate } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import toast from 'react-hot-toast'
import { Eye, Plus, Ticket } from 'lucide-react'
import { fetchAll, create, selectAll, selectLoading, selectPagination } from './helpdeskSlice'
import PageHeader from '../../components/common/PageHeader'
import Button from '../../components/common/Button'
import DataTable from '../../components/common/DataTable'
import Badge from '../../components/common/Badge'
import Modal from '../../components/common/Modal'
import Input from '../../components/common/Input'
import Select from '../../components/common/Select'
import Pagination from '../../components/common/Pagination'
import SearchInput from '../../components/common/SearchInput'
import { formatDate } from '../../utils/formatters'
import { STATUS_COLORS } from '../../config/constants'
import useAuth from '../../hooks/useAuth'
import Avatar from '../../components/common/Avatar'

const TICKET_PRIORITIES = [
  { value: 'LOW', label: 'Low' },
  { value: 'MEDIUM', label: 'Medium' },
  { value: 'HIGH', label: 'High' },
  { value: 'CRITICAL', label: 'Critical' },
]

export default function HelpdeskPage() {
  const dispatch = useDispatch()
  const navigate = useNavigate()
  const { effectiveCompanyId } = useAuth()
  const data = useSelector(selectAll)
  const loading = useSelector(selectLoading)
  const pagination = useSelector(selectPagination)
  const [modalOpen, setModalOpen] = useState(false)
  const [search, setSearch] = useState('')
  const [saving, setSaving] = useState(false)
  const { register, handleSubmit, reset, formState: { errors } } = useForm()

  useEffect(() => {
    dispatch(fetchAll({ page: 0, size: 20 }))
  }, [dispatch, effectiveCompanyId])

  const openModal = useCallback(() => {
    reset({ priority: 'MEDIUM', subject: '', description: '' })
    setModalOpen(true)
  }, [reset])

  const closeModal = useCallback(() => {
    if (!saving) setModalOpen(false)
  }, [saving])

  const onSubmit = useCallback(async (formData) => {
    if (saving) return
    setSaving(true)
    try {
      await dispatch(create(formData)).unwrap()
      toast.success('Ticket created')
      setModalOpen(false)
      dispatch(fetchAll({ page: 0, size: 20 }))
    } catch (e) {
      toast.error(e || 'Error')
    } finally {
      setSaving(false)
    }
  }, [dispatch, saving])

  const handlePageChange = useCallback((p) => {
    dispatch(fetchAll({ page: p, size: 20 }))
  }, [dispatch])

  const filteredData = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return data
    return data.filter(ticket =>
      `${ticket.id} ${ticket.title || ticket.subject || ''} ${ticket.requesterName || ''} ${ticket.raisedBy?.firstName || ''} ${ticket.raisedBy?.lastName || ''}`
        .toLowerCase()
        .includes(q)
    )
  }, [data, search])

  const columns = useMemo(() => [
    {
      accessorKey: 'id',
      header: '#',
      cell: ({ getValue }) => <span className="font-mono text-xs font-medium text-[#64748B]">#{getValue()}</span>,
    },
    {
      accessorKey: 'title',
      header: 'Subject',
      cell: ({ row }) => (
        <button
          type="button"
          className="text-left font-semibold text-[#1D4ED8] transition-colors hover:text-[#2563EB] hover:underline"
          onClick={() => navigate(`/helpdesk/${row.original.id}`)}
        >
          {row.original.title || row.original.subject || 'Untitled ticket'}
        </button>
      ),
    },
    {
      accessorKey: 'requesterName',
      header: 'Created by',
      cell: ({ row }) => {
        const name = row.original.requesterName || row.original.raisedBy?.fullName
          || [row.original.raisedBy?.firstName, row.original.raisedBy?.lastName].filter(Boolean).join(' ')
          || 'Requester unavailable'
        return (
          <div className="flex items-center gap-2.5">
            <Avatar name={name} size="sm" />
            <div>
              <p className="font-medium text-[#0F172A]">{name}</p>
              <p className="text-xs text-[#64748B]">{row.original.company?.name}</p>
            </div>
          </div>
        )
      },
    },
    {
      accessorKey: 'priority',
      header: 'Priority',
      cell: ({ getValue }) => (
        <Badge
          label={getValue() || 'MEDIUM'}
          variant={getValue() === 'HIGH' || getValue() === 'CRITICAL' ? 'danger' : getValue() === 'LOW' ? 'default' : 'warning'}
        />
      ),
    },
    {
      accessorKey: 'status',
      header: 'Status',
      cell: ({ getValue }) => (
        <Badge label={getValue() || 'Open'} variant={STATUS_COLORS[getValue()?.toLowerCase()] || 'warning'} />
      ),
    },
    {
      accessorKey: 'createdAt',
      header: 'Created',
      cell: ({ getValue }) => <span className="text-[#475569]">{formatDate(getValue())}</span>,
    },
    {
      id: 'actions',
      header: '',
      cell: ({ row }) => (
        <button
          type="button"
          onClick={() => navigate(`/helpdesk/${row.original.id}`)}
          title="View ticket"
          className="inline-flex h-8 w-8 items-center justify-center rounded-full text-[#475569] transition-colors hover:bg-[#EFF6FF] hover:text-[#2563EB]"
        >
          <Eye className="h-4 w-4" strokeWidth={1.75} />
        </button>
      ),
    },
  ], [navigate])

  return (
    <div>
      <PageHeader
        icon={Ticket}
        title="Organisation Helpdesk"
        subtitle="Send internal requests to your company's support team"
        actions={
          <>
            <SearchInput className="w-64" placeholder="Search subject or requester..." onSearch={setSearch} />
            <Button onClick={openModal}>
              <Plus className="h-4 w-4" strokeWidth={2} />
              <span>New Ticket</span>
            </Button>
          </>
        }
      />
      <DataTable columns={columns} data={filteredData} loading={loading} />
      <Pagination
        page={pagination.page}
        totalPages={Math.ceil(pagination.total / pagination.size)}
        onPageChange={handlePageChange}
      />
      <Modal
        open={modalOpen}
        onClose={closeModal}
        title="New Support Ticket"
        subtitle="Your company's support team will be notified immediately."
        size="lg"
        loading={saving}
        footer={
          <div className="flex justify-end gap-2.5">
            <Button type="button" variant="secondary" onClick={closeModal} disabled={saving}>Cancel</Button>
            <Button type="submit" form="helpdesk-ticket-form" loading={saving}>Submit Ticket</Button>
          </div>
        }
      >
        <form id="helpdesk-ticket-form" onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <Input
            label="Subject"
            required
            maxLength={255}
            error={errors.subject?.message}
            {...register('subject', { required: 'Subject is required' })}
          />
          <Select label="Priority" options={TICKET_PRIORITIES} {...register('priority')} />
          <div>
            <label className="mb-1.5 block text-[12.5px] font-medium text-[#334155]">Description</label>
            <textarea
              className="block w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-[13.5px] text-[#0F172A] placeholder:text-[#94A3B8] transition-all duration-150 hover:border-[#94A3B8] focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/15"
              placeholder="Describe what happened. Include the screen, date and error message, but not passwords."
              rows={4}
              maxLength={10000}
              {...register('description')}
            />
          </div>
        </form>
      </Modal>
    </div>
  )
}
