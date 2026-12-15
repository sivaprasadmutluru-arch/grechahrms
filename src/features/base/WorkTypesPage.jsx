import { useEffect, useMemo, useState } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { useForm } from 'react-hook-form'
import toast from 'react-hot-toast'
import { Briefcase, Users, CheckCircle2, Search, Sparkles, Pencil, Trash2 } from 'lucide-react'
import { fetchWorkTypes, createWorkType, updateWorkType, deleteWorkType, selectWorkTypes } from './baseExtrasSlice'
import api from '../../services/api'
import PageHeader from '../../components/common/PageHeader'
import Button from '../../components/common/Button'
import DataTable from '../../components/common/DataTable'
import Badge from '../../components/common/Badge'
import Modal from '../../components/common/Modal'
import Input from '../../components/common/Input'
import ConfirmModal from '../../components/common/ConfirmModal'
import useAuth from '../../hooks/useAuth'
import { formatDate } from '../../utils/formatters'

const STANDARD_PRESETS = [
  'On-Site',
  'Hybrid',
  'Work From Home',
  'Full Time',
  'Part Time',
  'Contract',
  'Field Work',
]

const canonicalKey = (name) =>
  String(name || '').trim().toLowerCase().replace(/[\s\-_]+/g, '')

export default function WorkTypesPage() {
  const dispatch = useDispatch()
  const { user, effectiveCompanyId } = useAuth()
  const workTypes = useSelector(selectWorkTypes)
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState(null)
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [search, setSearch] = useState('')
  const [seeding, setSeeding] = useState(false)
  const [saving, setSaving] = useState(false)
  const { register, handleSubmit, reset, setValue, watch, formState: { errors } } = useForm()
  const typedName = watch('name', '')

  useEffect(() => { dispatch(fetchWorkTypes()) }, [dispatch, effectiveCompanyId])

  const existingKeys = useMemo(
    () => new Set((workTypes || []).map(w => canonicalKey(w.name))),
    [workTypes],
  )

  const missingCoreCount = useMemo(
    () => ['On-Site', 'Hybrid', 'Work From Home', 'Full Time', 'Part Time', 'Contract']
      .filter(p => !existingKeys.has(canonicalKey(p))).length,
    [existingKeys],
  )

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return workTypes || []
    return (workTypes || []).filter(w => (w.name || '').toLowerCase().includes(q))
  }, [workTypes, search])

  const totalAssigned = useMemo(
    () => (workTypes || []).reduce((sum, w) => sum + (Number(w.employeeCount) || 0), 0),
    [workTypes],
  )
  const activeInUseCount = useMemo(
    () => (workTypes || []).filter(w => (Number(w.employeeCount) || 0) > 0).length,
    [workTypes],
  )

  const openCreate = () => { setEditing(null); setModalOpen(true) }
  const openEdit = (row) => { setEditing(row); setModalOpen(true) }

  useEffect(() => {
    if (!modalOpen) return
    reset(editing ? { name: editing.name } : { name: '' })
  }, [modalOpen, editing, reset])

  const handleSeedDefaults = async () => {
    setSeeding(true)
    try {
      const { data } = await api.post('/work-types/seed-defaults')
      const added = data?.addedCount ?? 0
      if (added > 0) {
        toast.success(`Added ${added} standard work type${added === 1 ? '' : 's'}`)
        dispatch(fetchWorkTypes())
      } else {
        toast('All standard work types are already configured')
      }
    } catch (e) {
      toast.error(e?.response?.data?.message || 'Could not add standard work types')
    } finally {
      setSeeding(false)
    }
  }

  const onSubmit = async (data) => {
    const clean = (data.name || '').trim().replace(/\s+/g, ' ')
    const key = canonicalKey(clean)
    const duplicate = (workTypes || []).find(
      w => canonicalKey(w.name) === key && (!editing || w.id !== editing.id),
    )
    if (duplicate) {
      toast.error(`Work type "${duplicate.name}" already exists`)
      return
    }
    const payload = {
      name: clean,
      company: (effectiveCompanyId || user?.companyId) ? { id: effectiveCompanyId || user?.companyId } : undefined,
    }
    setSaving(true)
    try {
      if (editing) {
        await dispatch(updateWorkType({ id: editing.id, data: payload })).unwrap()
        toast.success('Work type updated')
      } else {
        await dispatch(createWorkType(payload)).unwrap()
        toast.success('Work type created')
      }
      setModalOpen(false)
      dispatch(fetchWorkTypes())
    } catch (e) {
      toast.error(typeof e === 'string' ? e : (e?.message || 'Error'))
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async () => {
    try {
      await dispatch(deleteWorkType(deleteTarget.id)).unwrap()
      toast.success('Work type deleted')
      setDeleteTarget(null)
    } catch (e) {
      toast.error(typeof e === 'string' ? e : (e?.message || 'Cannot delete work type'))
      setDeleteTarget(null)
    }
  }

  const columns = [
    {
      accessorKey: 'name',
      header: 'Work Type',
      cell: ({ getValue }) => (
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#EFF6FF] text-[#2563EB]">
            <Briefcase className="h-4 w-4" />
          </span>
          <span className="font-semibold text-[#0F172A]">{getValue() || '—'}</span>
        </div>
      ),
    },
    {
      accessorKey: 'employeeCount',
      header: 'Assigned Employees',
      cell: ({ getValue }) => {
        const count = Number(getValue()) || 0
        return (
          <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold tabular-nums ${
            count > 0 ? 'bg-[#EFF6FF] text-[#1D4ED8]' : 'bg-[#F1F5F9] text-[#64748B]'
          }`}>
            <Users className="h-3 w-3" />
            {count} {count === 1 ? 'employee' : 'employees'}
          </span>
        )
      },
    },
    {
      accessorKey: 'createdAt',
      header: 'Created',
      cell: ({ getValue }) => (
        <span className="text-xs text-[#64748B] tabular-nums">{formatDate(getValue())}</span>
      ),
    },
    {
      id: 'status',
      header: 'Status',
      cell: ({ row }) => (
        <Badge
          label={row.original.isActive === false ? 'Inactive' : 'Active'}
          variant={row.original.isActive === false ? 'danger' : 'success'}
        />
      ),
    },
    {
      id: 'actions',
      header: 'Actions',
      cell: ({ row }) => {
        const assigned = Number(row.original.employeeCount) || 0
        return (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => openEdit(row.original)}
              className="inline-flex items-center gap-1 rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1 text-xs font-medium text-[#334155] transition-colors hover:border-[#93C5FD] hover:bg-[#EFF6FF] hover:text-[#1D4ED8]"
            >
              <Pencil className="h-3.5 w-3.5" />
              Edit
            </button>
            <button
              type="button"
              disabled={assigned > 0}
              title={assigned > 0 ? `Assigned to ${assigned} employee(s) — reassign before deleting` : 'Delete work type'}
              onClick={() => setDeleteTarget(row.original)}
              className="inline-flex items-center gap-1 rounded-lg border border-[#FECACA] bg-white px-2.5 py-1 text-xs font-medium text-[#DC2626] transition-colors hover:bg-[#FEF2F2] disabled:cursor-not-allowed disabled:border-[#E2E8F0] disabled:text-[#94A3B8] disabled:hover:bg-white"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Delete
            </button>
          </div>
        )
      },
    },
  ]

  return (
    <div className="space-y-5">
      <PageHeader
        title="Work Types"
        subtitle="Standardized work arrangements (On-Site, Hybrid, Work From Home, Full Time, Contract) with duplicate protection"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {missingCoreCount > 0 && (
              <Button variant="secondary" loading={seeding} onClick={handleSeedDefaults}>
                <Sparkles className="mr-1.5 h-4 w-4 text-[#2563EB]" />
                Add Standard Presets ({missingCoreCount})
              </Button>
            )}
            <Button onClick={openCreate}>+ New Work Type</Button>
          </div>
        }
      />

      {/* Executive KPI Strip */}
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
        <div className="flex items-center justify-between rounded-xl border border-[#E2E8F0] bg-white/90 px-4 py-3.5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] backdrop-blur-sm">
          <div>
            <p className="text-xs font-medium text-[#64748B]">Configured Work Types</p>
            <p className="mt-1 text-2xl font-bold text-[#0F172A] tabular-nums">{(workTypes || []).length}</p>
          </div>
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#EFF6FF] text-[#2563EB]">
            <Briefcase className="h-5 w-5" />
          </span>
        </div>
        <div className="flex items-center justify-between rounded-xl border border-[#E2E8F0] bg-white/90 px-4 py-3.5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] backdrop-blur-sm">
          <div>
            <p className="text-xs font-medium text-[#64748B]">Assigned Employees</p>
            <p className="mt-1 text-2xl font-bold text-[#0F172A] tabular-nums">{totalAssigned}</p>
          </div>
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#ECFDF5] text-[#059669]">
            <Users className="h-5 w-5" />
          </span>
        </div>
        <div className="flex items-center justify-between rounded-xl border border-[#E2E8F0] bg-white/90 px-4 py-3.5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] backdrop-blur-sm">
          <div>
            <p className="text-xs font-medium text-[#64748B]">In Active Use</p>
            <p className="mt-1 text-2xl font-bold text-[#0F172A] tabular-nums">{activeInUseCount}</p>
          </div>
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#F5F3FF] text-[#7C3AED]">
            <CheckCircle2 className="h-5 w-5" />
          </span>
        </div>
      </div>

      {/* Search Bar */}
      <div className="relative max-w-sm">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#94A3B8]" />
        <input
          value={search}
          onChange={e => setSearch(e.target.value)}
          placeholder="Search work types…"
          className="w-full rounded-xl border border-[#CBD5E1] bg-white py-2 pl-9 pr-3 text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/15"
        />
      </div>

      <DataTable columns={columns} data={filtered} />

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Work Type' : 'New Work Type'}
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button loading={saving} onClick={handleSubmit(onSubmit)}>{editing ? 'Update' : 'Create'}</Button>
          </div>
        }
      >
        <div className="space-y-4">
          <Input
            label="Work Type Name"
            placeholder="e.g. On-Site, Hybrid, Work From Home"
            error={errors.name?.message}
            {...register('name', { required: 'Work type name is required' })}
          />
          {!editing && (
            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-[#64748B]">
                Standard Presets
              </p>
              <div className="flex flex-wrap gap-1.5">
                {STANDARD_PRESETS.map(preset => {
                  const alreadyAdded = existingKeys.has(canonicalKey(preset))
                  const isSelected = canonicalKey(typedName) === canonicalKey(preset)
                  return (
                    <button
                      key={preset}
                      type="button"
                      disabled={alreadyAdded}
                      onClick={() => setValue('name', preset, { shouldValidate: true })}
                      className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                        alreadyAdded
                          ? 'cursor-not-allowed bg-[#F1F5F9] text-[#94A3B8]'
                          : isSelected
                            ? 'bg-[#2563EB] text-white'
                            : 'border border-[#CBD5E1] bg-white text-[#334155] hover:border-[#2563EB] hover:bg-[#EFF6FF] hover:text-[#1D4ED8]'
                      }`}
                    >
                      {preset}
                      {alreadyAdded && <span className="text-[10px]">✓</span>}
                    </button>
                  )
                })}
              </div>
            </div>
          )}
        </div>
      </Modal>

      <ConfirmModal
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        title="Delete Work Type"
        message={`Delete "${deleteTarget?.name}"? This action cannot be undone.`}
        confirmLabel="Delete"
      />
    </div>
  )
}
