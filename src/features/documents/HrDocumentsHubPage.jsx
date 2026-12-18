import { useCallback, useEffect, useMemo, useState } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import toast from 'react-hot-toast'
import {
  AlertTriangle,
  Award,
  Building2,
  CalendarClock,
  CheckCircle2,
  Download,
  FileBadge2,
  FileCheck2,
  FileSignature,
  FileText,
  Mail,
  Plus,
  RefreshCw,
  Search,
  Send,
  ShieldAlert,
  Sparkles,
  UserCheck,
  Wallet,
} from 'lucide-react'
import api from '../../services/api'
import useAuth from '../../hooks/useAuth'
import Avatar from '../../components/common/Avatar'
import Button from '../../components/common/Button'
import Modal from '../../components/common/Modal'
import Spinner from '../../components/common/Spinner'
import ProtectedFileActions from '../../components/common/ProtectedFileActions'
import { inferDocumentType } from './documentTypes'
import { formatDate } from '../../utils/formatters'
import { fetchAll as fetchEmployees, selectAll as selectEmployees } from '../employees/employeesSlice'

const glassCard = 'rounded-2xl border border-[#E2E8F0] bg-white/95 shadow-[0_1px_3px_rgba(15,23,42,0.04)]'

const UAE_PRESETS = [
  'Emirates ID',
  'Passport',
  'UAE Residence Visa',
  'MOHRE Labour Card',
  'Health Insurance Card',
  'UAE Driving License',
]

const URGENCY_STYLES = {
  EXPIRED: 'bg-rose-100 text-rose-800 ring-1 ring-rose-300',
  CRITICAL: 'bg-amber-100 text-amber-900 ring-1 ring-amber-300',
  EXPIRING_SOON: 'bg-orange-50 text-orange-800 ring-1 ring-orange-200',
  UPCOMING: 'bg-sky-50 text-sky-800 ring-1 ring-sky-200',
  VALID: 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200',
}

const LETTER_TYPES = [
  {
    id: 'OFFER_LETTER',
    title: 'Offer Letter',
    subtitle: 'Formal employment offer with role, joining date, compensation & acceptance sign-off',
    Icon: FileSignature,
    iconTone: 'bg-[#EFF6FF] text-[#2563EB]',
  },
  {
    id: 'SALARY_CERTIFICATE',
    title: 'Salary Certificate',
    subtitle: 'Official salary confirmation for UAE banks, embassies, or tenancy contracts',
    Icon: Wallet,
    iconTone: 'bg-emerald-50 text-emerald-600',
  },
  {
    id: 'NOC',
    title: 'No Objection Certificate (NOC)',
    subtitle: 'Company NOC for travel, visa, bank account opening, or driving license',
    Icon: FileCheck2,
    iconTone: 'bg-indigo-50 text-indigo-600',
  },
  {
    id: 'EXPERIENCE_LETTER',
    title: 'Experience / Employment Letter',
    subtitle: 'Official tenure, designation, and good standing verification certificate',
    Icon: Award,
    iconTone: 'bg-amber-50 text-amber-600',
  },
]

