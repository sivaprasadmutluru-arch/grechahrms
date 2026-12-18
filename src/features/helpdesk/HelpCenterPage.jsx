import { useCallback, useEffect, useMemo, useState } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { Link, useNavigate } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import toast from 'react-hot-toast'
import {
  Building2,
  Headphones,
  BookOpen,
  Search,
  ChevronDown,
  ArrowRight,
  Plus,
  Ticket,
  LifeBuoy,
  X,
  Clock,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react'
import useAuth from '../../hooks/useAuth'
import {
  fetchAll,
  fetchFAQs,
  fetchFAQCategories,
  create as createTicket,
  selectAll,
  selectFAQs,
  selectFAQCategories,
} from './helpdeskSlice'
import Badge from '../../components/common/Badge'
import Button from '../../components/common/Button'
import Modal from '../../components/common/Modal'
import Input from '../../components/common/Input'
import Select from '../../components/common/Select'
import { formatDate } from '../../utils/formatters'
import { STATUS_COLORS } from '../../config/constants'

export function canContactPlatform(auth) {
  return auth.isEnterpriseAdmin() || auth.isBranchAdmin() || auth.isHRManager()
}

const TICKET_PRIORITIES = [
  { value: 'LOW', label: 'Low' },
  { value: 'MEDIUM', label: 'Medium' },
  { value: 'HIGH', label: 'High' },
  { value: 'CRITICAL', label: 'Critical' },
]

const QUICK_TOPICS = ['Leave', 'Attendance', 'KPIs & Performance', 'Payroll', 'Documents']

export function isTestOnlyFaq(f) {
  const isTest = (s) => /^(\s*test\s*\d*)+$/i.test(String(s || '').trim())
  const q = String(f?.question || '').trim()
  const a = String(f?.answer || '').trim()
  return !q || isTest(q) || isTest(a)
}

export const BUILTIN_GUIDES = [
  {
    id: 'guide-checkin',
    question: 'How do I check in, check out, and submit my daily Team Mood?',
    answer: 'Open Dashboard or Attendance and click Check In. If your company enables Team Mood Pulse, a quick 4-level mood prompt slides in automatically right after check-in — all responses are 100% anonymous.',
    category: { id: 'builtin-attendance', title: 'Attendance' },
  },
  {
    id: 'guide-regularisation',
    question: 'How do I request attendance regularisation for a missed punch?',
    answer: 'Go to Attendance → Regularisation (or click a day on your Attendance Calendar) and submit a regularisation request with your check-in/check-out time and reason for manager/HR approval.',
    category: { id: 'builtin-attendance', title: 'Attendance' },
  },
  {
    id: 'guide-leave',
    question: 'How do I apply for leave and check my remaining leave balance?',
    answer: 'Go to Leave → Leave Requests to submit a new request, or Leave → Leave Balance to view your allocated, used, and pending days per leave type.',
    category: { id: 'builtin-leave', title: 'Leave' },
  },
  {
    id: 'guide-kpis',
    question: 'How does the KPI & Performance Review cycle work?',
    answer: '1) Your JD is assigned and KPIs are created for the active cycle. 2) Accept your KPIs to make them live. 3) Update KPI progress % and comments/blockers regularly. 4) At cycle end, your reporting manager submits a review, HR calibrates/approves it, and you acknowledge the final appraisal.',
    category: { id: 'builtin-kpis', title: 'KPIs & Performance' },
  },
  {
    id: 'guide-docs',
    question: 'Where do I upload documents and how does HR approve them?',
    answer: 'Go to Employee → My Documents to upload requested or personal compliance documents. HR/Admins can preview, download, and approve all uploaded documents under Document Requests & Approvals, and track upcoming expiries in Expiry & HR Letters.',
    category: { id: 'builtin-docs', title: 'Documents' },
  },
  {
    id: 'guide-payroll',
    question: 'Where can I view or download my monthly payslips?',
    answer: 'Open Payroll → Payslips from the sidebar to view your monthly salary breakdown and download PDF payslips once released by HR.',
    category: { id: 'builtin-payroll', title: 'Payroll' },
  },
  {
    id: 'guide-ticket',
    question: 'How do I raise a support ticket and track its status?',
    answer: 'Click Create Ticket in the Help Center header (or go to Helpdesk) to submit an issue with priority and details. You can track live status updates and replies under Recent Tickets.',
    category: { id: 'builtin-support', title: 'Support' },
  },
]

export default function HelpCenterPage() {
  const dispatch = useDispatch()
  const navigate = useNavigate()
  const auth = useAuth()
  const platform = auth.isPlatformAdmin()
  const showPlatformCard = platform || canContactPlatform(auth)

  const tickets = useSelector(selectAll)
  const faqs = useSelector(selectFAQs)
  const faqCategories = useSelector(selectFAQCategories)

  const [query, setQuery] = useState('')
  const [selectedCategory, setSelectedCategory] = useState('')
  const [openFaqId, setOpenFaqId] = useState(null)
  const [ticketModalOpen, setTicketModalOpen] = useState(false)
  const [savingTicket, setSavingTicket] = useState(false)
  const [ticketError, setTicketError] = useState('')

  const { register, handleSubmit, reset, formState: { errors } } = useForm({
    defaultValues: { subject: '', priority: 'MEDIUM', description: '' },
  })

  useEffect(() => {
    dispatch(fetchFAQs())
    dispatch(fetchFAQCategories())
    dispatch(fetchAll({ page: 0, size: 10 }))
  }, [dispatch, auth.effectiveCompanyId])

  const openTicketModal = useCallback(() => {
    setTicketError('')
    reset({ subject: '', priority: 'MEDIUM', description: '' })
    setTicketModalOpen(true)
  }, [reset])

  const closeTicketModal = useCallback(() => {
    if (!savingTicket) {
      setTicketModalOpen(false)
      setTicketError('')
    }
  }, [savingTicket])

  const onSubmitTicket = useCallback(async (formData) => {
    if (savingTicket) return
    setSavingTicket(true)
    setTicketError('')
    try {
      await dispatch(createTicket(formData)).unwrap()
      toast.success('Support ticket submitted')
      setTicketModalOpen(false)
      reset({ subject: '', priority: 'MEDIUM', description: '' })
      dispatch(fetchAll({ page: 0, size: 10 }))
    } catch (e) {
      const msg = typeof e === 'string' ? e : 'Failed to create support ticket. Please try again.'
      setTicketError(msg)
      toast.error(msg)
    } finally {
      setSavingTicket(false)
    }
  }, [dispatch, reset, savingTicket])

  const toggleFaq = useCallback((id) => {
    setOpenFaqId(prev => (prev === id ? null : id))
  }, [])

  const clearSearch = useCallback(() => {
    setQuery('')
    setSelectedCategory('')
  }, [])

  const cleanCategories = useMemo(() => {
    const isTest = (s) => /^(\s*test\s*\d*)+$/i.test(String(s || '').trim())
    const seen = new Set()
    return (faqCategories || []).filter(c => {
      const t = String(c?.title || '').trim()
      if (!t || isTest(t) || seen.has(t.toLowerCase())) return false
      seen.add(t.toLowerCase())
      return true
    })
  }, [faqCategories])

  const orgFaqs = useMemo(() => (faqs || []).filter(f => !isTestOnlyFaq(f)), [faqs])

  const allFaqs = useMemo(() => {
    return orgFaqs.length > 0 ? [...orgFaqs, ...BUILTIN_GUIDES] : BUILTIN_GUIDES
  }, [orgFaqs])

  const filteredFaqs = useMemo(() => {
    const q = query.trim().toLowerCase()
    return allFaqs.filter(faq => {
      const matchCat = !selectedCategory
        || String(faq.category?.id) === selectedCategory
        || String(faq.category?.title || '').toLowerCase() === selectedCategory.toLowerCase()
      const matchQ = !q || `${faq.question || ''} ${faq.answer || ''} ${faq.category?.title || ''}`.toLowerCase().includes(q)
      return matchCat && matchQ
    }).slice(0, 10)
  }, [allFaqs, query, selectedCategory])

  const recentTickets = useMemo(() => {
    const q = query.trim().toLowerCase()
    return (tickets || []).filter(t => {
      if (!q) return true
      return `${t.id || ''} ${t.title || t.subject || ''} ${t.status || ''}`.toLowerCase().includes(q)
    }).slice(0, 5)
  }, [tickets, query])

  const openTicketCount = useMemo(
    () => (tickets || []).filter(t => !['CLOSED', 'RESOLVED'].includes(String(t.status || '').toUpperCase())).length,
    [tickets]
  )

  const channelCards = useMemo(() => {
    const base = [
      {
        title: 'Organisation Helpdesk',
        description: 'Raise internal tickets with your HR or IT team for leave, attendance, payroll, or workplace requests.',
        icon: Building2,
        to: '/helpdesk',
        action: 'Open Helpdesk',
        meta: `${openTicketCount} open`,
        tone: 'bg-[#EFF6FF] text-[#2563EB] ring-[#DBEAFE]',
      },
      {
        title: 'Knowledge Base & FAQs',
        description: 'Browse verified answers, HR policies, and step-by-step guides published by your organisation.',
        icon: BookOpen,
        to: '/helpdesk/faq',
        action: 'Browse Articles',
        meta: `${allFaqs.length} articles`,
        tone: 'bg-[#ECFDF5] text-[#047857] ring-[#A7F3D0]',
      },
    ]

    if (showPlatformCard) {
      base.push({
        title: platform ? 'Platform Support Inbox' : 'Contact Grecha Support',
        description: platform
          ? 'Review and respond to organisation-level platform support requests across tenants.'
          : 'Get direct assistance with organisation setup, account access, or Grecha platform questions.',
        icon: Headphones,
        to: '/help/platform',
        action: platform ? 'Open Support Inbox' : 'Contact Support',
        meta: platform ? 'Admin queue' : 'Priority team',
        tone: 'bg-[#F0F9FF] text-[#0369A1] ring-[#BAE6FD]',
      })
    } else {
      base.push({
        title: 'Submit a New Ticket',
        description: 'Cannot find what you need in the FAQs? Log a ticket and track its progress live.',
        icon: Ticket,
        onClick: openTicketModal,
        action: 'Create Ticket',
        meta: 'Fast response',
        tone: 'bg-[#F0F9FF] text-[#0369A1] ring-[#BAE6FD]',
      })
    }
    return base
  }, [allFaqs.length, openTicketCount, openTicketModal, platform, showPlatformCard])

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {/* ── Clean Executive Support Header + Search Banner ─────────────── */}
      <section className="relative overflow-hidden rounded-2xl border border-[#DBEAFE] bg-gradient-to-br from-[#EFF6FF] via-white to-[#F8FAFC] p-6 shadow-[0_1px_3px_rgba(15,23,42,0.04)] sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#DBEAFE]/70 pb-5">
          <div>
            <div className="mb-2 inline-flex items-center gap-1.5 rounded-full border border-[#BFDBFE] bg-white px-3 py-1 text-xs font-medium text-[#1D4ED8] shadow-2xs">
              <LifeBuoy className="h-3.5 w-3.5 text-[#2563EB]" strokeWidth={1.85} />
              <span>GrechaHR Help Center</span>
            </div>
            <h1 className="text-[22px] font-bold tracking-[-0.02em] text-[#0F172A] sm:text-[26px]">
              How can we help you today?
            </h1>
            <p className="mt-1 text-[13.5px] text-[#64748B]">
              Search verified guides, check recent tickets, or raise a new support ticket.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <Link
              to="/helpdesk"
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2 text-xs font-semibold text-[#334155] transition hover:border-[#94A3B8] hover:bg-[#F8FAFC]"
            >
              <Ticket className="h-3.5 w-3.5 text-[#2563EB]" strokeWidth={2} />
              <span>My Tickets ({openTicketCount} open)</span>
            </Link>
            <Button onClick={openTicketModal}>
              <Plus className="h-4 w-4" strokeWidth={2.2} />
              <span>Create Ticket</span>
            </Button>
          </div>
        </div>

        <div className="mt-5">
          {/* Search bar */}
          <div className="relative max-w-2xl">
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#94A3B8]"
              strokeWidth={1.85}
            />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search articles, policies, leave, KPIs, payroll, or ticket #..."
              aria-label="Search help center"
              className="h-11 w-full rounded-xl border border-[#CBD5E1] bg-white pl-10 pr-10 text-[14px] text-[#0F172A] shadow-xs placeholder:text-[#94A3B8] transition-all duration-150 hover:border-[#93C5FD] focus:border-[#2563EB] focus:outline-none focus:ring-4 focus:ring-[#2563EB]/12"
            />
            {query && (
              <button
                type="button"
                onClick={clearSearch}
                aria-label="Clear search"
                className="absolute right-3 top-1/2 -translate-y-1/2 rounded-md p-1 text-[#94A3B8] transition-colors hover:bg-[#F1F5F9] hover:text-[#475569]"
              >
                <X className="h-4 w-4" strokeWidth={2} />
              </button>
            )}
          </div>

          {/* Topic quick-filter chips */}
          <div className="mt-3.5 flex flex-wrap items-center gap-1.5">
            {cleanCategories.length > 0 ? (
              <>
                <button
                  type="button"
                  onClick={() => setSelectedCategory('')}
                  className={`rounded-full px-3 py-1 text-xs font-medium transition-all duration-150 ${
                    !selectedCategory
                      ? 'bg-[#2563EB] text-white shadow-2xs'
                      : 'border border-[#E2E8F0] bg-white text-[#475569] hover:border-[#BFDBFE] hover:text-[#2563EB]'
                  }`}
                >
                  All Topics
                </button>
                {cleanCategories.slice(0, 6).map(cat => {
                  const active = selectedCategory === String(cat.id)
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setSelectedCategory(active ? '' : String(cat.id))}
                      className={`rounded-full px-3 py-1 text-xs font-medium transition-all duration-150 ${
                        active
                          ? 'bg-[#2563EB] text-white shadow-2xs'
                          : 'border border-[#E2E8F0] bg-white text-[#475569] hover:border-[#BFDBFE] hover:text-[#2563EB]'
                      }`}
                    >
                      {cat.title}
                    </button>
                  )
                })}
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => setSelectedCategory('')}
                  className={`rounded-full px-3 py-1 text-xs font-medium transition-all duration-150 ${
                    !selectedCategory
                      ? 'bg-[#2563EB] text-white shadow-2xs'
                      : 'border border-[#E2E8F0] bg-white text-[#475569] hover:border-[#BFDBFE] hover:text-[#2563EB]'
                  }`}
                >
                  All Topics
                </button>
                {QUICK_TOPICS.map(topic => {
                  const active = selectedCategory === topic
                  return (
                    <button
                      key={topic}
                      type="button"
                      onClick={() => setSelectedCategory(active ? '' : topic)}
                      className={`rounded-full px-3 py-1 text-xs font-medium transition-all duration-150 ${
                        active
                          ? 'bg-[#2563EB] text-white shadow-2xs'
                          : 'border border-[#E2E8F0] bg-white text-[#475569] hover:border-[#BFDBFE] hover:bg-[#EFF6FF] hover:text-[#2563EB]'
                      }`}
                    >
                      {topic}
                    </button>
                  )
                })}
              </>
            )}
          </div>
        </div>
      </section>

      {/* ── 3 Clean Support Channel Cards ─────────────────────────────── */}
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {channelCards.map(({ title, description, icon: Icon, to, onClick, action, meta, tone }) => {
          const cardBody = (
            <article className="group flex h-full flex-col rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-all duration-200 hover:-translate-y-0.5 hover:border-[#93C5FD] hover:shadow-[0_6px_18px_rgba(37,99,235,0.08)]">
              <div className="mb-4 flex items-center justify-between gap-2">
                <div className={`flex h-10 w-10 items-center justify-center rounded-xl ring-1 ${tone}`}>
                  <Icon className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
                </div>
                <span className="rounded-full bg-[#F8FAFC] px-2.5 py-0.5 text-[11px] font-medium text-[#64748B] ring-1 ring-[#E2E8F0]">
                  {meta}
                </span>
              </div>
              <h2 className="text-[15.5px] font-semibold text-[#0F172A]">{title}</h2>
              <p className="mb-5 mt-1.5 flex-1 text-[13px] leading-relaxed text-[#64748B]">{description}</p>
              <span className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#2563EB] transition-colors group-hover:text-[#1D4ED8]">
                <span>{action}</span>
                <ArrowRight className="h-4 w-4 transition-transform duration-150 group-hover:translate-x-0.5" strokeWidth={2} />
              </span>
            </article>
          )

          return to ? (
            <Link key={title} to={to} className="block focus:outline-none">
              {cardBody}
            </Link>
          ) : (
            <button key={title} type="button" onClick={onClick} className="block w-full text-left focus:outline-none">
              {cardBody}
            </button>
          )
        })}
      </section>

      {/* ── 2-Column Workspace: Popular FAQs + My Recent Tickets ─────── */}
      <section className="grid gap-5 lg:grid-cols-12">
        {/* Popular FAQs Accordion */}
        <div className="rounded-xl border border-[#E2E8F0] bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)] lg:col-span-7">
          <div className="flex items-center justify-between border-b border-[#E2E8F0] px-5 py-4">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#EFF6FF] text-[#2563EB]">
                <BookOpen className="h-4 w-4" strokeWidth={1.75} />
              </div>
              <div>
                <h2 className="text-[15px] font-semibold text-[#0F172A]">Popular Articles & FAQs</h2>
                <p className="text-xs text-[#64748B]">Instant answers to common workplace questions</p>
              </div>
            </div>
            <Link
              to="/helpdesk/faq"
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#2563EB] hover:text-[#1D4ED8]"
            >
              <span>View all</span>
              <ArrowRight className="h-3.5 w-3.5" strokeWidth={2} />
            </Link>
          </div>

          <div className="divide-y divide-[#F1F5F9]">
            {filteredFaqs.length === 0 ? (
              <div className="px-5 py-10 text-center">
                <p className="text-[13.5px] font-medium text-[#334155]">
                  {query || selectedCategory ? 'No matching FAQ articles found' : 'No FAQ articles published yet'}
                </p>
                <p className="mt-1 text-xs text-[#64748B]">
                  {query || selectedCategory
                    ? 'Try a different keyword or clear your topic filter.'
                    : 'Your organisation can publish HR guides in the FAQs section.'}
                </p>
                {(query || selectedCategory) && (
                  <Button variant="secondary" size="sm" className="mt-3" onClick={clearSearch}>
                    Reset search
                  </Button>
                )}
              </div>
            ) : (
              filteredFaqs.map(faq => {
                const isOpen = openFaqId === faq.id
                return (
                  <div key={faq.id} className="transition-colors hover:bg-[#F8FAFC]/60">
                    <button
                      type="button"
                      onClick={() => toggleFaq(faq.id)}
                      aria-expanded={isOpen}
                      className="flex w-full items-start justify-between gap-3 px-5 py-3.5 text-left"
                    >
                      <div className="min-w-0 flex-1">
                        <span className="block text-[13.5px] font-medium text-[#0F172A]">
                          {faq.question}
                        </span>
                        {faq.category?.title && (
                          <span className="mt-1 inline-block rounded bg-[#EFF6FF] px-2 py-0.5 text-[10.5px] font-medium text-[#1D4ED8]">
                            {faq.category.title}
                          </span>
                        )}
                      </div>
                      <ChevronDown
                        className={`mt-0.5 h-4 w-4 shrink-0 text-[#94A3B8] transition-transform duration-200 ${
                          isOpen ? 'rotate-180 text-[#2563EB]' : ''
                        }`}
                        strokeWidth={2}
                      />
                    </button>
                    <div
                      className={`grid transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                        isOpen ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
                      }`}
                    >
                      <div className="overflow-hidden">
                        <div className="px-5 pb-4 pt-0.5 text-[13px] leading-relaxed text-[#475569] whitespace-pre-wrap">
                          {faq.answer || 'No details provided.'}
                        </div>
                      </div>
                    </div>
                  </div>
                )
              })
            )}
          </div>
        </div>

        {/* My Recent Tickets Panel */}
        <div className="flex flex-col rounded-xl border border-[#E2E8F0] bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)] lg:col-span-5">
          <div className="flex items-center justify-between gap-2 border-b border-[#E2E8F0] px-5 py-4">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#EFF6FF] text-[#2563EB]">
                <Ticket className="h-4 w-4" strokeWidth={1.75} />
              </div>
              <div>
                <h2 className="text-[15px] font-semibold text-[#0F172A]">Recent Tickets</h2>
                <p className="text-xs text-[#64748B]">Track your latest support requests</p>
              </div>
            </div>
            <Button size="sm" onClick={openTicketModal}>
              <Plus className="h-3.5 w-3.5" strokeWidth={2.2} />
              <span>New Ticket</span>
            </Button>
          </div>

          <div className="flex-1 divide-y divide-[#F1F5F9]">
            {recentTickets.length === 0 ? (
              <div className="flex flex-col items-center justify-center px-5 py-10 text-center">
                <div className="mb-2.5 flex h-10 w-10 items-center justify-center rounded-full bg-[#ECFDF5] text-[#047857]">
                  <CheckCircle2 className="h-5 w-5" strokeWidth={1.75} />
                </div>
                <p className="text-[13.5px] font-medium text-[#0F172A]">No recent tickets</p>
                <p className="mt-1 text-xs text-[#64748B]">
                  Need assistance from HR or IT? Submit a ticket anytime.
                </p>
                <Button variant="secondary" size="sm" className="mt-3.5" onClick={openTicketModal}>
                  Raise a Ticket
                </Button>
              </div>
            ) : (
              recentTickets.map(ticket => (
                <button
                  key={ticket.id}
                  type="button"
                  onClick={() => navigate(`/helpdesk/${ticket.id}`)}
                  className="flex w-full items-start justify-between gap-3 px-5 py-3.5 text-left transition-colors duration-150 hover:bg-[#F8FAFC]"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[11px] font-semibold text-[#2563EB]">#{ticket.id}</span>
                      <span className="truncate text-[13.5px] font-medium text-[#0F172A]">
                        {ticket.title || ticket.subject || 'Untitled ticket'}
                      </span>
                    </div>
                    <div className="mt-1 flex items-center gap-2 text-[11.5px] text-[#64748B]">
                      <Clock className="h-3 w-3" strokeWidth={1.75} />
                      <span>{formatDate(ticket.createdAt)}</span>
                      {ticket.priority && (
                        <>
                          <span>·</span>
                          <span className="uppercase">{ticket.priority}</span>
                        </>
                      )}
                    </div>
                  </div>
                  <Badge
                    label={ticket.status || 'OPEN'}
                    variant={STATUS_COLORS[ticket.status?.toLowerCase()] || 'warning'}
                  />
                </button>
              ))
            )}
          </div>

          <div className="border-t border-[#F1F5F9] bg-[#F8FAFC] px-5 py-3 rounded-b-xl">
            <Link
              to="/helpdesk"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#2563EB] hover:text-[#1D4ED8]"
            >
              <span>View all helpdesk tickets</span>
              <ArrowRight className="h-3.5 w-3.5" strokeWidth={2} />
            </Link>
          </div>
        </div>
      </section>

      {/* ── Quick Create Ticket Modal (auto-closes on API success) ────── */}
      <Modal
        open={ticketModalOpen}
        onClose={closeTicketModal}
        title="New Support Ticket"
        subtitle="Describe your issue and our support team will respond shortly."
        size="lg"
        loading={savingTicket}
        footer={
          <div className="flex justify-end gap-2.5">
            <Button type="button" variant="secondary" onClick={closeTicketModal} disabled={savingTicket}>
              Cancel
            </Button>
            <Button type="submit" form="help-center-ticket-form" loading={savingTicket}>
              Submit Ticket
            </Button>
          </div>
        }
      >
        <form id="help-center-ticket-form" onSubmit={handleSubmit(onSubmitTicket)} className="space-y-4">
          {ticketError && (
            <div role="alert" className="flex items-start gap-2 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2.5 text-[13px] text-[#B91C1C]">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={2} />
              <span>{ticketError}</span>
            </div>
          )}
          <Input
            label="Subject"
            placeholder="Brief summary of your question or issue"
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
              placeholder="Include relevant dates, module names, or error messages. Avoid sharing passwords."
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
