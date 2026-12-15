import { useEffect, useMemo, useRef, useState } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { useForm } from 'react-hook-form'
import { useNavigate } from 'react-router-dom'
import toast from 'react-hot-toast'
import {
  Building2,
  CheckCircle2,
  PauseCircle,
  Layers,
  Search,
  RefreshCw,
  Plus,
  Pencil,
  CreditCard,
  Sparkles,
  Trash2,
  Play,
  Pause,
  Mail,
  Phone,
  LayoutGrid,
  List as ListIcon,
  CalendarDays,
} from 'lucide-react'
import { BuildingOffice2Icon, CameraIcon } from '@heroicons/react/24/outline'
import { fetchAll, create, update, uploadLogo, remove, selectAll, selectLoading, selectPagination } from './organizationsSlice'
import { setSelectedCompany } from '../auth/authSlice'
import Button from '../../components/common/Button'
import Modal from '../../components/common/Modal'
import Input from '../../components/common/Input'
import Select from '../../components/common/Select'
import Pagination from '../../components/common/Pagination'
import ConfirmModal from '../../components/common/ConfirmModal'
import IndustryStarterModal from '../../components/common/IndustryStarterModal'
import Spinner from '../../components/common/Spinner'
import { API_BASE_URL } from '../../config/constants'
import api from '../../services/api'
import { beginMutation } from '../../services/mutationLoading'
import { formatDate } from '../../utils/formatters'

function getLogoUrl(logoPath) {
  if (!logoPath) return null
  if (logoPath.startsWith('http')) return logoPath
  return `${API_BASE_URL}/files/${logoPath}`
}

const OTHER_INDUSTRY_KEY = '__OTHER__'
const organizationFormId = 'organization-details-form'
const requiredText = (message) => ({ required: message, validate: value => !!String(value || '').trim() || message })
const emailFormat = { value: /^[^\s@]+@[^\s@]+\.[^\s@]+$/, message: 'Enter a valid email address' }

const panel = 'rounded-2xl border border-[#E2E8F0] bg-white/95 shadow-[0_1px_3px_rgba(15,23,42,0.04)]'

const PLAN_BADGES = {
  ENTERPRISE: 'bg-indigo-50 text-indigo-700 ring-1 ring-indigo-200',
  STANDARD: 'bg-sky-50 text-sky-700 ring-1 ring-sky-200',
  BASIC: 'bg-slate-100 text-slate-700 ring-1 ring-slate-200',
}

