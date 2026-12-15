import { useEffect, useId, useState } from 'react'
import { Link, NavLink, useSearchParams } from 'react-router-dom'
import {
  ArrowDownTrayIcon,
  ArrowsPointingOutIcon,
  XMarkIcon,
} from '@heroicons/react/24/outline'
import {
  ArrowLeft,
  Award,
  CheckSquare,
  FileText,
  Target,
  UserCheck,
} from 'lucide-react'
import api from '../../services/api'
import { API_BASE_URL } from '../../config/constants'
import Spinner from '../../components/common/Spinner'
import { jobDescriptionTabs, kpiTabs, performanceLink } from './performance-workspace'

export const base = '/smart-performance'

export const jdFields = [
  ['purpose', 'Role purpose'],
  ['reportingTo', 'Reporting to'],
  ['responsibleFor', 'Responsible for'],
  ['responsibilities', 'Roles & responsibilities'],
  ['qualifications', 'Qualifications & education'],
  ['experience', 'Experience'],
  ['skills', 'Skills & competencies'],
  ['workConditions', 'Work conditions'],
  ['successMeasures', 'Role outcomes & success measures'],
]

export const control =
  'w-full min-w-0 rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-2 text-xs font-medium text-[#0F172A] placeholder:text-[#94A3B8] transition-colors focus:border-[#2563EB] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]/15 disabled:bg-[#F1F5F9]'

export const panel =
  'min-w-0 rounded-2xl border border-[#E2E8F0] bg-white/95 shadow-[0_1px_3px_rgba(15,23,42,0.04)] backdrop-blur-sm'

const TAB_ICONS = {
  '/performance/library': FileText,
  '/performance/assignments': UserCheck,
  '/performance/kpis': Target,
  '/performance/approvals': CheckSquare,
  '/performance/reviews': Award,
}

export function PerformanceAvatar({ name = '', photoPath = '', large = false }) {
  const [failed, setFailed] = useState(false)
  useEffect(() => { setFailed(false) }, [photoPath])
  const origin = API_BASE_URL.replace(/\/api\/?$/, '')
  const source = /^https?:\/\//i.test(photoPath)
    ? photoPath
    : photoPath
      ? `${origin}${photoPath.startsWith('/media/') ? photoPath : `/media/${photoPath.replace(/^\/+/, '')}`}`
      : ''
  const size = large ? 'size-12 text-base' : 'size-9 text-xs'
  const initials = name.trim().split(/\s+/).filter(Boolean).slice(0, 2).map(word => word[0]).join('').toUpperCase()
  return source && !failed
    ? <img src={source} alt={`${name} profile`} className={`${size} shrink-0 rounded-full bg-white object-cover ring-1 ring-[#E2E8F0]`} onError={() => setFailed(true)} referrerPolicy="no-referrer" />
    : <span aria-label={`${name} initials`} className={`${size} grid shrink-0 place-items-center rounded-full bg-[#EFF6FF] font-bold text-[#1D4ED8] ring-1 ring-[#DBEAFE]`}>{initials || '—'}</span>
}

export const latest = track => track?.versions?.at(-1)
export const apiError = (error, fallback = 'Could not load Performance. Try again.') =>
  error?.response?.data?.message || error?.response?.data?.detail || fallback

export function usePerformance(path) {
  const [result, setResult] = useState(null)
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    if (!path) return
    const controller = new AbortController()
    api.get(base + path, { signal: controller.signal }).then(({ data }) => {
      if (!controller.signal.aborted) setResult({ path, data })
    }).catch(error => {
      if (!controller.signal.aborted) setResult({ path, error: apiError(error) })
    })
    return () => controller.abort()
  }, [path, attempt])
  return {
    data: result?.path === path ? result.data : null,
    error: result?.path === path ? result.error : null,
    loading: Boolean(path) && result?.path !== path,
    retry: () => { setResult(null); setAttempt(n => n + 1) },
    setData: data => setResult({ path, data }),
  }
}