export default function HrDocumentsHubPage() {
  const dispatch = useDispatch()
  const { effectiveCompanyId } = useAuth()
  const employees = useSelector(selectEmployees)

  const [activeTab, setActiveTab] = useState('expiry')
  const [windowDays, setWindowDays] = useState(90)
  const [dashboard, setDashboard] = useState(null)
  const [loading, setLoading] = useState(false)
  const [urgencyFilter, setUrgencyFilter] = useState('')
  const [search, setSearch] = useState('')
  const [remindingId, setRemindingId] = useState(null)

  // Quick-add drawer
  const [addOpen, setAddOpen] = useState(false)
  const [addForm, setAddForm] = useState({
    employeeId: '',
    title: 'Emirates ID',
    documentType: 'EMIRATES_ID',
    issueDate: '',
    expiryDate: '',
    notifyBeforeDays: 30,
  })
  const [addFile, setAddFile] = useState(null)
  const [addBusy, setAddBusy] = useState(false)

  // HR Signatory selector & Logo/Signature readiness verification
  const [hrSignatories, setHrSignatories] = useState([])
  const [readiness, setReadiness] = useState(null)
  const [checkingReadiness, setCheckingReadiness] = useState(false)

  // Letter Generator state
  const [letterForm, setLetterForm] = useState({
    letterType: 'SALARY_CERTIFICATE',
    employeeId: '',
    hrEmployeeId: '',
    addressedTo: 'To Whom It May Concern',
    purpose: '',
    signatoryName: '',
    signatoryTitle: '',
    overrideMonthlySalary: '',
    currency: 'AED',
    customNotes: '',
  })
  const [generatingPdf, setGeneratingPdf] = useState(false)
  const [emailOpen, setEmailOpen] = useState(false)
  const [emailBusy, setEmailBusy] = useState(false)
  const [emailForm, setEmailForm] = useState({
    recipientEmail: '',
    subject: '',
    emailMessage: '',
  })

  const checkHrReadiness = useCallback(async (hrEmployeeId) => {
    if (!hrEmployeeId) {
      setReadiness(null)
      return
    }
    setCheckingReadiness(true)
    try {
      const { data } = await api.get(`/documents/hub/signatories/${hrEmployeeId}/readiness`)
      setReadiness(data)
      setLetterForm(prev => ({
        ...prev,
        signatoryName: data?.hrName || prev.signatoryName,
        signatoryTitle: data?.hrDesignation || prev.signatoryTitle,
      }))
    } catch {
      setReadiness(null)
    } finally {
      setCheckingReadiness(false)
    }
  }, [])

  const loadHrSignatories = useCallback(async () => {
    try {
      const { data } = await api.get('/documents/hub/signatories')
      const list = Array.isArray(data) ? data : []
      setHrSignatories(list)
      setLetterForm(prev => {
        if (!prev.hrEmployeeId) return prev
        const stillExists = list.some(s => String(s.employeeId) === String(prev.hrEmployeeId))
        return stillExists ? prev : { ...prev, hrEmployeeId: '', signatoryName: '', signatoryTitle: '' }
      })
    } catch {
      setHrSignatories([])
    }
  }, [])

  const loadDashboard = useCallback(async () => {
    setLoading(true)
    try {
      const { data } = await api.get('/documents/hub/expiry', { params: { windowDays } })
      setDashboard(data)
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Could not load document expiry tracker')
    } finally {
      setLoading(false)
    }
  }, [windowDays])

  useEffect(() => {
    loadDashboard()
    loadHrSignatories()
    dispatch(fetchEmployees({ page: 0, size: 300 }))
  }, [loadDashboard, loadHrSignatories, dispatch, effectiveCompanyId])

  useEffect(() => {
    if (letterForm.hrEmployeeId) {
      checkHrReadiness(letterForm.hrEmployeeId)
    } else {
      setReadiness(null)
    }
  }, [letterForm.hrEmployeeId, checkHrReadiness, effectiveCompanyId])

  const filteredItems = useMemo(() => {
    const list = dashboard?.items || []
    const q = search.trim().toLowerCase()
    return list.filter(item => {
      if (urgencyFilter && item.urgency !== urgencyFilter) return false
      if (!q) return true
      return `${item.employeeName} ${item.employeeCode} ${item.title} ${item.category} ${item.department}`
        .toLowerCase()
        .includes(q)
    })
  }, [dashboard, urgencyFilter, search])

  const selectedEmployee = useMemo(
    () => (employees || []).find(e => String(e.id) === String(letterForm.employeeId)),
    [employees, letterForm.employeeId],
  )

  const selectedLetterMeta = LETTER_TYPES.find(l => l.id === letterForm.letterType) || LETTER_TYPES[0]

  async function handleQuickAdd(e) {
    e.preventDefault()
    if (!addForm.employeeId || !addForm.title.trim() || !addForm.expiryDate) {
      toast.error('Select an employee, document title, and expiry date')
      return
    }
    setAddBusy(true)
    try {
      let filePath = null
      if (addFile) {
        const fd = new FormData()
        fd.append('file', addFile)
        const uploadRes = await api.post('/files/document', fd)
        filePath = uploadRes.data?.path || null
      }
      await api.post('/documents/hub/expiry/quick-add', {
        employeeId: Number(addForm.employeeId),
        title: addForm.title.trim(),
        documentType: addForm.documentType || inferDocumentType({ title: addForm.title }),
        filePath,
        issueDate: addForm.issueDate || null,
        expiryDate: addForm.expiryDate,
        notifyBeforeDays: Number(addForm.notifyBeforeDays) || 30,
      })
      toast.success(filePath ? 'Document uploaded & added to expiry tracker' : 'Document added to expiry tracker')
      setAddOpen(false)
      setAddFile(null)
      setAddForm({ employeeId: '', title: 'Emirates ID', documentType: 'EMIRATES_ID', issueDate: '', expiryDate: '', notifyBeforeDays: 30 })
      loadDashboard()
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Could not add document')
    } finally {
      setAddBusy(false)
    }
  }

  async function handleRemind(item) {
    setRemindingId(item.id)
    try {
      const { data } = await api.post(`/documents/hub/expiry/${item.id}/remind`)
      toast.success(data?.message || 'Expiry reminder sent')
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Could not send reminder')
    } finally {
      setRemindingId(null)
    }
  }

  function openEmailLetterModal() {
    if (!letterForm.hrEmployeeId) {
      toast.error('Please select an HR signatory first')
      return
    }
    if (!letterForm.employeeId) {
      toast.error('Please select an employee first')
      return
    }
    const defaultEmail = selectedEmployee?.workEmail || selectedEmployee?.email || ''
    setEmailForm({
      recipientEmail: defaultEmail,
      subject: `${selectedLetterMeta.title}`,
      emailMessage: '',
    })
    setEmailOpen(true)
  }

  async function handleSendLetterEmail(e) {
    e.preventDefault()
    if (!letterForm.hrEmployeeId) {
      toast.error('Please select an HR signatory first')
      return
    }
    if (!letterForm.employeeId) {
      toast.error('Please select an employee first')
      return
    }
    if (!emailForm.recipientEmail.trim()) {
      toast.error('Enter a recipient email address')
      return
    }
    setEmailBusy(true)
    try {
      const payload = {
        employeeId: Number(letterForm.employeeId),
        hrEmployeeId: Number(letterForm.hrEmployeeId),
        letterType: letterForm.letterType,
        addressedTo: letterForm.addressedTo.trim() || null,
        purpose: letterForm.purpose.trim() || null,
        signatoryName: letterForm.signatoryName.trim() || null,
        signatoryTitle: letterForm.signatoryTitle.trim() || null,
        customNotes: letterForm.customNotes.trim() || null,
        overrideMonthlySalary: letterForm.overrideMonthlySalary ? Number(letterForm.overrideMonthlySalary) : null,
        currency: letterForm.currency || 'AED',
        includeSignature: true,
        includeStamp: true,
        recipientEmail: emailForm.recipientEmail.trim(),
        subject: emailForm.subject.trim() || null,
        emailMessage: emailForm.emailMessage.trim() || null,
      }
      const { data } = await api.post('/documents/hub/letters/email', payload)
      toast.success(data?.message || `${selectedLetterMeta.title} PDF emailed to ${emailForm.recipientEmail.trim()}`)
      setEmailOpen(false)
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Could not send email with PDF')
    } finally {
      setEmailBusy(false)
    }
  }

  async function handleGenerateLetter(e) {
    e.preventDefault()
    if (!letterForm.hrEmployeeId) {
      toast.error('Please select an HR signatory first')
      return
    }
    if (!letterForm.employeeId) {
      toast.error('Please select an employee first')
      return
    }
    setGeneratingPdf(true)
    try {
      const payload = {
        employeeId: Number(letterForm.employeeId),
        hrEmployeeId: Number(letterForm.hrEmployeeId),
        letterType: letterForm.letterType,
        addressedTo: letterForm.addressedTo.trim() || null,
        purpose: letterForm.purpose.trim() || null,
        signatoryName: letterForm.signatoryName.trim() || null,
        signatoryTitle: letterForm.signatoryTitle.trim() || null,
        customNotes: letterForm.customNotes.trim() || null,
        overrideMonthlySalary: letterForm.overrideMonthlySalary ? Number(letterForm.overrideMonthlySalary) : null,
        currency: letterForm.currency || 'AED',
        includeSignature: true,
        includeStamp: true,
      }
      const response = await api.post('/documents/hub/letters/generate', payload, { responseType: 'blob' })
      const disp = response.headers?.['content-disposition'] || ''
      const match = disp.match(/filename\*?=(?:UTF-8''|")?([^";\r\n]+)"?/i)
      const filename = match?.[1] ? decodeURIComponent(match[1].replace(/"/g, '').trim()) : `${letterForm.letterType.toLowerCase()}.pdf`
      const url = URL.createObjectURL(response.data)
      const link = document.createElement('a')
      link.href = url
      link.download = filename
      link.click()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
      toast.success(`${selectedLetterMeta.title} PDF downloaded`)
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Could not generate PDF letter')
    } finally {
      setGeneratingPdf(false)
    }
  }

  const expiryCards = [
    {
      key: 'EXPIRED',
      label: 'Expired',
      value: dashboard?.expiredCount ?? 0,
      hint: 'Immediate renewal required',
      Icon: ShieldAlert,
      iconBg: 'bg-rose-50 text-rose-600',
      activeRing: 'border-rose-400 bg-rose-50/40 ring-2 ring-rose-200',
    },
    {
      key: 'CRITICAL',
      label: 'Critical (≤ 15 days)',
      value: dashboard?.criticalCount ?? 0,
      hint: 'Auto-alerts employee & manager',
      Icon: AlertTriangle,
      iconBg: 'bg-amber-50 text-amber-600',
      activeRing: 'border-amber-400 bg-amber-50/40 ring-2 ring-amber-200',
    },
    {
      key: 'EXPIRING_SOON',
      label: 'Expiring (16–30 days)',
      value: dashboard?.expiringSoonCount ?? 0,
      hint: 'Start renewal paperwork',
      Icon: CalendarClock,
      iconBg: 'bg-orange-50 text-orange-600',
      activeRing: 'border-orange-400 bg-orange-50/40 ring-2 ring-orange-200',
    },
    {
      key: 'UPCOMING',
      label: 'Upcoming (31–60 days)',
      value: dashboard?.upcomingCount ?? 0,
      hint: 'Early compliance notice',
      Icon: CheckCircle2,
      iconBg: 'bg-[#EFF6FF] text-[#2563EB]',
      activeRing: 'border-[#60A5FA] bg-[#EFF6FF]/50 ring-2 ring-[#BFDBFE]',
    },
  ]

  return (
    <div className="mx-auto max-w-[1440px] space-y-5">
      {/* Executive Header */}
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#2563EB]">
            Workforce / Compliance &amp; Letters
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#0F172A] sm:text-[26px]">
            UAE Document Expiry &amp; HR Letters
          </h1>
          <p className="mt-1 text-xs text-[#64748B]">
            Track Visa, Passport &amp; Emirates ID renewals with daily alerts, and generate signed, branded HR letters in 1 click.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-[#E2E8F0] bg-white p-1 shadow-2xs" role="tablist">
            {[
              ['expiry', 'UAE Expiry Tracker', FileBadge2],
              ['letters', 'HR Letter Generator (PDF)', FileText],
            ].map(([id, label, Icon]) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={activeTab === id}
                onClick={() => setActiveTab(id)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-all ${
                  activeTab === id
                    ? 'bg-[#2563EB] text-white shadow-xs'
                    : 'text-[#475569] hover:bg-[#F8FAFC] hover:text-[#0F172A]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {label}
              </button>
            ))}
          </div>
          {activeTab === 'expiry' && (
            <Button type="button" onClick={() => setAddOpen(true)}>
              <Plus className="mr-1.5 h-4 w-4" />
              Track Document
            </Button>
          )}
        </div>
      </header>

      {activeTab === 'expiry' ? (
        <>
          {/* Clickable Urgency KPI Strip */}
          <section className="grid grid-cols-2 gap-3.5 lg:grid-cols-4">
            {expiryCards.map(({ key, label, value, hint, Icon, iconBg, activeRing }) => {
              const active = urgencyFilter === key
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setUrgencyFilter(prev => (prev === key ? '' : key))}
                  className={`${glassCard} flex flex-col justify-between p-4 text-left transition-all hover:-translate-y-0.5 hover:border-[#93C5FD] hover:shadow-[0_6px_18px_rgba(37,99,235,0.08)] ${
                    active ? activeRing : ''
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
                    <p className="mt-0.5 text-2xl font-bold text-[#0F172A] tabular-nums">{value}</p>
                    <p className="mt-1 text-[11.5px] text-[#64748B]">{hint}</p>
                  </div>
                </button>
              )
            })}
          </section>

          {/* Expiry Table Card */}
          <section className={`${glassCard} overflow-hidden`}>
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#F1F5F9] px-5 py-4">
              <div className="flex flex-wrap items-center gap-2.5">
                <div className="relative w-64">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#94A3B8]" />
                  <input
                    value={search}
                    onChange={e => setSearch(e.target.value)}
                    placeholder="Search employee, visa, passport…"
                    className="w-full rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] py-2 pl-9 pr-3 text-xs font-medium text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#2563EB] focus:bg-white focus:outline-none"
                  />
                </div>
                <select
                  value={windowDays}
                  onChange={e => setWindowDays(Number(e.target.value))}
                  aria-label="Expiry window"
                  className="rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-semibold text-[#334155] focus:border-[#2563EB] focus:outline-none"
                >
                  <option value={30}>Next 30 days</option>
                  <option value={60}>Next 60 days</option>
                  <option value={90}>Next 90 days</option>
                  <option value={180}>Next 6 months</option>
                  <option value={3650}>All tracked documents</option>
                </select>
                {urgencyFilter && (
                  <button
                    type="button"
                    onClick={() => setUrgencyFilter('')}
                    className="rounded-full bg-[#EFF6FF] px-3 py-1 text-xs font-semibold text-[#1D4ED8] hover:bg-[#DBEAFE]"
                  >
                    Clear filter
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={loadDashboard}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-semibold text-[#334155] hover:border-[#93C5FD] hover:text-[#1D4ED8]"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin text-[#2563EB]' : ''}`} />
                Refresh
              </button>
            </div>

            {loading && !dashboard ? (
              <div className="flex items-center justify-center gap-2 py-14 text-sm text-[#64748B]">
                <Spinner />
                <span>Loading compliance documents…</span>
              </div>
            ) : filteredItems.length === 0 ? (
              <div className="px-6 py-14 text-center">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#EFF6FF] text-[#2563EB]">
                  <FileBadge2 className="h-6 w-6" />
                </div>
                <h3 className="mt-3 text-base font-semibold text-[#0F172A]">No documents expiring in this window</h3>
                <p className="mt-1 text-xs text-[#64748B]">
                  Click <strong>Track Document</strong> to log Emirates ID, Passport, or Residence Visa expiry dates for automatic alerts.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full whitespace-nowrap text-left text-sm">
                  <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11.5px] font-semibold uppercase tracking-wider text-[#64748B]">
                    <tr>
                      <th className="px-4 py-3">Employee</th>
                      <th className="px-4 py-3">Document</th>
                      <th className="px-4 py-3">Category</th>
                      <th className="px-4 py-3">Uploaded Date</th>
                      <th className="px-4 py-3">Expiry Date</th>
                      <th className="px-4 py-3">Countdown</th>
                      <th className="px-4 py-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F1F5F9]">
                    {filteredItems.map(item => (
                      <tr key={item.id} className="transition-colors hover:bg-[#F8FAFC]">
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-3">
                            <Avatar name={item.employeeName} src={item.employeePhotoPath} size="md" />
                            <div>
                              <p className="font-semibold text-[#0F172A]">{item.employeeName}</p>
                              <p className="text-xs text-[#64748B]">
                                {item.employeeCode || '—'}{item.department ? ` · ${item.department}` : ''}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3 font-semibold text-[#0F172A]">{item.title}</td>
                        <td className="px-4 py-3">
                          <span className="rounded-full bg-[#F1F5F9] px-2.5 py-0.5 text-xs font-medium text-[#334155]">
                            {item.category}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-xs font-medium text-[#64748B] tabular-nums">
                          {formatDate(item.createdAt)}
                        </td>
                        <td className="px-4 py-3 font-medium text-[#334155] tabular-nums">
                          {formatDate(item.expiryDate)}
                        </td>
                        <td className="px-4 py-3">
                          <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-bold tabular-nums ${URGENCY_STYLES[item.urgency] || ''}`}>
                            {item.daysRemaining < 0
                              ? `Expired ${Math.abs(item.daysRemaining)}d ago`
                              : item.daysRemaining === 0
                                ? 'Expires today'
                                : `${item.daysRemaining} days left`}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center justify-end gap-3">
                            {item.filePath && <ProtectedFileActions filePath={item.filePath} />}
                            <button
                              type="button"
                              disabled={remindingId === item.id}
                              onClick={() => handleRemind(item)}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-[#BFDBFE] bg-[#EFF6FF] px-3 py-1.5 text-xs font-semibold text-[#1D4ED8] transition-colors hover:bg-[#DBEAFE] disabled:opacity-50"
                            >
                              <Mail className="h-3.5 w-3.5" />
                              {remindingId === item.id ? 'Sending…' : 'Email Alert'}
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      ) : (
        /* Branded HR Letter Generator Studio */
        <div className="grid gap-5 lg:grid-cols-12">
          <form onSubmit={handleGenerateLetter} className={`${glassCard} space-y-5 p-5 lg:col-span-7 sm:p-6`}>
            {/* Step 1: Choose Letter Type */}
            <div>
              <h2 className="text-[15.5px] font-bold text-[#0F172A]">1. Choose Letter Type</h2>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                {LETTER_TYPES.map(({ id, title, subtitle, Icon, iconTone }) => {
                  const selected = letterForm.letterType === id
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setLetterForm(f => ({ ...f, letterType: id }))}
                      className={`flex items-start gap-3 rounded-xl border p-3.5 text-left transition-all ${
                        selected
                          ? 'border-[#2563EB] bg-[#EFF6FF]/60 ring-2 ring-[#BFDBFE]'
                          : 'border-[#E2E8F0] bg-white hover:border-[#93C5FD]'
                      }`}
                    >
                      <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${iconTone}`}>
                        <Icon className="h-[18px] w-[18px]" />
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-[#0F172A]">{title}</p>
                        <p className="mt-0.5 text-[11.5px] leading-snug text-[#64748B]">{subtitle}</p>
                      </div>
                    </button>
                  )
                })}
              </div>
            </div>

            {/* Step 2: Select HR Signatory & Verify Organization Logo + HR Signature */}
            <div className="space-y-3.5 border-t border-[#F1F5F9] pt-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-[15.5px] font-bold text-[#0F172A]">2. Select HR Signatory</h2>
                  <p className="text-xs text-[#64748B]">
                    Automatically verifies Organization Logo &amp; HR&apos;s Signature document before generating.
                  </p>
                </div>
                {letterForm.hrEmployeeId && (
                  <button
                    type="button"
                    onClick={() => checkHrReadiness(letterForm.hrEmployeeId)}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#475569] hover:border-[#93C5FD] hover:text-[#1D4ED8]"
                  >
                    <RefreshCw className={`h-3 w-3 ${checkingReadiness ? 'animate-spin text-[#2563EB]' : ''}`} />
                    Re-check
                  </button>
                )}
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#334155]">
                  HR Signatory <span className="text-rose-600">*</span>
                </label>
                <select
                  required
                  value={letterForm.hrEmployeeId}
                  onChange={e => {
                    const nextId = e.target.value
                    const picked = hrSignatories.find(s => String(s.employeeId) === String(nextId))
                    setLetterForm(f => ({
                      ...f,
                      hrEmployeeId: nextId,
                      signatoryName: picked?.name || '',
                      signatoryTitle: picked?.designation || '',
                    }))
                  }}
                  className="w-full rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-sm font-medium text-[#0F172A] focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20"
                >
                  <option value="">Select company HR…</option>
                  {hrSignatories.map(hr => (
                    <option key={hr.employeeId} value={hr.employeeId}>
                      {hr.name}{hr.designation ? ` — ${hr.designation}` : ''}{hr.department ? ` (${hr.department})` : ''}{hr.hasSignatureDocument ? ' ✓' : ''}
                    </option>
                  ))}
                </select>
              </div>

              {/* Automatic Verification Checklist: Organization Logo + HR Signature Document */}
              {letterForm.hrEmployeeId && (
                <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5">
                  <div className="mb-2.5 flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-[11.5px] font-bold uppercase tracking-wider text-[#475569]">
                      <UserCheck className="h-3.5 w-3.5 text-[#2563EB]" />
                      Document Branding Check
                    </span>
                    {checkingReadiness ? (
                      <span className="text-[11px] font-semibold text-[#64748B]">Checking…</span>
                    ) : readiness?.ready ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 ring-1 ring-emerald-200">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Verified &amp; Ready
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-bold text-amber-800 ring-1 ring-amber-200">
                        <AlertTriangle className="h-3.5 w-3.5" />
                        Needs Setup
                      </span>
                    )}
                  </div>

                  <div className="grid gap-2.5 sm:grid-cols-2">
                    {/* Check 1: Organization Logo */}
                    <div
                      className={`flex items-center gap-3 rounded-lg border px-3 py-2.5 ${
                        readiness?.logoReady
                          ? 'border-emerald-200 bg-white'
                          : 'border-amber-200 bg-amber-50/50'
                      }`}
                    >
                      {readiness?.logoReady ? (
                        <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
                      ) : (
                        <AlertTriangle className="h-5 w-5 shrink-0 text-amber-600" />
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-bold text-[#0F172A]">Organization Logo</p>
                        <p className="truncate text-[11px] text-[#64748B]">
                          {readiness?.logoReady
                            ? `Fetched from ${readiness.orgName}`
                            : 'Upload logo under Companies'}
                        </p>
                      </div>
                      {readiness?.logoReady && readiness?.logoDataUrl && (
                        <img
                          src={readiness.logoDataUrl}
                          alt="Organization logo"
                          className="h-8 w-8 shrink-0 rounded border border-[#E2E8F0] bg-white object-contain p-0.5"
                        />
                      )}
                    </div>

                    {/* Check 2: HR Signature Document */}
                    <div
                      className={`flex items-center gap-3 rounded-lg border px-3 py-2.5 ${
                        readiness?.signatureReady
                          ? 'border-emerald-200 bg-white'
                          : 'border-amber-200 bg-amber-50/50'
                      }`}
                    >
                      {readiness?.signatureReady ? (
                        <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
                      ) : (
                        <AlertTriangle className="h-5 w-5 shrink-0 text-amber-600" />
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-bold text-[#0F172A]">HR Signature</p>
                        <p className="text-[11px] leading-snug text-[#64748B]">
                          {readiness?.signatureReady
                            ? readiness.signatureSource === 'EMPLOYEE_DOCUMENT'
                              ? `Fetched from ${readiness.hrName}'s Documents (${readiness.signatureDocumentTitle})`
                              : 'Fetched from Organization Signature'
                            : (readiness?.signatureMessage || "Upload a 'Signature' image in HR's Employee Documents")}
                        </p>
                      </div>
                      {readiness?.signatureReady && readiness?.signatureDataUrl && (
                        <img
                          src={readiness.signatureDataUrl}
                          alt="HR signature"
                          className="h-8 max-w-[68px] shrink-0 rounded border border-[#E2E8F0] bg-white object-contain px-1"
                        />
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Step 3: Employee & Letter Details */}
            <div className="grid gap-4 border-t border-[#F1F5F9] pt-5 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <h2 className="text-[15.5px] font-bold text-[#0F172A]">3. Employee &amp; Letter Details</h2>
              </div>

              <div className="sm:col-span-2">
                <label className="mb-1.5 block text-xs font-semibold text-[#334155]">
                  Employee <span className="text-rose-600">*</span>
                </label>
                <select
                  required
                  value={letterForm.employeeId}
                  onChange={e => setLetterForm(f => ({ ...f, employeeId: e.target.value }))}
                  className="w-full rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-sm font-medium text-[#0F172A] focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20"
                >
                  <option value="">Select an employee…</option>
                  {(employees || []).map(emp => (
                    <option key={emp.id} value={emp.id}>
                      {emp.firstName} {emp.lastName} {emp.badgeId ? `(${emp.badgeId})` : ''} — {emp.jobPosition?.name || emp.department?.name || 'Staff'}
                    </option>
                  ))}
                </select>
              </div>

              {letterForm.letterType !== 'OFFER_LETTER' && (
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#334155]">Addressed To</label>
                  <input
                    value={letterForm.addressedTo}
                    onChange={e => setLetterForm(f => ({ ...f, addressedTo: e.target.value }))}
                    placeholder="e.g., Emirates NBD / To Whom It May Concern"
                    className="w-full rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2 text-sm text-[#0F172A] focus:border-[#2563EB] focus:outline-none"
                  />
                </div>
              )}

              {(letterForm.letterType === 'NOC' || letterForm.letterType === 'SALARY_CERTIFICATE') && (
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#334155]">Purpose</label>
                  <input
                    value={letterForm.purpose}
                    onChange={e => setLetterForm(f => ({ ...f, purpose: e.target.value }))}
                    placeholder="e.g., Bank account opening / Travel visa / Tenancy"
                    className="w-full rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2 text-sm text-[#0F172A] focus:border-[#2563EB] focus:outline-none"
                  />
                </div>
              )}

              {(letterForm.letterType === 'OFFER_LETTER' || letterForm.letterType === 'SALARY_CERTIFICATE') && (
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#334155]">
                    Monthly Salary Override (optional — auto-reads active contract)
                  </label>
                  <div className="flex gap-2">
                    <select
                      value={letterForm.currency}
                      onChange={e => setLetterForm(f => ({ ...f, currency: e.target.value }))}
                      className="w-24 rounded-xl border border-[#CBD5E1] bg-white px-2.5 py-2 text-sm font-semibold text-[#0F172A]"
                    >
                      <option value="AED">AED</option>
                      <option value="USD">USD</option>
                      <option value="SAR">SAR</option>
                      <option value="INR">INR</option>
                    </select>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={letterForm.overrideMonthlySalary}
                      onChange={e => setLetterForm(f => ({ ...f, overrideMonthlySalary: e.target.value }))}
                      placeholder="Auto from contract"
                      className="flex-1 rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2 text-sm text-[#0F172A] focus:border-[#2563EB] focus:outline-none"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#334155]">Signatory Name</label>
                <input
                  value={letterForm.signatoryName}
                  onChange={e => setLetterForm(f => ({ ...f, signatoryName: e.target.value }))}
                  placeholder="Auto-filled from selected HR"
                  className="w-full rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2 text-sm text-[#0F172A] focus:border-[#2563EB] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#334155]">Signatory Title</label>
                <input
                  value={letterForm.signatoryTitle}
                  onChange={e => setLetterForm(f => ({ ...f, signatoryTitle: e.target.value }))}
                  placeholder="Auto-filled from selected HR"
                  className="w-full rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2 text-sm text-[#0F172A] focus:border-[#2563EB] focus:outline-none"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="mb-1.5 block text-xs font-semibold text-[#334155]">Additional Notes / Clause (optional)</label>
                <textarea
                  rows={2}
                  value={letterForm.customNotes}
                  onChange={e => setLetterForm(f => ({ ...f, customNotes: e.target.value }))}
                  placeholder="Optional custom paragraph appended before the signature block…"
                  className="w-full rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2 text-sm text-[#0F172A] focus:border-[#2563EB] focus:outline-none"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-[#F1F5F9] pt-4">
              <Button
                type="submit"
                variant="secondary"
                loading={generatingPdf}
                disabled={generatingPdf || emailBusy || !letterForm.employeeId || !letterForm.hrEmployeeId}
              >
                <Download className="mr-2 h-4 w-4" />
                {generatingPdf ? 'Generating PDF…' : 'Download PDF'}
              </Button>
              <Button
                type="button"
                disabled={generatingPdf || emailBusy || !letterForm.employeeId || !letterForm.hrEmployeeId}
                onClick={openEmailLetterModal}
              >
                <Mail className="mr-2 h-4 w-4" />
                Email to Employee
              </Button>
            </div>
          </form>

          {/* Live Executive Preview Card — shown once an HR Signatory is selected */}
          <aside className={`${glassCard} flex flex-col justify-between p-6 lg:col-span-5`}>
            <div>
              <div className="flex items-center justify-between gap-2 border-b border-[#E2E8F0] pb-4">
                <div className="flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-[#2563EB]" />
                  <h3 className="text-sm font-bold text-[#0F172A]">Branded Letterhead Preview</h3>
                </div>
                <div className="flex items-center gap-1.5">
                  {letterForm.hrEmployeeId && readiness?.ready && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 ring-1 ring-emerald-200">
                      <CheckCircle2 className="h-3 w-3" />
                      Verified
                    </span>
                  )}
                  <span className="rounded-full bg-[#EFF6FF] px-2.5 py-0.5 text-[11px] font-semibold text-[#1D4ED8]">
                    A4 PDF
                  </span>
                </div>
              </div>

              {!letterForm.hrEmployeeId ? (
                <div className="mt-6 flex flex-col items-center justify-center rounded-xl border border-dashed border-[#CBD5E1] bg-[#F8FAFC] px-6 py-14 text-center">
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#EFF6FF] text-[#2563EB]">
                    <UserCheck className="h-6 w-6" />
                  </div>
                  <h4 className="mt-3 text-sm font-bold text-[#0F172A]">Select an HR Signatory to Preview</h4>
                  <p className="mt-1 max-w-xs text-xs leading-relaxed text-[#64748B]">
                    Choose a company HR on the left to verify the <strong>Organization Logo</strong> and <strong>HR Signature</strong> and unlock the live branded letter preview.
                  </p>
                </div>
              ) : checkingReadiness && !readiness ? (
                <div className="mt-6 flex flex-col items-center justify-center gap-2.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-6 py-14 text-center text-xs text-[#64748B]">
                  <Spinner />
                  <span>Verifying Organization Logo &amp; HR Signature…</span>
                </div>
              ) : (
              <div className="mt-5 rounded-xl border border-[#DBEAFE] bg-[#F8FAFC] p-5 text-xs leading-relaxed text-[#334155]">
                <div className="h-1 w-full rounded-full bg-[#2563EB]" />
                <div className="mt-3 flex items-center justify-between gap-3 border-b border-[#E2E8F0] pb-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    {readiness?.logoReady && readiness?.logoDataUrl ? (
                      <img
                        src={readiness.logoDataUrl}
                        alt="Organization logo"
                        className="h-10 w-10 shrink-0 rounded-lg border border-[#E2E8F0] bg-white object-contain p-1"
                      />
                    ) : (
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-dashed border-[#CBD5E1] bg-white text-[#94A3B8]">
                        <Building2 className="h-5 w-5" />
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="truncate font-bold text-[#0F172A]">
                        {readiness?.orgName || 'Organization Name'}
                      </p>
                      <p className="text-[10.5px] text-[#64748B]">Full office address &amp; contact auto-included</p>
                    </div>
                  </div>
                  <div className="shrink-0 text-right text-[10.5px] text-[#64748B]">
                    <p className="font-bold text-[#2563EB]">OFFICIAL HR DOCUMENT</p>
                    <p>Auto Reference # &amp; Date</p>
                  </div>
                </div>

                <p className="mt-4 text-center text-sm font-bold uppercase tracking-wide text-[#0F172A]">
                  {selectedLetterMeta.title}
                </p>

                {selectedEmployee ? (
                  <div className="mt-3 space-y-2 rounded-lg border border-[#E2E8F0] bg-white p-3">
                    <div className="flex items-center gap-2.5">
                      <Avatar name={`${selectedEmployee.firstName} ${selectedEmployee.lastName}`} src={selectedEmployee.photoPath} size="sm" />
                      <div>
                        <p className="font-bold text-[#0F172A]">{selectedEmployee.firstName} {selectedEmployee.lastName}</p>
                        <p className="text-[11px] text-[#64748B]">
                          {selectedEmployee.badgeId || '—'} · {selectedEmployee.jobPosition?.name || selectedEmployee.jobPositionName || 'Employee'} · {selectedEmployee.department?.name || selectedEmployee.departmentName || 'Department'}
                        </p>
                        {(selectedEmployee.workEmail || selectedEmployee.email) && (
                          <p className="text-[11px] font-medium text-[#2563EB]">
                            {selectedEmployee.workEmail || selectedEmployee.email}
                          </p>
                        )}
                      </div>
                    </div>
                    {letterForm.addressedTo && letterForm.letterType !== 'OFFER_LETTER' && (
                      <p className="text-[11px] text-[#475569]"><strong>Addressed to:</strong> {letterForm.addressedTo}</p>
                    )}
                    {letterForm.purpose && (
                      <p className="text-[11px] text-[#475569]"><strong>Purpose:</strong> {letterForm.purpose}</p>
                    )}
                  </div>
                ) : (
                  <p className="mt-4 text-center text-[#64748B]">Select an employee on the left to preview details.</p>
                )}

                <div className="mt-5 flex items-end justify-between gap-4 border-t border-[#E2E8F0] pt-3.5">
                  <div className="min-w-0">
                    {readiness?.signatureReady && readiness?.signatureDataUrl ? (
                      <img
                        src={readiness.signatureDataUrl}
                        alt="HR signature preview"
                        className="mb-1.5 max-h-11 max-w-[150px] object-contain"
                      />
                    ) : (
                      <p className="mb-2 text-[10.5px] italic text-[#94A3B8]">
                        No signature image on file for selected HR
                      </p>
                    )}
                    <div className="w-40 border-t border-[#CBD5E1] pt-1">
                      <p className="text-[11px] font-bold text-[#0F172A]">
                        {letterForm.signatoryName || readiness?.hrName || 'HR Signatory'}
                      </p>
                      <p className="text-[10.5px] text-[#64748B]">
                        {letterForm.signatoryTitle || readiness?.hrDesignation || 'Authorized Signatory'}
                      </p>
                      {readiness?.signatureReady && (
                        <p className="mt-0.5 inline-flex items-center gap-1 text-[9.5px] font-semibold text-emerald-700">
                          <CheckCircle2 className="h-3 w-3" />
                          Digitally signed
                        </p>
                      )}
                    </div>
                  </div>
                  {readiness?.stampReady && readiness?.stampDataUrl && (
                    <img
                      src={readiness.stampDataUrl}
                      alt="Company stamp preview"
                      className="h-14 w-14 shrink-0 object-contain opacity-90"
                    />
                  )}
                </div>
              </div>
              )}
            </div>

            <p className="mt-4 text-xs text-[#64748B]">
              Logo and official stamp are automatically fetched from <strong>Companies</strong>, and the selected HR&apos;s signature is fetched from their <strong>Employee Documents</strong>.
            </p>
          </aside>
        </div>
      )}

      {/* Quick-Add Compliance Document Drawer */}
      <Modal
        open={addOpen}
        onClose={() => !addBusy && setAddOpen(false)}
        variant="drawer"
        size="md"
        title="Track UAE / Compliance Document"
        subtitle="Set an expiry date to enable automated 60 / 30 / 15 / 7-day email & in-app alerts."
        footer={
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" disabled={addBusy} onClick={() => setAddOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" form="quick-add-expiry-form" loading={addBusy} disabled={addBusy}>
              Save &amp; Track
            </Button>
          </div>
        }
      >
        <form id="quick-add-expiry-form" onSubmit={handleQuickAdd} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[#334155]">
              Employee <span className="text-rose-600">*</span>
            </label>
            <select
              required
              value={addForm.employeeId}
              onChange={e => setAddForm(f => ({ ...f, employeeId: e.target.value }))}
              className="w-full rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-sm text-[#0F172A] focus:border-[#2563EB] focus:outline-none"
            >
              <option value="">Select employee…</option>
              {(employees || []).map(emp => (
                <option key={emp.id} value={emp.id}>
                  {emp.firstName} {emp.lastName} {emp.badgeId ? `(${emp.badgeId})` : ''}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[#334155]">Quick UAE Presets</label>
            <div className="flex flex-wrap gap-1.5">
              {UAE_PRESETS.map(preset => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setAddForm(f => ({ ...f, title: preset }))}
                  className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                    addForm.title === preset
                      ? 'bg-[#2563EB] text-white'
                      : 'bg-[#F1F5F9] text-[#475569] hover:bg-[#E2E8F0]'
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[#334155]">
              Document Title <span className="text-rose-600">*</span>
            </label>
            <input
              required
              value={addForm.title}
              onChange={e => setAddForm(f => ({ ...f, title: e.target.value }))}
              placeholder="e.g., Emirates ID, Passport, UAE Residence Visa"
              className="w-full rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2 text-sm text-[#0F172A] focus:border-[#2563EB] focus:outline-none"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[#334155]">Issue Date</label>
              <input
                type="date"
                value={addForm.issueDate}
                onChange={e => setAddForm(f => ({ ...f, issueDate: e.target.value }))}
                className="w-full rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2 text-sm text-[#0F172A] focus:border-[#2563EB] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[#334155]">
                Expiry Date <span className="text-rose-600">*</span>
              </label>
              <input
                required
                type="date"
                value={addForm.expiryDate}
                onChange={e => setAddForm(f => ({ ...f, expiryDate: e.target.value }))}
                className="w-full rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2 text-sm text-[#0F172A] focus:border-[#2563EB] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[#334155]">
              Upload Document Copy (PDF, Image)
            </label>
            <input
              type="file"
              accept=".pdf,.png,.jpg,.jpeg,.webp,.doc,.docx"
              onChange={e => setAddFile(e.target.files?.[0] || null)}
              className="block w-full rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#334155] file:mr-3 file:rounded-lg file:border-0 file:bg-[#EFF6FF] file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-[#1D4ED8] hover:file:bg-[#DBEAFE]"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[#334155]">
              Custom Reminder Lead Time (days before expiry)
            </label>
            <input
              type="number"
              min="1"
              max="180"
              value={addForm.notifyBeforeDays}
              onChange={e => setAddForm(f => ({ ...f, notifyBeforeDays: e.target.value }))}
              className="w-full rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2 text-sm text-[#0F172A] focus:border-[#2563EB] focus:outline-none"
            />
          </div>
        </form>
      </Modal>

      {/* Email HR Letter PDF Modal */}
      <Modal
        open={emailOpen}
        onClose={() => !emailBusy && setEmailOpen(false)}
        size="md"
        title={`Email ${selectedLetterMeta.title}`}
        subtitle="Generates the branded A4 PDF and sends it directly as an email attachment."
        footer={
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" disabled={emailBusy} onClick={() => setEmailOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" form="email-hr-letter-form" loading={emailBusy} disabled={emailBusy}>
              <Send className="mr-1.5 h-4 w-4" />
              {emailBusy ? 'Sending Email…' : 'Send Email with PDF'}
            </Button>
          </div>
        }
      >
        <form id="email-hr-letter-form" onSubmit={handleSendLetterEmail} className="space-y-4">
          {selectedEmployee && (
            <div className="flex items-center justify-between rounded-xl border border-[#DBEAFE] bg-[#EFF6FF]/60 px-3.5 py-2.5">
              <div className="flex items-center gap-2.5">
                <Avatar name={`${selectedEmployee.firstName} ${selectedEmployee.lastName}`} src={selectedEmployee.photoPath} size="sm" />
                <div>
                  <p className="text-xs font-bold text-[#0F172A]">{selectedEmployee.firstName} {selectedEmployee.lastName}</p>
                  <p className="text-[11px] text-[#475569]">
                    {selectedLetterMeta.title} · Branded A4 PDF
                    {readiness?.signatureReady ? ` · Signed by ${letterForm.signatoryName || readiness.hrName}` : ''}
                  </p>
                </div>
              </div>
              <span className="rounded-full bg-white px-2.5 py-0.5 text-[10.5px] font-bold text-[#1D4ED8] ring-1 ring-[#BFDBFE]">
                PDF
              </span>
            </div>
          )}

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[#334155]">
              Recipient Email <span className="text-rose-600">*</span>
            </label>
            <input
              type="email"
              required
              value={emailForm.recipientEmail}
              onChange={e => setEmailForm(f => ({ ...f, recipientEmail: e.target.value }))}
              placeholder="employee@company.com"
              className="w-full rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2 text-sm text-[#0F172A] focus:border-[#2563EB] focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[#334155]">Email Subject</label>
            <input
              value={emailForm.subject}
              onChange={e => setEmailForm(f => ({ ...f, subject: e.target.value }))}
              placeholder={selectedLetterMeta.title}
              className="w-full rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2 text-sm text-[#0F172A] focus:border-[#2563EB] focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[#334155]">
              Personal Message (optional)
            </label>
            <textarea
              rows={3}
              value={emailForm.emailMessage}
              onChange={e => setEmailForm(f => ({ ...f, emailMessage: e.target.value }))}
              placeholder="Optional note included in the email body above the document details…"
              className="w-full rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2 text-sm text-[#0F172A] focus:border-[#2563EB] focus:outline-none"
            />
          </div>
        </form>
      </Modal>
    </div>
  )
}