export default function OrganizationsPage() {
  const dispatch = useDispatch()
  const navigate = useNavigate()
  const data = useSelector(selectAll)
  const loading = useSelector(selectLoading)
  const pagination = useSelector(selectPagination)

  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState(null)
  const [confirmModal, setConfirmModal] = useState({ open: false, org: null })
  const [seedModal, setSeedModal] = useState({ open: false, org: null })
  const [industries, setIndustries] = useState([])
  const [logoFile, setLogoFile] = useState(null)
  const [logoPreview, setLogoPreview] = useState(null)
  const [saving, setSaving] = useState(false)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [industryFilter, setIndustryFilter] = useState('')
  const [viewMode, setViewMode] = useState(() => localStorage.getItem('grecha_org_view_mode') || 'grid')
  const [migrationCompanyId, setMigrationCompanyId] = useState(null)
  const setAndSaveView = (mode) => {
    setViewMode(mode)
    try { localStorage.setItem('grecha_org_view_mode', mode) } catch {}
  }
  const submissionInFlight = useRef(false)
  const logoInputRef = useRef(null)

  const { register, handleSubmit, reset, watch, formState: { errors } } = useForm()
  const watchedIndustryChoice = watch('industryChoice')

  useEffect(() => {
    dispatch(fetchAll({ page: 0, size: 50 }))
    api.get('/organizations/industries')
      .then(res => setIndustries(res.data || []))
      .catch(() => {})
  }, [dispatch])

  const builtInCodes = useMemo(() => new Set(industries.map(i => i.code)), [industries])
  const industryLabelMap = useMemo(
    () => Object.fromEntries(industries.map(i => [i.code, i.label])),
    [industries],
  )
  const getIndustryLabel = (raw) => {
    if (!raw) return 'General Business'
    return industryLabelMap[raw] || raw
  }

  const selectedIndustryTpl = useMemo(
    () => industries.find(i => i.code === watchedIndustryChoice),
    [industries, watchedIndustryChoice],
  )

  const industryDropdownOptions = useMemo(() => {
    const base = industries.length
      ? industries.map(i => ({ value: i.code, label: i.label }))
      : [{ value: 'GENERAL', label: 'General Business' }]
    return [...base, { value: OTHER_INDUSTRY_KEY, label: 'Other (Enter manually)…' }]
  }, [industries])

  const distinctIndustries = useMemo(() => {
    const map = new Map()
    for (const org of data) {
      const val = org.industry || 'GENERAL'
      map.set(val, getIndustryLabel(val))
    }
    return [...map.entries()].sort((a, b) => a[1].localeCompare(b[1]))
  }, [data, industryLabelMap])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return data.filter(org => {
      if (statusFilter === 'ACTIVE' && org.status !== 'ACTIVE') return false
      if (statusFilter === 'INACTIVE' && org.status === 'ACTIVE') return false
      if (industryFilter && (org.industry || 'GENERAL') !== industryFilter) return false
      if (!q) return true
      const indLabel = getIndustryLabel(org.industry).toLowerCase()
      return `${org.name || ''} ${org.slug || ''} ${org.contactEmail || ''} ${org.contactPhone || ''} ${indLabel}`
        .toLowerCase()
        .includes(q)
    })
  }, [data, search, statusFilter, industryFilter, industryLabelMap])

  const activeCount = data.filter(o => o.status === 'ACTIVE').length
  const inactiveCount = data.length - activeCount

  const openCreate = () => {
    setEditing(null)
    reset({ subscriptionPlan: 'STANDARD', industryChoice: 'GENERAL', customIndustry: '' })
    setLogoFile(null)
    setLogoPreview(null)
    setModalOpen(true)
  }

  const openEdit = (row) => {
    setEditing(row)
    const rawInd = row.industry || 'GENERAL'
    const isBuiltIn = builtInCodes.size === 0 || builtInCodes.has(rawInd)
    reset({
      ...row,
      industryChoice: isBuiltIn ? rawInd : OTHER_INDUSTRY_KEY,
      customIndustry: isBuiltIn ? '' : rawInd,
    })
    setLogoFile(null)
    setLogoPreview(getLogoUrl(row.logoPath))
    setModalOpen(true)
  }

  const onLogoFileChange = (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    setLogoFile(file)
    setLogoPreview(URL.createObjectURL(file))
    e.target.value = ''
  }

  const onSubmit = async (formData) => {
    if (submissionInFlight.current) return
    const { industryChoice, customIndustry, ...rest } = formData
    const resolvedIndustry = industryChoice === OTHER_INDUSTRY_KEY
      ? String(customIndustry || '').trim()
      : (industryChoice || 'GENERAL')
    if (industryChoice === OTHER_INDUSTRY_KEY && !resolvedIndustry) {
      toast.error('Please enter the custom industry type')
      return
    }
    const payload = { ...rest, industry: resolvedIndustry }

    submissionInFlight.current = true
    const finish = beginMutation(editing ? 'Updating organization…' : 'Creating organization…')
    setSaving(true)
    try {
      let savedOrg
      if (editing) {
        savedOrg = await dispatch(update({ id: editing.id, data: payload })).unwrap()
        toast.success('Organization updated')
      } else {
        setMigrationCompanyId(null)
        const result = await dispatch(create(payload)).unwrap()
        savedOrg = result.organization
        if (result.headOfficeCompanyId && result.headOfficeSchemaReady) {
          dispatch(setSelectedCompany(result.headOfficeCompanyId))
          setMigrationCompanyId(result.headOfficeCompanyId)
          toast.success('Organization created — switched to it')
        } else {
          toast.success('Organization created — preparing its workspace. Refresh in a few moments to open it.')
        }
      }
      if (logoFile && savedOrg?.id) {
        try {
          await dispatch(uploadLogo({ id: savedOrg.id, file: logoFile })).unwrap()
        } catch {
          toast.error('Saved, but logo upload failed')
        }
      }
      setModalOpen(false)
      dispatch(fetchAll({ page: 0, size: 50 }))
    } catch (e) {
      toast.error(e || 'Error')
    } finally {
      finish()
      submissionInFlight.current = false
      setSaving(false)
    }
  }

  const toggleStatus = async (org) => {
    try {
      const action = org.status === 'ACTIVE' ? 'suspend' : 'activate'
      await api.post(`/organizations/${org.id}/${action}`)
      toast.success(`Organization ${action}d`)
      dispatch(fetchAll({ page: 0, size: 50 }))
    } catch { toast.error('Action failed') }
  }

  const onConfirmDelete = async () => {
    const orgId = confirmModal.org.id
    try {
      await dispatch(remove(orgId)).unwrap()
      toast.success('Organization deleted')
    } catch (e) {
      toast.error(e || 'Delete failed')
    } finally {
      setConfirmModal({ open: false, org: null })
    }
  }

  const kpiCards = [
    {
      key: '',
      label: 'Total Organizations',
      value: data.length,
      hint: 'Client workspaces on platform',
      Icon: Building2,
      iconBg: 'bg-[#EFF6FF] text-[#2563EB]',
      activeRing: '',
    },
    {
      key: 'ACTIVE',
      label: 'Active',
      value: activeCount,
      hint: 'Live and operational',
      Icon: CheckCircle2,
      iconBg: 'bg-emerald-50 text-emerald-600',
      activeRing: 'border-emerald-400 bg-emerald-50/40 ring-2 ring-emerald-200',
    },
    {
      key: 'INACTIVE',
      label: 'Suspended / Inactive',
      value: inactiveCount,
      hint: 'Paused workspaces',
      Icon: PauseCircle,
      iconBg: inactiveCount > 0 ? 'bg-rose-50 text-rose-600' : 'bg-slate-100 text-slate-500',
      activeRing: 'border-rose-400 bg-rose-50/40 ring-2 ring-rose-200',
    },
    {
      key: '__IND__',
      label: 'Industries',
      value: distinctIndustries.length,
      hint: 'Configured business sectors',
      Icon: Layers,
      iconBg: 'bg-indigo-50 text-indigo-600',
      activeRing: '',
    },
  ]

  return (
    <div className="mx-auto max-w-[1440px] space-y-5">
      {/* Executive Header */}
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#2563EB]">
            Platform / Organizations
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#0F172A] sm:text-[26px]">
            Organizations
          </h1>
          <p className="mt-1 text-xs text-[#64748B]">
            Manage client organizations, industry profiles, subscriptions, and workspace onboarding.
          </p>
        </div>
        <Button onClick={openCreate}>
          <Plus className="mr-1.5 h-4 w-4" />
          New Organization
        </Button>
      </header>

      {migrationCompanyId && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-indigo-200 bg-indigo-50 p-4">
          <p className="text-sm text-indigo-950">Bringing this organization over from Odoo? Import employees, leave, and attendance next.</p>
          <Button size="sm" onClick={() => {
            dispatch(setSelectedCompany(migrationCompanyId))
            navigate('/employees/odoo-migration')
          }}>Open Odoo Migration</Button>
        </div>
      )}

      {/* 4 Compact Summary KPI Cards */}
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {kpiCards.map(({ key, label, value, Icon, iconBg, activeRing }) => {
          const isFilterable = key === 'ACTIVE' || key === 'INACTIVE'
          const active = isFilterable && statusFilter === key
          const Tag = isFilterable ? 'button' : 'div'
          return (
            <Tag
              key={label}
              type={isFilterable ? 'button' : undefined}
              onClick={isFilterable ? () => setStatusFilter(prev => (prev === key ? '' : key)) : undefined}
              className={`${panel} flex items-center justify-between gap-3 px-3.5 py-2.5 text-left transition-all ${
                isFilterable ? 'cursor-pointer hover:border-[#93C5FD] hover:shadow-[0_4px_12px_rgba(37,99,235,0.06)]' : ''
              } ${active ? activeRing : ''}`}
            >
              <div className="flex min-w-0 items-center gap-3">
                <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${iconBg}`}>
                  <Icon className="h-4 w-4" strokeWidth={2} />
                </span>
                <div className="min-w-0">
                  <p className="truncate text-[11.5px] font-medium text-[#64748B]">{label}</p>
                  <p className="text-lg font-bold leading-tight text-[#0F172A] tabular-nums">{value}</p>
                </div>
              </div>
              {active && (
                <span className="shrink-0 rounded-full bg-white px-2 py-0.5 text-[10px] font-bold uppercase text-[#1D4ED8] ring-1 ring-[#BFDBFE]">
                  Active
                </span>
              )}
            </Tag>
          )
        })}
      </section>

      {/* Clean Unified Table Card */}
      <section className={`${panel} overflow-hidden`}>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#F1F5F9] px-5 py-3.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#94A3B8]" />
              <input
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder="Search organization, industry, email…"
                className="w-full rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] py-2 pl-9 pr-3 text-xs font-medium text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#2563EB] focus:bg-white focus:outline-none"
              />
            </div>
            <select
              value={industryFilter}
              onChange={e => setIndustryFilter(e.target.value)}
              aria-label="Filter by industry"
              className="rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-semibold text-[#334155] focus:border-[#2563EB] focus:outline-none"
            >
              <option value="">All industries</option>
              {distinctIndustries.map(([code, label]) => (
                <option key={code} value={code}>{label}</option>
              ))}
            </select>
            {(search || statusFilter || industryFilter) && (
              <button
                type="button"
                onClick={() => { setSearch(''); setStatusFilter(''); setIndustryFilter('') }}
                className="rounded-full bg-[#EFF6FF] px-3 py-1 text-xs font-semibold text-[#1D4ED8] hover:bg-[#DBEAFE]"
              >
                Clear filter
              </button>
            )}
          </div>
          <div className="flex items-center gap-2">
            <div className="inline-flex rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-0.5" role="group" aria-label="View mode">
              <button
                type="button"
                onClick={() => setAndSaveView('grid')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-all ${
                  viewMode === 'grid'
                    ? 'bg-[#2563EB] text-white shadow-2xs'
                    : 'text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                <LayoutGrid className="h-3.5 w-3.5" />
                Grid
              </button>
              <button
                type="button"
                onClick={() => setAndSaveView('list')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-all ${
                  viewMode === 'list'
                    ? 'bg-[#2563EB] text-white shadow-2xs'
                    : 'text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                <ListIcon className="h-3.5 w-3.5" />
                List
              </button>
            </div>
            <button
              type="button"
              onClick={() => dispatch(fetchAll({ page: 0, size: 50 }))}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-semibold text-[#334155] hover:border-[#93C5FD] hover:text-[#1D4ED8]"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin text-[#2563EB]' : ''}`} />
              Refresh
            </button>
          </div>
        </div>

        {loading && data.length === 0 ? (
          <div className="flex items-center justify-center gap-2 py-16 text-sm text-[#64748B]">
            <Spinner />
            <span>Loading organizations…</span>
          </div>
        ) : filtered.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#EFF6FF] text-[#2563EB]">
              <Building2 className="h-6 w-6" />
            </div>
            <h3 className="mt-3 text-base font-semibold text-[#0F172A]">No matching organizations</h3>
            <p className="mt-1 text-xs text-[#64748B]">
              {data.length ? 'Try adjusting your search or clearing the active filter.' : 'Click New Organization to onboard your first client.'}
            </p>
          </div>
        ) : viewMode === 'grid' ? (
          <div className="grid grid-cols-1 gap-4 p-5 md:grid-cols-2 xl:grid-cols-3">
            {filtered.map(org => {
              const logoUrl = getLogoUrl(org.logoPath)
              const isActive = org.status === 'ACTIVE'
              const planKey = org.subscriptionPlan || 'STANDARD'
              return (
                <article
                  key={org.id}
                  className="flex flex-col justify-between overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-2xs transition-all hover:-translate-y-0.5 hover:border-[#93C5FD] hover:shadow-[0_8px_24px_rgba(37,99,235,0.08)]"
                >
                  <div className="space-y-3.5 p-5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-3">
                        {logoUrl ? (
                          <img
                            src={logoUrl}
                            alt={org.name}
                            className="h-12 w-12 shrink-0 rounded-xl border border-[#E2E8F0] bg-white object-contain p-1"
                          />
                        ) : (
                          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#EFF6FF] text-base font-bold text-[#1D4ED8] ring-1 ring-[#DBEAFE]">
                            {(org.name || '?').slice(0, 2).toUpperCase()}
                          </div>
                        )}
                        <div className="min-w-0">
                          <h3 className="truncate text-[15px] font-bold text-[#0F172A]">{org.name}</h3>
                          <p className="truncate text-xs text-[#64748B]">{org.slug}</p>
                        </div>
                      </div>
                      <span className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                        isActive
                          ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200'
                          : 'bg-rose-50 text-rose-700 ring-1 ring-rose-200'
                      }`}>
                        <span className={`h-1.5 w-1.5 rounded-full ${isActive ? 'bg-emerald-500' : 'bg-rose-500'}`} />
                        {isActive ? 'Active' : org.status || 'Inactive'}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center rounded-full bg-[#EFF6FF] px-2.5 py-1 text-[11.5px] font-semibold text-[#1D4ED8] ring-1 ring-[#BFDBFE]">
                        {getIndustryLabel(org.industry)}
                      </span>
                      <span className={`inline-flex rounded-md px-2 py-0.5 text-[10.5px] font-bold uppercase tracking-wide ${PLAN_BADGES[planKey] || PLAN_BADGES.STANDARD}`}>
                        {planKey}
                      </span>
                    </div>

                    <div className="space-y-1.5 border-t border-[#F1F5F9] pt-3 text-xs text-[#475569]">
                      {org.contactEmail && (
                        <p className="flex items-center gap-2 truncate">
                          <Mail className="h-3.5 w-3.5 shrink-0 text-[#94A3B8]" />
                          <span className="truncate">{org.contactEmail}</span>
                        </p>
                      )}
                      {org.contactPhone && (
                        <p className="flex items-center gap-2 tabular-nums">
                          <Phone className="h-3.5 w-3.5 shrink-0 text-[#94A3B8]" />
                          <span>{org.contactPhone}</span>
                        </p>
                      )}
                      <p className="flex items-center gap-2 text-[#64748B] tabular-nums">
                        <CalendarDays className="h-3.5 w-3.5 shrink-0 text-[#94A3B8]" />
                        <span>Created {org.createdAt ? formatDate(org.createdAt) : '—'}</span>
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 border-t border-[#F1F5F9] bg-[#F8FAFC] px-4 py-2.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openEdit(org)}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#334155] transition-colors hover:border-[#93C5FD] hover:bg-[#EFF6FF] hover:text-[#1D4ED8]"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => setSeedModal({ open: true, org })}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#334155] transition-colors hover:border-[#93C5FD] hover:bg-[#EFF6FF] hover:text-[#1D4ED8]"
                      >
                        <Sparkles className="h-3.5 w-3.5 text-[#2563EB]" />
                        Depts
                      </button>
                      <button
                        type="button"
                        onClick={() => navigate(`/organizations/${org.id}/subscription`)}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#334155] transition-colors hover:border-[#93C5FD] hover:bg-[#EFF6FF] hover:text-[#1D4ED8]"
                      >
                        <CreditCard className="h-3.5 w-3.5" />
                        Plan
                      </button>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => toggleStatus(org)}
                        title={isActive ? 'Suspend organization' : 'Activate organization'}
                        className={`inline-flex items-center justify-center rounded-lg border p-1.5 transition-colors ${
                          isActive
                            ? 'border-amber-200 bg-amber-50 text-amber-700 hover:bg-amber-100'
                            : 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                        }`}
                      >
                        {isActive ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmModal({ open: true, org })}
                        title="Delete organization"
                        className="inline-flex items-center justify-center rounded-lg border border-rose-200 bg-rose-50 p-1.5 text-rose-600 transition-colors hover:bg-rose-100"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </article>
              )
            })}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                <tr>
                  <th className="px-5 py-3">Organization</th>
                  <th className="px-4 py-3">Industry</th>
                  <th className="px-4 py-3">Plan &amp; Created</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9]">
                {filtered.map(org => {
                  const logoUrl = getLogoUrl(org.logoPath)
                  const isActive = org.status === 'ACTIVE'
                  const planKey = org.subscriptionPlan || 'STANDARD'
                  return (
                    <tr key={org.id} className="transition-colors hover:bg-[#F8FAFC]/90">
                      {/* Organization + Logo + Contact */}
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-3.5">
                          {logoUrl ? (
                            <img
                              src={logoUrl}
                              alt={org.name}
                              className="h-10 w-10 shrink-0 rounded-xl border border-[#E2E8F0] bg-white object-contain p-0.5"
                            />
                          ) : (
                            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EFF6FF] text-sm font-bold text-[#1D4ED8] ring-1 ring-[#DBEAFE]">
                              {(org.name || '?').slice(0, 2).toUpperCase()}
                            </div>
                          )}
                          <div className="min-w-0">
                            <p className="truncate font-semibold text-[#0F172A]">{org.name}</p>
                            <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11.5px] text-[#64748B]">
                              {org.contactEmail && (
                                <span className="inline-flex items-center gap-1">
                                  <Mail className="h-3 w-3 text-[#94A3B8]" />
                                  {org.contactEmail}
                                </span>
                              )}
                              {org.contactPhone && (
                                <span className="inline-flex items-center gap-1 tabular-nums">
                                  <Phone className="h-3 w-3 text-[#94A3B8]" />
                                  {org.contactPhone}
                                </span>
                              )}
                              {!org.contactEmail && !org.contactPhone && (
                                <span className="text-[#94A3B8]">{org.slug}</span>
                              )}
                            </div>
                          </div>
                        </div>
                      </td>

                      {/* Industry Badge */}
                      <td className="whitespace-nowrap px-4 py-3.5">
                        <span className="inline-flex items-center rounded-full bg-[#EFF6FF] px-2.5 py-1 text-[11.5px] font-semibold text-[#1D4ED8] ring-1 ring-[#BFDBFE]">
                          {getIndustryLabel(org.industry)}
                        </span>
                      </td>

                      {/* Plan & Created Date */}
                      <td className="whitespace-nowrap px-4 py-3.5">
                        <div className="flex flex-col items-start gap-1">
                          <span className={`inline-flex rounded-md px-2 py-0.5 text-[10.5px] font-bold uppercase tracking-wide ${PLAN_BADGES[planKey] || PLAN_BADGES.STANDARD}`}>
                            {planKey}
                          </span>
                          <span className="text-[11px] text-[#64748B] tabular-nums">
                            {org.createdAt ? formatDate(org.createdAt) : '—'}
                          </span>
                        </div>
                      </td>

                      {/* Status */}
                      <td className="whitespace-nowrap px-4 py-3.5">
                        <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold ${
                          isActive
                            ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200'
                            : 'bg-rose-50 text-rose-700 ring-1 ring-rose-200'
                        }`}>
                          <span className={`h-1.5 w-1.5 rounded-full ${isActive ? 'bg-emerald-500' : 'bg-rose-500'}`} />
                          {isActive ? 'Active' : org.status || 'Inactive'}
                        </span>
                      </td>

                      {/* Compact Single-Row Actions */}
                      <td className="whitespace-nowrap px-5 py-3.5 text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEdit(org)}
                            title="Edit organization"
                            className="inline-flex items-center gap-1 rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#334155] transition-colors hover:border-[#93C5FD] hover:bg-[#EFF6FF] hover:text-[#1D4ED8]"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => setSeedModal({ open: true, org })}
                            title="Seed starter departments & positions"
                            className="inline-flex items-center gap-1 rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#334155] transition-colors hover:border-[#93C5FD] hover:bg-[#EFF6FF] hover:text-[#1D4ED8]"
                          >
                            <Sparkles className="h-3.5 w-3.5 text-[#2563EB]" />
                            Depts
                          </button>
                          <button
                            type="button"
                            onClick={() => navigate(`/organizations/${org.id}/subscription`)}
                            title="Manage subscription"
                            className="inline-flex items-center gap-1 rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#334155] transition-colors hover:border-[#93C5FD] hover:bg-[#EFF6FF] hover:text-[#1D4ED8]"
                          >
                            <CreditCard className="h-3.5 w-3.5" />
                            Plan
                          </button>
                          <button
                            type="button"
                            onClick={() => toggleStatus(org)}
                            title={isActive ? 'Suspend organization' : 'Activate organization'}
                            className={`inline-flex items-center justify-center rounded-lg border p-1.5 transition-colors ${
                              isActive
                                ? 'border-amber-200 bg-amber-50 text-amber-700 hover:bg-amber-100'
                                : 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                            }`}
                          >
                            {isActive ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmModal({ open: true, org })}
                            title="Delete organization"
                            className="inline-flex items-center justify-center rounded-lg border border-rose-200 bg-rose-50 p-1.5 text-rose-600 transition-colors hover:bg-rose-100"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {pagination.total > pagination.size && (
        <Pagination
          page={pagination.page}
          totalPages={Math.ceil(pagination.total / pagination.size)}
          onPageChange={p => dispatch(fetchAll({ page: p, size: 50 }))}
        />
      )}

      <ConfirmModal
        open={confirmModal.open}
        onClose={() => setConfirmModal({ open: false, org: null })}
        onConfirm={onConfirmDelete}
        title="Delete Organization"
        message={`Delete "${confirmModal.org?.name}"? This will permanently delete all companies, employees, and associated data under this organization. This cannot be undone.`}
        confirmLabel="Delete"
        loading={loading}
      />

      <IndustryStarterModal
        open={seedModal.open}
        onClose={() => setSeedModal({ open: false, org: null })}
        organizationId={seedModal.org?.id}
        initialIndustry={builtInCodes.has(seedModal.org?.industry) ? seedModal.org?.industry : 'GENERAL'}
        targetLabel={seedModal.org?.name || 'this organization'}
        onSeeded={() => dispatch(fetchAll({ page: 0, size: 50 }))}
      />

      <Modal
        open={modalOpen}
        onClose={() => { if (!submissionInFlight.current) setModalOpen(false) }}
        title={editing ? 'Edit Organization' : 'New Organization'}
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" disabled={saving} onClick={() => { if (!submissionInFlight.current) setModalOpen(false) }}>Cancel</Button>
            <Button type="submit" form={organizationFormId} disabled={saving}>
              {saving ? 'Saving…' : editing ? 'Save changes' : 'Create organization'}
            </Button>
          </div>
        }
      >
        <form id={organizationFormId} onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
          {!editing && (
            <p className="rounded-lg border border-indigo-100 bg-indigo-50 p-3 text-xs leading-5 text-indigo-900">
              New organizations start with a 1-hour attendance grace period and industry-matched starter departments &amp; positions (editable anytime).
            </p>
          )}
          {/* Logo upload */}
          <div className="flex flex-col items-center gap-2 pb-2">
            <div
              className="group relative flex h-20 w-20 cursor-pointer items-center justify-center overflow-hidden rounded-2xl border-2 border-dashed border-gray-200 bg-gray-50 transition-colors hover:border-indigo-400"
              onClick={() => logoInputRef.current?.click()}
            >
              {logoPreview
                ? <img src={logoPreview} alt="logo preview" className="h-full w-full object-cover" />
                : <BuildingOffice2Icon className="h-8 w-8 text-gray-300 transition-colors group-hover:text-indigo-400" />
              }
              <div className="absolute inset-0 flex items-center justify-center bg-black/40 opacity-0 transition-opacity group-hover:opacity-100">
                <CameraIcon className="h-5 w-5 text-white" />
              </div>
            </div>
            <p className="text-xs text-gray-400">Click to upload logo</p>
            <input ref={logoInputRef} type="file" accept="image/*" className="hidden" onChange={onLogoFileChange} />
          </div>

          {/* Organization Details */}
          <p className="text-xs font-semibold uppercase tracking-wide text-gray-400">Organization Details</p>
          <Input id="org-name" label="Organization Name *" required error={errors.name?.message}
            {...register('name', requiredText('Enter the organization name'))} />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input id="org-contact-email" label="Contact Email" type="email" error={errors.contactEmail?.message}
              {...register('contactEmail', { pattern: emailFormat })} />
            <Input id="org-contact-phone" label="Contact Phone" type="tel" {...register('contactPhone')} />
          </div>

          {/* Zoho-style Industry Type (Preset + Manual Entry) */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Select
              label="Industry Type *"
              options={industryDropdownOptions}
              {...register('industryChoice')}
            />
            <Select label="Subscription Plan" options={['BASIC', 'STANDARD', 'ENTERPRISE']} {...register('subscriptionPlan')} />
          </div>

          {watchedIndustryChoice === OTHER_INDUSTRY_KEY && (
            <Input
              id="org-custom-industry"
              label="Specify Industry Type *"
              required
              maxLength={80}
              placeholder="e.g. Education & Training, Legal Advisory, Aviation Services"
              helperText="Enter your custom industry name. General starter departments will be created and AI JDs/KPIs will tailor to this industry."
              error={errors.customIndustry?.message}
              {...register('customIndustry', requiredText('Enter the industry type'))}
            />
          )}

          {!editing && selectedIndustryTpl && selectedIndustryTpl.departments?.length > 0 && (
            <div className="rounded-xl border border-[#BFDBFE] bg-[#EFF6FF]/60 p-3 text-xs text-[#1E3A8A]">
              <p className="font-semibold">
                Auto-creates {selectedIndustryTpl.departments.length} starter departments &amp;{' '}
                {selectedIndustryTpl.departments.reduce((s, d) => s + (d.positions?.length || 0), 0)} job positions:
              </p>
              <p className="mt-1 text-[11.5px] text-[#1E40AF]">
                {selectedIndustryTpl.departments.map(d => d.name).join(' · ')}
              </p>
            </div>
          )}

          {/* Head Office Details — only for creation */}
          {!editing && (
            <>
              <p className="pt-2 text-xs font-semibold uppercase tracking-wide text-gray-400">Head Office Details</p>
              <Input label="Head Office Name" placeholder="Defaults to organization name if blank" {...register('headOfficeName')} />
              <Input label="Head Office Address" {...register('address')} />
              <div className="grid grid-cols-2 gap-3">
                <Input label="City" {...register('city')} />
                <Input label="State / Province" {...register('state')} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <Input label="Country" {...register('country')} />
                <Input label="Postal Code" {...register('zip')} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <Input id="head-office-phone" label="Head Office Phone" type="tel" {...register('phone')} />
                <Input id="head-office-email" label="Head Office Email" type="email" error={errors.email?.message}
                  {...register('email', { pattern: emailFormat })} />
              </div>
              <Input label="Head Office Website" {...register('website')} />
              <div className="grid grid-cols-2 gap-3">
                <Input label="Tax ID" {...register('taxId')} />
                <Input label="Registration Number" {...register('registrationNumber')} />
              </div>

              {/* Enterprise Admin Credentials */}
              <p className="pt-2 text-xs font-semibold uppercase tracking-wide text-gray-400">First Enterprise Administrator</p>
              <div className="grid grid-cols-2 gap-3">
                <Input label="Admin First Name" {...register('adminFirstName')} />
                <Input label="Admin Last Name" {...register('adminLastName')} />
              </div>
              <Input id="first-admin-username" label="Admin Login Username *" required autoComplete="off"
                helperText="Use a username that isn’t already registered in Grecha." error={errors.adminUsername?.message}
                {...register('adminUsername', requiredText('Enter a login username for the administrator'))} />
              <Input id="first-admin-email" label="Admin Work Email *" type="email" required autoComplete="off"
                helperText="Use the new administrator’s own work email." error={errors.adminEmail?.message}
                {...register('adminEmail', { ...requiredText('Enter the administrator’s work email'), pattern: emailFormat })} />
              <Input id="first-admin-password" label="Initial Admin Password *" type="password" required autoComplete="new-password"
                error={errors.adminPassword?.message}
                {...register('adminPassword', requiredText('Enter an initial password for the administrator'))} />
            </>
          )}
        </form>
      </Modal>
    </div>
  )
}
