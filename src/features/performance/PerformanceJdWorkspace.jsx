import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, Navigate, useSearchParams } from 'react-router-dom'
import {
  FileText,
  CheckCircle2,
  Clock,
  FilePlus2,
  Search,
  RefreshCw,
  Plus,
  Users,
  ArrowRight,
  History,
  Eye,
  Pencil,
  Mail,
} from 'lucide-react'
import Button from '../../components/common/Button'
import Modal from '../../components/common/Modal'
import api from '../../services/api'
import { JDView, MasterJdDrawer } from './SmartPerformanceLibrary'
import {
  apiError,
  BackToPerformance,
  base,
  control,
  dayText,
  Download,
  Field,
  jdFields,
  JobDescriptionsTabs,
  LoadState,
  panel,
  PerformanceAvatar,
  Status,
  usePerformance,
} from './SmartPerformanceUi'
import {
  performanceLink,
  performanceMasterRoles,
  performancePeople,
  publishedJd,
  versionDifference,
} from './performance-workspace'

function useWorkspace(assignment = false) {
  const overview = usePerformance('/overview')
  const library = usePerformance(overview.data?.editor ? '/library' : null)
  const [params] = useSearchParams()
  const view = params.get('viewAs') || 'HR'
  const canManage = Boolean((assignment ? overview.data?.editor : overview.data?.hr) && view === 'HR')
  const employees = performancePeople(overview.data?.employees, overview.data?.hr ? view : 'HR', overview.data?.selfId)
  const canReadDrafts = overview.data?.hr === true && view === 'HR'
  const roles = performanceMasterRoles(
    library.data?.roles,
    overview.data?.hr,
    overview.data?.hr ? view : 'HR',
    employees.map(e => e.roleId),
  )
  return {
    library,
    overview,
    params,
    view,
    canManage,
    canReadDrafts,
    roles,
    employees,
    link: (path, values) => performanceLink(path, view, values),
  }
}