export function PerformanceSectionTabs({ tabs = [], label = 'Section', inline = false }) {
  const [params] = useSearchParams()
  if (tabs.length < 2) return null
  const viewAs = params.get('viewAs') || 'HR'
  return (
    <nav
      aria-label={label}
      className={`inline-flex flex-wrap items-center rounded-xl border border-[#E2E8F0] bg-white p-1 shadow-2xs ${inline ? '' : 'mb-5'}`}
    >
      {tabs.map(([tabLabel, to]) => {
        const Icon = TAB_ICONS[to]
        return (
          <NavLink
            end={to !== '/performance/library'}
            key={to}
            to={`${to}${viewAs === 'HR' ? '' : `?viewAs=${viewAs}`}`}
            className={({ isActive }) =>
              `inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-all ${
                isActive
                  ? 'bg-[#2563EB] text-white shadow-xs'
                  : 'text-[#475569] hover:bg-[#F8FAFC] hover:text-[#0F172A]'
              }`
            }
          >
            {Icon && <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
            <span>{tabLabel}</span>
          </NavLink>
        )
      })}
    </nav>
  )
}

export function JobDescriptionsTabs({ editor, inline = false }) {
  return <PerformanceSectionTabs label="Job Descriptions" tabs={jobDescriptionTabs(editor)} inline={inline} />
}

export function KpisTabs({ editor, inline = false }) {
  return <PerformanceSectionTabs label="KPIs" tabs={kpiTabs(editor)} inline={inline} />
}

export function PerformanceNav() {
  return null
}

export function LoadState({ loading, error, retry }) {
  if (loading) {
    return (
      <div role="status" aria-label="Loading Performance" className="flex items-center justify-center gap-2 py-14 text-sm text-[#64748B]">
        <Spinner />
        <span>Loading performance workspace…</span>
      </div>
    )
  }
  if (!error) return null
  if (error.toLowerCase().includes('please select a company')) {
    return (
      <div role="alert" className="mb-4 rounded-2xl border border-[#BFDBFE] bg-[#EFF6FF] p-5 text-[#1E3A8A] sm:p-6">
        <h2 className="text-base font-semibold">Select a company to continue</h2>
        <p className="mt-1 max-w-3xl text-xs leading-5 text-[#1E40AF]">
          Choose a company from the selector in the top bar to manage job descriptions, KPIs, and performance reviews.
        </p>
        {retry && (
          <button
            type="button"
            onClick={retry}
            className="mt-3 rounded-xl bg-white px-3.5 py-2 text-xs font-semibold text-[#1D4ED8] ring-1 ring-[#BFDBFE] hover:bg-[#DBEAFE]"
          >
            Try again
          </button>
        )}
      </div>
    )
  }
  return (
    <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs font-medium text-rose-800">
      {error}
      {retry && <button type="button" onClick={retry} className="ml-2 font-semibold underline">Retry</button>}
    </div>
  )
}

export function ExpandableTextarea({ label, value = '', onChange, rows = 4, maxLength = 3000, hint, placeholder, className = '', required = false }) {
  const id = useId()
  const titleId = `${id}-title`
  const [expanded, setExpanded] = useState(false)
  const current = value ?? ''
  const textareaClasses = `${control} min-h-28 resize-y text-sm leading-6 ${className}`

  useEffect(() => {
    if (!expanded) return undefined
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const closeOnEscape = event => { if (event.key === 'Escape') setExpanded(false) }
    window.addEventListener('keydown', closeOnEscape)
    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', closeOnEscape)
    }
  }, [expanded])

  return (
    <div className="min-w-0">
      <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
        <label htmlFor={id} className="text-xs font-semibold text-[#334155]">
          {label}
          {required && !String(label).includes('*') && <span className="text-rose-600"> *</span>}
        </label>
        <button
          type="button"
          onClick={() => setExpanded(true)}
          className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-[#2563EB] hover:bg-[#EFF6FF] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30"
        >
          <ArrowsPointingOutIcon className="size-3.5" aria-hidden="true" /> Expand editor
        </button>
      </div>
      <textarea
        id={id}
        rows={rows}
        className={textareaClasses}
        maxLength={maxLength}
        value={current}
        required={required}
        placeholder={placeholder}
        onChange={event => onChange(event.target.value)}
      />
      <div className="mt-1 flex flex-wrap justify-between gap-1 text-[11.5px] text-[#64748B]">
        <span>{hint || 'Use clear, specific language.'}</span>
        <span className="tabular-nums">{current.length}/{maxLength}</span>
      </div>
      {expanded && (
        <div
          className="fixed inset-0 z-[80] bg-slate-950/50 p-2 backdrop-blur-xs sm:p-5"
          onMouseDown={event => { if (event.target === event.currentTarget) setExpanded(false) }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            className="mx-auto flex h-full max-w-6xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
          >
            <header className="flex items-start justify-between gap-4 border-b border-[#E2E8F0] px-4 py-4 sm:px-6">
              <div className="min-w-0">
                <h2 id={titleId} className="font-semibold text-[#0F172A]">{label}</h2>
                <p className="mt-1 text-xs text-[#64748B]">{hint || 'Use clear, specific language.'}</p>
              </div>
              <button
                type="button"
                aria-label="Close expanded editor"
                onClick={() => setExpanded(false)}
                className="rounded-lg p-2 text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30"
              >
                <XMarkIcon className="size-5" />
              </button>
            </header>
            <div className="flex min-h-0 flex-1 flex-col p-3 sm:p-5">
              <textarea
                autoFocus
                rows={1}
                className={`${control} min-h-0 flex-1 resize-none text-sm leading-7`}
                maxLength={maxLength}
                value={current}
                required={required}
                placeholder={placeholder}
                onChange={event => onChange(event.target.value)}
                aria-label={label}
              />
              <div className="flex items-center justify-between gap-2 pt-3 text-xs text-[#64748B]">
                <span>Changes are kept in this draft.</span>
                <span className="tabular-nums">{current.length}/{maxLength}</span>
              </div>
            </div>
            <footer className="flex justify-end border-t border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3 sm:px-6">
              <button
                type="button"
                onClick={() => setExpanded(false)}
                className="rounded-xl bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1D4ED8] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/40"
              >
                Done
              </button>
            </footer>
          </section>
        </div>
      )}
    </div>
  )
}

const NAMED_TONES = {
  emerald: 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200',
  blue: 'bg-[#EFF6FF] text-[#1D4ED8] ring-1 ring-[#BFDBFE]',
  amber: 'bg-amber-50 text-amber-800 ring-1 ring-amber-200',
  rose: 'bg-rose-50 text-rose-700 ring-1 ring-rose-200',
  slate: 'bg-[#F1F5F9] text-[#475569] ring-1 ring-[#E2E8F0]',
}

export function Status({ value, label: labelOverride, tone }) {
  const tones = {
    PUBLISHED: 'bg-[#EFF6FF] text-[#1D4ED8] ring-1 ring-[#BFDBFE]',
    ACKNOWLEDGED: 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200',
    APPROVED: 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200',
    SUBMITTED: 'bg-amber-50 text-amber-800 ring-1 ring-amber-200',
    DRAFT: 'bg-amber-50 text-amber-800 ring-1 ring-amber-200',
    CHANGES_REQUESTED: 'bg-rose-50 text-rose-700 ring-1 ring-rose-200',
    RELEASED: 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200',
    READY: 'bg-[#EFF6FF] text-[#1D4ED8] ring-1 ring-[#BFDBFE]',
    NOT_STARTED: 'bg-[#F1F5F9] text-[#475569] ring-1 ring-[#E2E8F0]',
    ON_TRACK: 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200',
    AT_RISK: 'bg-amber-50 text-amber-800 ring-1 ring-amber-200',
    COMPLETED: 'bg-emerald-600 text-white ring-1 ring-emerald-600',
    NOT_COMPLETED: 'bg-rose-50 text-rose-700 ring-1 ring-rose-200',
    BLOCKED: 'bg-rose-50 text-rose-700 ring-1 ring-rose-200',
    OFF_TRACK: 'bg-rose-50 text-rose-700 ring-1 ring-rose-200',
  }
  const labels = {
    NOT_ASSIGNED: 'Not assigned',
    NOT_STARTED: 'Not started',
    NOT_UPDATED: 'Not started',
    NOT_RELEASED: 'Not released',
    CHANGES_REQUESTED: 'Changes requested',
    ON_TRACK: 'On track',
    COMPLETED: 'Completed',
    AT_RISK: 'At risk',
    NOT_COMPLETED: 'Not completed',
    BLOCKED: 'Blocked',
    OFF_TRACK: 'Off track',
    APPROVED: 'Targets agreed',
    RELEASED: 'Review approved',
  }
  const rawLabel = labelOverride || labels[value] || (value ? value.replace(/_/g, ' ').replace(/^\w/, c => c.toUpperCase()).replace(/\B\w+/g, s => s.toLowerCase()) : 'Not assigned')
  const label = value === 'COMPLETED' && !String(rawLabel).startsWith('✓') ? `✓ ${rawLabel}` : rawLabel
  const toneClass = value === 'COMPLETED'
    ? tones.COMPLETED
    : ((tone && NAMED_TONES[tone]) || tones[value] || NAMED_TONES.slate)
  return (
    <span className={`inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold ${toneClass}`}>
      {label}
    </span>
  )
}

export const dayText = value => value
  ? new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Dubai' })
      .format(new Date(value.length === 10 ? value + 'T12:00:00+04:00' : value))
  : '—'

export function Field({ label, children, className = '' }) {
  return (
    <label className={`block min-w-0 text-xs font-semibold text-[#475569] ${className}`}>
      <span className="mb-1.5 block">{label}</span>
      {children}
    </label>
  )
}

export function Empty({ children }) {
  return <p className="px-6 py-12 text-center text-sm text-[#64748B]">{children}</p>
}

export function Download({ path, filename, children, className = '' }) {
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  async function download() {
    setLoading(true)
    setError('')
    try {
      const response = await api.get(base + path, { responseType: 'blob' })
      const disposition = response.headers?.['content-disposition'] || ''
      const match = disposition.match(/filename\*?=(?:UTF-8''|")?([^";\r\n]+)"?/i)
      const resolvedName = match?.[1] ? decodeURIComponent(match[1].replace(/"/g, '').trim()) : filename
      const url = URL.createObjectURL(response.data)
      const link = document.createElement('a')
      link.href = url
      link.download = resolvedName || filename
      link.click()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch {
      setError('Download failed. Try again.')
    } finally {
      setLoading(false)
    }
  }
  return (
    <div className="inline-flex flex-col">
      <button
        type="button"
        disabled={loading}
        onClick={download}
        className={`inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2 text-xs font-semibold text-[#334155] shadow-2xs transition-colors hover:border-[#93C5FD] hover:bg-[#EFF6FF] hover:text-[#1D4ED8] disabled:opacity-60 ${className}`}
      >
        <ArrowDownTrayIcon className="size-3.5 shrink-0" aria-hidden="true" />
        <span>{loading ? 'Downloading…' : children}</span>
      </button>
      {error && <p role="alert" className="mt-1 text-xs text-rose-700">{error}</p>}
    </div>
  )
}

export function BackToPerformance({ to = '/performance', label = 'Overview' }) {
  const [params] = useSearchParams()
  return (
    <Link
      to={performanceLink(to, params.get('viewAs') || 'HR')}
      className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1 text-[11.5px] font-semibold text-[#475569] shadow-2xs transition-colors hover:border-[#93C5FD] hover:bg-[#EFF6FF] hover:text-[#1D4ED8]"
    >
      <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
      <span>{label}</span>
    </Link>
  )
}