function JdHeader({ workspace, title, subtitle, actions, backTo = '/performance', backLabel = 'Overview' }) {
  return (
    <>
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <BackToPerformance to={backTo} label={backLabel} />
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#2563EB]">
              Performance / Job Descriptions
            </p>
          </div>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-[#0F172A] sm:text-[26px]">
            {title}
          </h1>
          <p className="mt-1 text-xs text-[#64748B]">{subtitle}</p>
        </div>

        {actions && (
          <div className="flex flex-wrap items-center gap-2">
            {actions}
          </div>
        )}
      </header>
      <LoadState {...workspace.library} />
      <LoadState {...workspace.overview} />
      {workspace.overview.data?.hr && workspace.view !== 'HR' && (
        <p role="status" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-900">
          Read-only {workspace.view.toLowerCase()} preview.
        </p>
      )}
    </>
  )
}

const secondaryBtn =
  'inline-flex items-center gap-1 rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#334155] transition-colors hover:border-[#93C5FD] hover:bg-[#EFF6FF] hover:text-[#1D4ED8]'

export function PerformanceJdLibrary() {
  const w = useWorkspace()
  const [query, setQuery] = useState('')
  const [department, setDepartment] = useState('')
  const [status, setStatus] = useState('')
  const [drawerState, setDrawerState] = useState({ open: false, positionId: '' })

  const openDrawer = useCallback((positionId = '') => setDrawerState({ open: true, positionId }), [])
  const closeDrawer = useCallback(() => setDrawerState(prev => ({ ...prev, open: false })), [])
  const handleDrawerSaved = useCallback(() => {
    w.library.retry()
    w.overview.retry()
  }, [w.library, w.overview])

  if (w.overview.data && !w.overview.data.editor && w.overview.data.selfId) {
    return <Navigate replace to={`/performance/employees/${w.overview.data.selfId}?tab=jd`} />
  }

  const depts = [...new Set(w.roles.map(r => r.department).filter(Boolean))].sort()
  const readyCount = w.roles.filter(r => publishedJd(r)).length
  const draftCount = w.roles.filter(r => r.document?.draft).length
  const missingCount = w.roles.filter(r => !publishedJd(r) && !r.document?.draft).length

  const visible = w.roles.filter(r =>
    (!query || `${r.name} ${r.department}`.toLowerCase().includes(query.toLowerCase())) &&
    (!department || r.department === department) &&
    (!status || (
      status === 'published'
        ? Boolean(publishedJd(r))
        : status === 'draft'
          ? Boolean(r.document?.draft)
          : !publishedJd(r) && !r.document?.draft
    )),
  )

  const kpiCards = [
    {
      key: 'published',
      label: 'Ready to Use',
      value: readyCount,
      hint: 'Published master JDs',
      Icon: CheckCircle2,
      iconBg: 'bg-emerald-50 text-emerald-600',
      activeRing: 'border-emerald-400 bg-emerald-50/40 ring-2 ring-emerald-200',
    },
    {
      key: 'draft',
      label: 'Drafts in Progress',
      value: draftCount,
      hint: 'Saved drafts awaiting publish',
      Icon: Clock,
      iconBg: 'bg-amber-50 text-amber-600',
      activeRing: 'border-amber-400 bg-amber-50/40 ring-2 ring-amber-200',
    },
    {
      key: 'missing',
      label: 'Positions Without JD',
      value: missingCount,
      hint: 'Click Create JD to set up',
      Icon: FilePlus2,
      iconBg: 'bg-[#EFF6FF] text-[#2563EB]',
      activeRing: 'border-[#60A5FA] bg-[#EFF6FF]/40 ring-2 ring-[#BFDBFE]',
    },
  ]

  return (
    <div className="mx-auto max-w-[1440px] space-y-5">
      <JdHeader
        workspace={w}
        title="Job Descriptions"
        subtitle="Create reusable master JDs by job position, export clean PDFs, and assign them to employees."
        actions={
          w.canManage && (
            <Button type="button" onClick={() => openDrawer('')}>
              <Plus className="mr-1.5 h-4 w-4" />
              Create Master JD
            </Button>
          )
        }
      />

      {/* 3 Clickable Glassmorphic Summary Cards */}
      <section className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
        {kpiCards.map(({ key, label, value, hint, Icon, iconBg, activeRing }) => {
          const active = status === key
          return (
            <button
              key={key}
              type="button"
              onClick={() => setStatus(prev => (prev === key ? '' : key))}
              className={`${panel} flex flex-col justify-between p-4 text-left transition-all hover:-translate-y-0.5 hover:border-[#93C5FD] hover:shadow-[0_6px_18px_rgba(37,99,235,0.08)] ${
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

      {/* Unified JD Library Table Card — matching /documents/hub */}
      <section className={`${panel} overflow-hidden`}>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#F1F5F9] px-5 py-4">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#94A3B8]" />
              <input
                value={query}
                onChange={e => setQuery(e.target.value)}
                placeholder="Search position or department…"
                className="w-full rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] py-2 pl-9 pr-3 text-xs font-medium text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#2563EB] focus:bg-white focus:outline-none"
              />
            </div>
            <select
              value={department}
              onChange={e => setDepartment(e.target.value)}
              aria-label="Filter by department"
              className="rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-semibold text-[#334155] focus:border-[#2563EB] focus:outline-none"
            >
              <option value="">All departments</option>
              {depts.map(d => <option key={d} value={d}>{d}</option>)}
            </select>
            {(query || department || status) && (
              <button
                type="button"
                onClick={() => { setQuery(''); setDepartment(''); setStatus('') }}
                className="rounded-full bg-[#EFF6FF] px-3 py-1 text-xs font-semibold text-[#1D4ED8] hover:bg-[#DBEAFE]"
              >
                Clear filter
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={handleDrawerSaved}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-semibold text-[#334155] hover:border-[#93C5FD] hover:text-[#1D4ED8]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${w.library.loading ? 'animate-spin text-[#2563EB]' : ''}`} />
            Refresh
          </button>
        </div>

        {w.library.data && visible.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#EFF6FF] text-[#2563EB]">
              <FileText className="h-6 w-6" />
            </div>
            <h3 className="mt-3 text-base font-semibold text-[#0F172A]">
              {w.roles.length ? 'No matching job descriptions' : 'No job descriptions yet'}
            </h3>
            <p className="mt-1 text-xs text-[#64748B]">
              {w.roles.length
                ? 'Adjust your search or clear filters to see all positions.'
                : 'Click Create Master JD to create your first reusable job description.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full whitespace-nowrap text-left text-sm">
              <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11.5px] font-semibold uppercase tracking-wider text-[#64748B]">
                <tr>
                  <th className="px-5 py-3">Job Position</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Employees</th>
                  <th className="px-4 py-3">Last Updated</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9]">
                {visible.map(role => {
                  const version = publishedJd(role)
                  const hasDraft = Boolean(role.document?.draft)
                  const empCount = w.employees.filter(e => e.roleId === role.id).length
                  return (
                    <tr key={role.id} className="transition-colors hover:bg-[#F8FAFC]">
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-3">
                          <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                            version ? 'bg-[#EFF6FF] text-[#2563EB]' : 'bg-[#F1F5F9] text-[#64748B]'
                          }`}>
                            <FileText className="h-4 w-4" />
                          </span>
                          <div className="min-w-0">
                            <p className="font-semibold text-[#0F172A]">{role.name}</p>
                            <p className="text-xs text-[#64748B]">{role.department || 'Department not set'}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {version && <Status value="APPROVED" label="Ready to use" />}
                          {hasDraft && <Status value="DRAFT" label="Draft" />}
                          {!version && !hasDraft && <Status value="NOT_ASSIGNED" label="Not created" />}
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#F1F5F9] px-2.5 py-0.5 text-xs font-medium text-[#334155] tabular-nums">
                          <Users className="h-3 w-3 text-[#64748B]" />
                          {empCount}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-xs font-medium text-[#64748B] tabular-nums">
                        {version ? dayText(version.at) : '—'}
                      </td>
                      <td className="px-5 py-3.5">
                        <div className="flex items-center justify-end gap-1.5">
                          {(version || hasDraft) && (
                            <Link
                              className={secondaryBtn}
                              to={w.link('/performance/library/view', { position: role.id, ...(!version ? { draft: '1' } : {}) })}
                            >
                              <Eye className="h-3.5 w-3.5" />
                              View
                            </Link>
                          )}
                          {version && (
                            <Download
                              path={`/library/${encodeURIComponent(role.id)}/pdf?version=${encodeURIComponent(version.version)}`}
                              filename={`jd-${role.id}-v${version.version}.pdf`}
                              className="!rounded-lg !px-2.5 !py-1.5"
                            >
                              PDF
                            </Download>
                          )}
                          {w.canManage && role.kind !== 'LEGACY_ROLE' && (
                            <button
                              type="button"
                              className={secondaryBtn}
                              onClick={() => openDrawer(role.id)}
                            >
                              <Pencil className="h-3.5 w-3.5" />
                              {version || hasDraft ? 'Edit' : 'Create JD'}
                            </button>
                          )}
                          {version && (
                            <Link
                              className={secondaryBtn}
                              title="Version history"
                              to={w.link('/performance/library/history', { position: role.id })}
                            >
                              <History className="h-3.5 w-3.5" />
                            </Link>
                          )}
                          {w.canManage && version && role.kind !== 'LEGACY_ROLE' && (
                            <Link
                              className="inline-flex items-center gap-1 rounded-lg border border-[#BFDBFE] bg-[#EFF6FF] px-3 py-1.5 text-xs font-semibold text-[#1D4ED8] transition-colors hover:bg-[#DBEAFE]"
                              to={w.link('/performance/assignments', { position: role.id })}
                            >
                              Assign
                              <ArrowRight className="h-3.5 w-3.5" />
                            </Link>
                          )}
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

      <MasterJdDrawer open={drawerState.open} positionId={drawerState.positionId} onClose={closeDrawer} onSaved={handleDrawerSaved} />
    </div>
  )
}

export function PerformanceJdDocument() {
  const w = useWorkspace()
  const role = w.roles.find(r => r.id === w.params.get('position'))
  const [editOpen, setEditOpen] = useState(false)
  const closeEdit = useCallback(() => setEditOpen(false), [])
  const handleEditSaved = useCallback(() => {
    w.library.retry()
    w.overview.retry()
  }, [w.library, w.overview])

  const history = role?.document?.versions || []
  const current = history.at(-1)
  const draft = w.params.get('draft') === '1'
  const requested = w.params.get('version')
  const version = draft
    ? role?.document?.draft ? { version: 'Draft', fields: role.document.draft } : null
    : requested ? history.find(v => String(v.version) === requested) : current
  const [compare, setCompare] = useState(false)
  const previous = !draft && version ? history.filter(v => v.version < version.version).at(-1) : null
  const changed = versionDifference(version?.fields, previous?.fields)

  if (w.overview.data && !w.overview.data.editor && w.overview.data.selfId) {
    return <Navigate replace to={`/performance/employees/${w.overview.data.selfId}?tab=jd`} />
  }
  if (draft && w.overview.data && !w.canReadDrafts) {
    return (
      <div className="mx-auto max-w-[1440px] space-y-5">
        <JdHeader workspace={w} title="View Job Description" subtitle="Read published JDs from the library." />
        <p role="alert" className={`${panel} p-6 text-sm text-[#475569]`}>
          Only authorised HR administrators can view draft changes.
        </p>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-[1440px] space-y-5">
      <JdHeader
        workspace={w}
        title={role?.name || 'Job Description'}
        subtitle={role?.department ? `${role.department} · Master Job Description` : 'Master Job Description'}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {version && (
              <Download
                path={`/library/${encodeURIComponent(role.id)}/pdf?${draft ? 'draft=true' : `version=${encodeURIComponent(version.version)}`}`}
                filename={`jd-${role.id}${draft ? '-draft' : `-v${version.version}`}.pdf`}
              >
                Export PDF
              </Download>
            )}
            {w.canManage && role?.kind !== 'LEGACY_ROLE' && (
              <Button variant="secondary" type="button" onClick={() => setEditOpen(true)}>
                Edit JD
              </Button>
            )}
            {w.canManage && !draft && version && role?.kind !== 'LEGACY_ROLE' && (
              <Link
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#2563EB] px-3.5 py-2 text-xs font-semibold text-white shadow-xs hover:bg-[#1D4ED8]"
                to={w.link('/performance/assignments', { position: role.id, version: version.version })}
              >
                Assign to Employees
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            )}
          </div>
        }
      />

      {w.library.data && !role && (
        <p role="alert" className={`${panel} p-6 text-sm text-[#475569]`}>
          This job position is unavailable in the selected company or view.
        </p>
      )}

      {role && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2" aria-label="JD versions">
              {role.document?.draft && w.canManage && (
                <Link className={secondaryBtn} to={w.link('/performance/library/view', { position: role.id, draft: '1' })}>
                  Draft
                </Link>
              )}
              {[...history].reverse().map(v => {
                const isSelected = !draft && v.version === version?.version
                return (
                  <Link
                    key={v.version}
                    aria-current={isSelected ? 'page' : undefined}
                    to={w.link('/performance/library/view', { position: role.id, version: v.version })}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                      isSelected
                        ? 'bg-[#2563EB] text-white shadow-xs'
                        : 'border border-[#E2E8F0] bg-white text-[#475569] hover:border-[#93C5FD] hover:text-[#1D4ED8]'
                    }`}
                  >
                    {v.version === current?.version ? 'Current JD' : `Version ${v.version}`}
                  </Link>
                )
              })}
            </div>
            <Status value={draft ? 'DRAFT' : version ? 'APPROVED' : 'NOT_ASSIGNED'} label={draft ? 'Draft' : version ? 'Ready to use' : 'Unavailable'} />
          </div>

          {draft && (
            <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-900">
              This is a draft. {current ? 'The current library JD remains available to use.' : 'Publish this JD in the editor before assigning to employees.'}
            </p>
          )}

          {version ? (
            <JDView version={version} title={role.name} company={w.overview.data?.company} department={role.department} />
          ) : (
            <p className={`${panel} p-6 text-sm text-[#64748B]`}>This JD is unavailable. Choose another saved version above.</p>
          )}

          {w.canManage && !draft && version && (
            <MasterJdEmail key={`${role.id}-${version.version}`} role={role} version={version} />
          )}

          {previous && (
            <section className={`${panel} p-5`}>
              <label className="flex items-center gap-2.5 text-xs font-semibold text-[#334155]">
                <input type="checkbox" checked={compare} onChange={e => setCompare(e.target.checked)} className="rounded border-[#CBD5E1] text-[#2563EB]" />
                Compare with Version {previous.version}
              </label>
              {compare && (
                <>
                  <p className="mt-2 text-xs text-[#64748B]">{changed.length} changed section(s) compared with v{previous.version}.</p>
                  <div className="mt-3 space-y-2.5">
                    {[...jdFields, ['documentText', 'Uploaded JD content']]
                      .filter(([key]) => changed.includes(key))
                      .map(([key, label]) => (
                        <details key={key} className="rounded-xl border border-[#E2E8F0] p-3.5">
                          <summary className="cursor-pointer text-xs font-semibold text-[#0F172A]">{label}</summary>
                          <div className="mt-3 grid gap-3 md:grid-cols-2">
                            <div className="rounded-xl bg-[#F8FAFC] p-3">
                              <p className="text-[11px] font-bold uppercase text-[#64748B]">Previous · v{previous.version}</p>
                              <p className="mt-1.5 whitespace-pre-wrap text-xs leading-5 text-[#334155]">{previous.fields?.[key] || '—'}</p>
                            </div>
                            <div className="rounded-xl bg-[#EFF6FF]/60 p-3">
                              <p className="text-[11px] font-bold uppercase text-[#2563EB]">Selected · v{version.version}</p>
                              <p className="mt-1.5 whitespace-pre-wrap text-xs leading-5 text-[#0F172A]">{version.fields?.[key] || '—'}</p>
                            </div>
                          </div>
                        </details>
                      ))}
                  </div>
                </>
              )}
            </section>
          )}

          <MasterJdDrawer open={editOpen} positionId={role.id} onClose={closeEdit} onSaved={handleEditSaved} />
        </>
      )}
    </div>
  )
}

export function PerformanceJdVersions() {
  const w = useWorkspace()
  const role = w.roles.find(r => r.id === w.params.get('position'))
  const rows = role ? [role] : w.roles.filter(r => r.document?.versions?.length)
  if (w.overview.data && !w.overview.data.editor && w.overview.data.selfId) {
    return <Navigate replace to={`/performance/employees/${w.overview.data.selfId}?tab=jd`} />
  }
  return (
    <div className="mx-auto max-w-[1440px] space-y-5">
      <JdHeader
        workspace={w}
        title="JD Version History"
        subtitle="Review earlier saved versions. Updating the library does not overwrite employees' current JDs."
      />
      {rows.map(r => (
        <section key={r.id} className={`${panel} p-5`}>
          <div className="flex items-center justify-between gap-2 border-b border-[#F1F5F9] pb-3">
            <div>
              <h2 className="text-base font-bold text-[#0F172A]">{r.name}</h2>
              <p className="text-xs text-[#64748B]">{r.department || 'Department not set'}</p>
            </div>
            <span className="rounded-full bg-[#F1F5F9] px-2.5 py-0.5 text-xs font-semibold text-[#475569]">
              {(r.document?.versions || []).length} version(s)
            </span>
          </div>
          <ol className="mt-4 space-y-3 border-l-2 border-[#DBEAFE] pl-5">
            {[...(r.document?.versions || [])].reverse().map((v, i) => (
              <li key={v.version} className="relative flex flex-wrap items-center justify-between gap-3">
                <span className="absolute -left-[27px] top-1.5 size-3 rounded-full bg-[#2563EB] ring-4 ring-white" />
                <div>
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-semibold text-[#0F172A]">Version {v.version}</p>
                    {i === 0 && <Status value="APPROVED" label="Current" />}
                  </div>
                  <p className="mt-0.5 text-xs text-[#64748B]">Saved on {dayText(v.at)}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Link className={secondaryBtn} to={w.link('/performance/library/view', { position: r.id, version: v.version })}>
                    View JD
                  </Link>
                  {w.canManage && r.kind !== 'LEGACY_ROLE' && (
                    <Link
                      className="inline-flex items-center gap-1 rounded-lg border border-[#BFDBFE] bg-[#EFF6FF] px-3 py-1.5 text-xs font-semibold text-[#1D4ED8] hover:bg-[#DBEAFE]"
                      to={w.link('/performance/assignments', { position: r.id, version: v.version })}
                    >
                      Assign v{v.version}
                    </Link>
                  )}
                </div>
              </li>
            ))}
          </ol>
        </section>
      ))}
      {w.library.data && !rows.length && (
        <p className={`${panel} p-10 text-center text-sm text-[#64748B]`}>
          No saved JD history yet. Publish a master JD to begin tracking versions.
        </p>
      )}
    </div>
  )
}

function MasterJdEmail({ role, version }) {
  const [open, setOpen] = useState(false)
  const [to, setTo] = useState('')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [status, setStatus] = useState('')
  const sending = useRef(false)

  async function send(event) {
    event.preventDefault()
    if (sending.current) return
    sending.current = true
    setBusy(true)
    setError('')
    try {
      const { data } = await api.post(`${base}/library/${role.id}/email`, { to, note, version: version.version })
      setStatus(data.message || `Master v${version.version} emailed.`)
      setOpen(false)
    } catch (e) {
      setError(apiError(e, 'Could not email this JD.'))
    } finally {
      setBusy(false)
      sending.current = false
    }
  }

  return (
    <section className={`${panel} flex flex-wrap items-center justify-between gap-3 p-4 sm:px-5`}>
      <div className="flex items-center gap-3">
        <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#EFF6FF] text-[#2563EB]">
          <Mail className="h-4 w-4" />
        </span>
        <div>
          <h2 className="text-sm font-semibold text-[#0F172A]">Email this Master JD</h2>
          <p className="text-xs text-[#64748B]">Send the selected JD version directly to any recipient.</p>
          {status && <p role="status" className="mt-1 text-xs font-semibold text-emerald-700">{status}</p>}
        </div>
      </div>
      <Button variant="secondary" onClick={() => { setError(''); setOpen(true) }}>Email JD</Button>
      <Modal
        open={open}
        onClose={() => { if (!busy) setOpen(false) }}
        title="Email Master JD"
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" disabled={busy} onClick={() => setOpen(false)}>Cancel</Button>
            <Button form="share-master-jd" type="submit" loading={busy} disabled={busy}>Send JD</Button>
          </div>
        }
      >
        <form id="share-master-jd" onSubmit={send} className="space-y-4">
          <p className="text-xs text-[#64748B]">{role.name} · saved on {dayText(version.at)}</p>
          <Field label="Recipient email">
            <input required maxLength={254} className={control} type="email" value={to} onChange={e => setTo(e.target.value)} />
          </Field>
          <Field label="Message (optional)">
            <textarea className={control} maxLength={2000} rows={3} value={note} onChange={e => setNote(e.target.value)} />
          </Field>
          <LoadState error={error} />
        </form>
      </Modal>
    </section>
  )
}

export function PerformanceJdAssignments() {
  const w = useWorkspace(true)
  const [roleId, setRoleId] = useState(w.params.get('position') || '')
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState(new Set())
  const [replace, setReplace] = useState(false)
  const [confirm, setConfirm] = useState(false)
  const [busy, setBusy] = useState(false)
  const [results, setResults] = useState([])
  const [error, setError] = useState('')
  const running = useRef(false)
  const [versionNumber, setVersionNumber] = useState(w.params.get('version') || '')

  const roles = w.roles.filter(r => r.kind !== 'LEGACY_ROLE' && publishedJd(r))
  const role = roles.find(r => r.id === roleId)
  const current = publishedJd(role)
  const version = versionNumber ? (role?.document?.versions || []).find(v => String(v.version) === versionNumber) : current
  const eligible = w.employees.filter(e => e.roleId === roleId && !e.own && (w.overview.data?.hr || e.editor))
  const requestedPosition = w.params.get('position') || ''
  const requestedVersion = w.params.get('version') || ''

  useEffect(() => { setRoleId(requestedPosition); setVersionNumber(requestedVersion) }, [requestedPosition, requestedVersion])
  const visible = eligible.filter(e => `${e.name} ${e.department || ''} ${e.employeeCode || ''}`.toLowerCase().includes(query.toLowerCase()))
  useEffect(() => { setSelected(new Set()); setResults([]); setReplace(false); setError(''); setConfirm(false) }, [roleId, versionNumber])

  if (w.overview.data && !w.overview.data.editor && w.overview.data.selfId) {
    return <Navigate replace to={`/performance/employees/${w.overview.data.selfId}?tab=jd`} />
  }

  const picked = eligible.filter(e => selected.has(e.id))
  const hasDraft = picked.some(e => e.jdHasDraft || e.jdStatus === 'DRAFT')
  const toggle = id => setSelected(cur => {
    const next = new Set(cur)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    return next
  })

  async function assign() {
    if (running.current || !w.canManage || !version || !picked.length) return
    running.current = true
    setBusy(true)
    setError('')
    const outcomes = []
    for (const employee of picked) {
      try {
        const { data } = await api.get(`${base}/employees/${employee.id}`)
        if (data.jd?.draft && !replace) {
          throw new Error('Employee already has draft changes. Enable replace option to overwrite.')
        }
        await api.post(`${base}/employees/${employee.id}/jd-assign`, {
          revision: data.revision,
          values: {
            roleId,
            masterVersion: version.version,
            expectedMasterVersion: version.version,
            replaceDraft: replace,
            preserveProfile: true,
            publish: true,
          },
        })
        outcomes.push({ id: employee.id, name: employee.name, success: true })
      } catch (e) {
        outcomes.push({ id: employee.id, name: employee.name, success: false, message: apiError(e, e.message || 'Assignment failed.') })
      }
    }
    setResults(outcomes)
    setSelected(new Set())
    setConfirm(false)
    setBusy(false)
    running.current = false
    w.overview.retry()
  }

  return (
    <div className="mx-auto max-w-[1440px] space-y-5">
      <JdHeader
        workspace={w}
        title="JD Assignments"
        subtitle="Select a published master JD and assign it to matching employees."
        backTo="/performance/library"
        backLabel="JD Library"
      />

      {/* 2-Panel Studio Layout — matching /documents/hub HR Letter Generator */}
      <div className="grid gap-5 lg:grid-cols-12">
        {/* Step 1: Select Master JD */}
        <section className={`${panel} space-y-4 p-5 lg:col-span-5`}>
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#2563EB]">Step 1</p>
            <h2 className="mt-0.5 text-[15.5px] font-bold text-[#0F172A]">Choose Master JD</h2>
          </div>

          <Field label="Master JD from library">
            <select
              disabled={busy}
              className={control}
              value={roleId}
              onChange={e => { setRoleId(e.target.value); setVersionNumber('') }}
            >
              <option value="">Select a job position…</option>
              {roles.map(r => <option key={r.id} value={r.id}>{r.name} · {r.department}</option>)}
            </select>
          </Field>

          {role && (
            <Field label="Version">
              <select
                disabled={busy}
                className={control}
                value={version?.version || versionNumber}
                onChange={e => setVersionNumber(e.target.value)}
              >
                {versionNumber && !version && <option value={versionNumber}>Version unavailable</option>}
                {[...(role.document?.versions || [])].reverse().map(v => (
                  <option key={v.version} value={v.version}>
                    {v.version === current?.version ? 'Current JD' : `Version ${v.version}`} · {dayText(v.at)}
                  </option>
                ))}
              </select>
            </Field>
          )}

          {version && (
            <div className="flex items-center justify-between rounded-xl border border-[#BFDBFE] bg-[#EFF6FF]/60 px-3.5 py-2.5 text-xs">
              <span className="font-semibold text-[#1E3A8A]">{role.name} · v{version.version}</span>
              <Link
                to={w.link('/performance/library/view', { position: roleId, version: version.version })}
                className="font-bold text-[#2563EB] hover:underline"
              >
                Preview JD →
              </Link>
            </div>
          )}
        </section>

        {/* Step 2: Select Employees */}
        <section className={`${panel} flex flex-col overflow-hidden lg:col-span-7`}>
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#F1F5F9] px-5 py-4">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#2563EB]">Step 2</p>
              <h2 className="mt-0.5 text-[15.5px] font-bold text-[#0F172A]">
                {role ? `Eligible Employees (${eligible.length})` : 'Select Employees'}
              </h2>
            </div>
            {role && (
              <div className="relative w-56">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#94A3B8]" />
                <input
                  value={query}
                  onChange={e => setQuery(e.target.value)}
                  placeholder="Search employee…"
                  className="w-full rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] py-1.5 pl-9 pr-3 text-xs font-medium text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#2563EB] focus:bg-white focus:outline-none"
                />
              </div>
            )}
          </div>

          {!role ? (
            <div className="flex flex-1 flex-col items-center justify-center px-6 py-14 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#EFF6FF] text-[#2563EB]">
                <Users className="h-6 w-6" />
              </div>
              <p className="mt-3 text-sm font-semibold text-[#0F172A]">
                {roles.length ? 'Choose a master JD on the left' : 'No published master JDs available'}
              </p>
              <p className="mt-1 text-xs text-[#64748B]">
                {roles.length
                  ? 'Matching employees in that job position will appear here.'
                  : 'Create and publish a master JD under JD Library first.'}
              </p>
            </div>
          ) : (
            <>
              <ul className="divide-y divide-[#F1F5F9]">
                {visible.map(e => (
                  <li key={e.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 hover:bg-[#F8FAFC]">
                    <label className="flex cursor-pointer items-center gap-3">
                      <input
                        type="checkbox"
                        disabled={!w.canManage || busy}
                        checked={selected.has(e.id)}
                        onChange={() => toggle(e.id)}
                        aria-label={`Select ${e.name}`}
                        className="h-4 w-4 rounded border-[#CBD5E1] text-[#2563EB] focus:ring-[#2563EB]"
                      />
                      <PerformanceAvatar name={e.name} photoPath={e.photoPath} />
                      <div>
                        <p className="text-sm font-semibold text-[#0F172A]">{e.name}</p>
                        <p className="text-xs text-[#64748B]">{e.designation} · {e.department}</p>
                      </div>
                    </label>
                    <div className="flex items-center gap-3">
                      <Status
                        value={e.jdVersion ? 'PUBLISHED' : e.jdStatus === 'DRAFT' ? 'DRAFT' : 'NOT_ASSIGNED'}
                        label={e.jdVersion ? 'Has JD' : e.jdStatus === 'DRAFT' ? 'Draft' : 'No JD'}
                      />
                      <Link
                        to={w.link(`/performance/employees/${e.id}`, { tab: 'jd' })}
                        className="text-xs font-semibold text-[#2563EB] hover:underline"
                      >
                        Open →
                      </Link>
                    </div>
                  </li>
                ))}
                {!visible.length && (
                  <li className="px-6 py-10 text-center text-xs text-[#64748B]">
                    {eligible.length
                      ? 'No matching employees found.'
                      : 'No eligible employees currently have this job position assigned on their profile.'}
                  </li>
                )}
              </ul>

              <div className="mt-auto space-y-3 border-t border-[#E2E8F0] bg-[#F8FAFC] px-5 py-4">
                {hasDraft && (
                  <label className="flex items-start gap-2.5 text-xs font-medium text-amber-900">
                    <input
                      type="checkbox"
                      className="mt-0.5 rounded border-amber-300 text-[#2563EB]"
                      checked={replace}
                      onChange={e => setReplace(e.target.checked)}
                      disabled={busy}
                    />
                    Replace existing draft changes for selected employees (published JDs stay unchanged).
                  </label>
                )}
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className="text-xs font-medium text-[#64748B]">
                    {picked.length} of {eligible.length} selected
                  </span>
                  <Button
                    type="button"
                    disabled={!w.canManage || busy || !version || !picked.length || (hasDraft && !replace)}
                    onClick={() => setConfirm(true)}
                  >
                    Assign to {picked.length} Employee{picked.length === 1 ? '' : 's'}
                  </Button>
                </div>
              </div>
            </>
          )}
        </section>
      </div>

      {error && <LoadState error={error} />}

      {results.length > 0 && (
        <section className={`${panel} p-5`} aria-label="Assignment results">
          <h2 className="text-sm font-bold text-[#0F172A]">Assignment Summary</h2>
          <p role="status" className="mt-1 text-xs text-[#64748B]">
            {results.filter(r => r.success).length} assigned &amp; live · {results.filter(r => !r.success).length} need attention
          </p>
          <ul className="mt-3 space-y-2">
            {results.map(r => (
              <li
                key={r.id}
                className={`flex items-center justify-between rounded-xl px-3.5 py-2.5 text-xs ${
                  r.success ? 'bg-emerald-50 text-emerald-900' : 'bg-rose-50 text-rose-900'
                }`}
              >
                <span>
                  <strong>{r.name}</strong> — {r.success ? 'JD assigned and shared directly with the employee.' : r.message}
                </span>
                <Link className="font-bold underline" to={w.link(`/performance/employees/${r.id}`, { tab: 'jd' })}>
                  View JD →
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <Modal
        open={confirm}
        title="Confirm JD Assignment"
        onClose={() => { if (!busy) setConfirm(false) }}
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" disabled={busy} onClick={() => setConfirm(false)}>Cancel</Button>
            <Button loading={busy} disabled={busy} onClick={assign}>
              Assign to {picked.length} Employee{picked.length === 1 ? '' : 's'}
            </Button>
          </div>
        }
      >
        <p className="text-sm text-[#475569]">
          Assign <strong>{role?.name}</strong> directly to the following employees? It will go live on their performance record immediately.
        </p>
        <ul className="my-4 list-disc space-y-1.5 pl-5 text-sm font-medium text-[#0F172A]">
          {picked.map(e => <li key={e.id}>{e.name}</li>)}
        </ul>
        {hasDraft && (
          <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
            Existing draft changes will be replaced and the assigned JD will go live immediately.
          </p>
        )}
      </Modal>
    </div>
  )
}
