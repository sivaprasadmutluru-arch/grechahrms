import { useEffect, useState, useMemo } from 'react'
import { Link } from 'react-router-dom'
import { useDispatch, useSelector } from 'react-redux'
import {
  ArrowUpRight,
  Building2,
  ChevronDown,
  Maximize2,
  Minimize2,
  Network,
  Search,
  Users,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react'
import { fetchOrgChart } from './employeesSlice'
import { selectPlatformCompanies } from '../platform/platformSlice'
import useAuth from '../../hooks/useAuth'
import Avatar from '../../components/common/Avatar'
import Modal from '../../components/common/Modal'
import {PositionBadges, positionNames} from './PositionAssignments'

const PALETTE = [
  '#2563EB', '#0D9488', '#7C3AED', '#EA580C',
  '#059669', '#0284C7', '#DB2777', '#4F46E5',
  '#CA8A04', '#0891B2', '#65A30D', '#9333EA',
]

const _colorCache = {}
let _colorIdx = 0

function deptColor(dept) {
  if (!dept) return '#2563EB'
  if (!_colorCache[dept]) {
    _colorCache[dept] = PALETTE[_colorIdx % PALETTE.length]
    _colorIdx++
  }
  return _colorCache[dept]
}

function countNodes(node) {
  if (!node) return 0
  const self = node.isDepartment || node.id === 'company' ? 0 : 1
  return self + (node.children || []).reduce((s, c) => s + countNodes(c), 0)
}

function collectDepts(node, set = new Set()) {
  if (node?.department) set.add(node.department)
  ;(node?.children || []).forEach(c => collectDepts(c, set))
  return set
}

function nodeMatches(node, q, deptFilter) {
  if (deptFilter && (node.department || '') !== deptFilter) return false
  if (!q) return true
  return (
    (node.name || '').toLowerCase().includes(q) ||
    positionNames(node).toLowerCase().includes(q) ||
    (node.department || '').toLowerCase().includes(q) ||
    (node.jobRole || '').toLowerCase().includes(q) ||
    (node.accessRoles || []).some(role => role.toLowerCase().replaceAll('_', ' ').includes(q))
  )
}

function filterTree(node, q, deptFilter) {
  if (!q && !deptFilter) return node
  const kids = (node.children || []).map(c => filterTree(c, q, deptFilter)).filter(Boolean)
  return nodeMatches(node, q, deptFilter) || kids.length > 0 ? { ...node, children: kids } : null
}

function flattenEmployees(nodes, result = []) {
  ;(nodes || []).forEach(node => {
    if (!node.isDepartment && node.id !== 'company') result.push({ ...node, children: [] })
    flattenEmployees(node.children, result)
  })
  return result
}

function executiveRank(employee) {
  const label = positionNames(employee).toUpperCase()
  if (label.includes('CEO') || label.includes('MANAGING DIRECTOR') || label.includes('FOUNDER')) return 0
  if (label.includes('COO') || label.includes('SR. PARTNER') || label.includes('DIRECTOR')) return 1
  return 2
}

function buildDepartmentView(nodes, companyName) {
  const employees = flattenEmployees(nodes)
  const grouped = new Map()
  employees.forEach(emp => {
    const dept = (emp.department || '').trim() || 'General'
    if (!grouped.has(dept)) grouped.set(dept, [])
    grouped.get(dept).push(emp)
  })
  const departmentNodes = [...grouped.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([department, members]) => ({
      id: `department-root-${department}`,
      name: department,
      department,
      isDepartment: true,
      children: members.sort((a, b) => executiveRank(a) - executiveRank(b) || (a.name || '').localeCompare(b.name || '')),
    }))
  return {
    id: 'company',
    name: companyName || 'Selected company',
    position: 'Department Structure',
    children: departmentNodes,
  }
}

function buildReportingView(roots, companyName) {
  if (roots.length === 1) return roots[0]
  return {
    id: 'company',
    name: companyName || 'Selected company',
    position: 'Reporting Hierarchy',
    children: roots,
  }
}

function EmployeeCard({ node, expanded, hasChildren, onToggle, onInspect }) {
  const color = deptColor(node.department)
  const directCount = node.children?.length || 0

  if (node.isDepartment) {
    return (
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={expanded}
        className="group relative flex w-[250px] flex-col items-center rounded-2xl border border-[#E2E8F0] bg-white px-4 py-3.5 text-center shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md"
      >
        <div className="absolute inset-x-0 top-0 h-1.5 rounded-t-2xl" style={{ backgroundColor: color }} />
        <span className="mt-1 text-sm font-bold text-[#0F172A]">{node.name}</span>
        <span className="mt-1 inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold" style={{ backgroundColor: `${color}15`, color }}>
          <Users className="h-3 w-3" />
          {directCount} member{directCount === 1 ? '' : 's'}
          <ChevronDown className={`h-3 w-3 transition-transform ${expanded ? 'rotate-180' : ''}`} />
        </span>
      </button>
    )
  }

  if (node.id === 'company') {
    return (
      <div className="relative w-[270px] overflow-hidden rounded-2xl border border-[#BFDBFE] bg-gradient-to-br from-[#0F172A] to-[#1E3A8A] p-4 text-center text-white shadow-md">
        <div className="mx-auto flex h-9 w-9 items-center justify-center rounded-xl bg-white/15 text-[#93C5FD]">
          <Building2 className="h-5 w-5" />
        </div>
        <div className="mt-2 truncate text-base font-bold">{node.name || 'Selected company'}</div>
        <div className="mt-0.5 text-xs font-medium text-blue-200">{node.position || 'Organization Tree'}</div>
        {hasChildren && (
          <button
            type="button"
            onClick={onToggle}
            className="mt-3 inline-flex items-center gap-1 rounded-full bg-white/15 px-3 py-1 text-[11px] font-semibold text-white transition-colors hover:bg-white/25"
          >
            {directCount} branch{directCount === 1 ? '' : 'es'}
            <ChevronDown className={`h-3 w-3 transition-transform ${expanded ? 'rotate-180' : ''}`} />
          </button>
        )}
      </div>
    )
  }

  return (
    <div className="group relative w-[264px] overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-[0_2px_8px_rgba(15,23,42,0.05)] transition-all duration-150 hover:-translate-y-0.5 hover:border-[#93C5FD] hover:shadow-[0_8px_22px_rgba(37,99,235,0.12)]">
      <div className="h-1.5 w-full" style={{ backgroundColor: color }} />
      <button
        type="button"
        onClick={() => onInspect(node)}
        className="flex w-full items-center gap-3 p-3.5 text-left"
      >
        <Avatar name={node.name} src={node.photoPath} size="lg" className="shrink-0 ring-2 ring-[#F1F5F9]" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[14px] font-bold text-[#0F172A] group-hover:text-[#1D4ED8]">
            {node.name || `Employee #${node.id}`}
          </p>
          <p className="mt-0.5 truncate text-xs font-medium text-[#475569]">
            {node.position || node.jobRole || 'Position not assigned'}
          </p>
          <PositionBadges employee={node}/>
          {node.department && (
            <span
              className="mt-1.5 inline-flex max-w-full items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-semibold"
              style={{ backgroundColor: `${color}15`, color }}
            >
              <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ backgroundColor: color }} />
              <span className="truncate">{node.department}</span>
            </span>
          )}
        </div>
      </button>

      {node.hierarchyIssue && (
        <p className="border-t border-amber-100 bg-amber-50 px-3.5 py-1.5 text-[11px] font-medium text-amber-800">
          {node.hierarchyIssue}
        </p>
      )}

      {hasChildren && (
        <button
          type="button"
          onClick={onToggle}
          className="flex w-full items-center justify-center gap-1.5 border-t border-[#F1F5F9] bg-[#F8FAFC] py-2 text-xs font-semibold text-[#475569] transition-colors hover:bg-[#EFF6FF] hover:text-[#1D4ED8]"
        >
          <ChevronDown className={`h-3.5 w-3.5 transition-transform duration-200 ${expanded ? 'rotate-180' : ''}`} />
          {directCount} direct report{directCount !== 1 ? 's' : ''}
        </button>
      )}
    </div>
  )
}

function OrgNode({ node, search, depth = 0, expandMode, onInspect }) {
  const [expanded, setExpanded] = useState(true)
  useEffect(() => {
    if (expandMode) setExpanded(expandMode.open)
  }, [expandMode])
  const isExpanded = search ? true : expanded
  const kids = node.children || []
  const hasChildren = kids.length > 0
  const visibleKids = isExpanded ? kids : []
  const stackReports =
    node.isDepartment ||
    (!kids.some(child => child.isDepartment) && (depth >= 2 || kids.every(child => !child.children?.length)))

  return (
    <div role="treeitem" className="flex flex-col items-center" aria-expanded={hasChildren ? isExpanded : undefined}>
      <EmployeeCard
        node={node}
        expanded={isExpanded}
        hasChildren={hasChildren}
        onToggle={() => setExpanded(v => !v)}
        onInspect={onInspect}
      />

      {hasChildren && isExpanded && visibleKids.length > 0 && (
        stackReports ? (
          <div role="group" className="self-center" style={{ marginLeft: 20 }}>
            {visibleKids.map((child, idx) => (
              <div key={child.id} className="relative" style={{ paddingLeft: 24, paddingTop: 16 }}>
                <div
                  aria-hidden="true"
                  className="absolute bg-[#CBD5E1]"
                  style={{
                    left: 0,
                    top: 0,
                    width: 2,
                    bottom: idx === visibleKids.length - 1 ? 'auto' : 0,
                    height: idx === visibleKids.length - 1 ? 52 : undefined,
                  }}
                />
                <div aria-hidden="true" className="absolute bg-[#CBD5E1]" style={{ left: 0, top: 52, height: 2, width: 24 }} />
                <OrgNode node={child} search={search} depth={depth + 1} expandMode={expandMode} onInspect={onInspect} />
              </div>
            ))}
          </div>
        ) : (
          <div className="flex flex-col items-center">
            <div aria-hidden="true" className="h-7 w-0.5 bg-[#CBD5E1]" />
            <div role="group" className="flex items-start">
              {visibleKids.map((child, idx) => (
                <div key={child.id} className="relative flex flex-col items-center px-4">
                  <div
                    aria-hidden="true"
                    className="absolute bg-[#CBD5E1]"
                    style={{
                      top: 0,
                      height: 2,
                      left: idx === 0 ? '50%' : 0,
                      right: idx === visibleKids.length - 1 ? '50%' : 0,
                    }}
                  />
                  <div aria-hidden="true" className="h-7 w-0.5 bg-[#CBD5E1]" />
                  <OrgNode node={child} search={search} depth={depth + 1} expandMode={expandMode} onInspect={onInspect} />
                </div>
              ))}
            </div>
          </div>
        )
      )}
    </div>
  )
}

export default function OrgChartPage() {
  const dispatch = useDispatch()
  const { user, effectiveCompanyId } = useAuth()
  const companyId = effectiveCompanyId
  const companies = useSelector(s => s.companies.data)
  const accessibleCompanies = useSelector(selectPlatformCompanies)
  const selectedCompany =
    (accessibleCompanies || []).find(company => Number(company.id) === Number(companyId)) ||
    (companies || []).find(company => Number(company.id) === Number(companyId))

  const [search, setSearch] = useState('')
  const [deptFilter, setDeptFilter] = useState('')
  const [viewMode, setViewMode] = useState('reporting') // 'reporting' | 'department'
  const [loaded, setLoaded] = useState(false)
  const [error, setError] = useState('')
  const [chartData, setChartData] = useState([])
  const [expandMode, setExpandMode] = useState({ open: true })
  const [zoom, setZoom] = useState(1)
  const [inspected, setInspected] = useState(null)

  useEffect(() => {
    let active = true
    setLoaded(false)
    setError('')
    setChartData([])
    setInspected(null)
    if (companyId) {
      dispatch(fetchOrgChart({ companyId }))
        .unwrap()
        .then(data => {
          if (active) setChartData(data || [])
        })
        .catch(message => {
          if (active) setError(String(message || 'Unable to load organization chart'))
        })
        .finally(() => {
          if (active) setLoaded(true)
        })
    }
    return () => {
      active = false
    }
  }, [dispatch, companyId])

  const companyName =
    selectedCompany?.name ||
    (Number(user?.companyId) === Number(companyId) ? user.companyName : 'Organization')

  const totalEmployees = useMemo(() => chartData.reduce((s, r) => s + countNodes(r), 0), [chartData])
  const allDepts = useMemo(() => {
    const s = new Set()
    chartData.forEach(r => collectDepts(r, s))
    return [...s].sort()
  }, [chartData])

  const q = search.toLowerCase().trim()
  const filteredRoots = useMemo(
    () => (q || deptFilter ? chartData.map(r => filterTree(r, q, deptFilter)).filter(Boolean) : chartData),
    [chartData, q, deptFilter],
  )

  const rootNode = useMemo(() => {
    if (!filteredRoots.length) return null
    return viewMode === 'department'
      ? buildDepartmentView(filteredRoots, companyName)
      : buildReportingView(filteredRoots, companyName)
  }, [filteredRoots, viewMode, companyName])

  return (
    <div className="mx-auto flex h-full min-h-0 max-w-[1520px] flex-col space-y-4">
      {/* Executive Toolbar */}
      <header className="rounded-2xl border border-[#E2E8F0] bg-white/95 p-4 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#EFF6FF] text-[#2563EB]">
              <Network className="h-5 w-5" />
            </span>
            <div>
              <h1 className="text-lg font-bold tracking-tight text-[#0F172A]">Organization Chart</h1>
              <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-[#64748B]">
                <span className="font-semibold text-[#334155]">{companyName}</span>
                <span>·</span>
                <span className="tabular-nums">{totalEmployees} employees</span>
                <span>·</span>
                <span className="tabular-nums">{allDepts.length} departments</span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* View Mode Toggle */}
            <div className="inline-flex rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-1">
              {[
                ['reporting', 'Reporting Tree'],
                ['department', 'By Department'],
              ].map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setViewMode(id)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-all ${
                    viewMode === id ? 'bg-white text-[#1D4ED8] shadow-xs ring-1 ring-[#E2E8F0]' : 'text-[#64748B] hover:text-[#0F172A]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {/* Search */}
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#94A3B8]" />
              <input
                type="text"
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder="Search name, role, dept…"
                className="w-52 rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] py-1.5 pl-9 pr-7 text-xs font-medium text-[#0F172A] focus:border-[#2563EB] focus:bg-white focus:outline-none sm:w-60"
              />
              {search && (
                <button
                  type="button"
                  aria-label="Clear search"
                  onClick={() => setSearch('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-[#94A3B8] hover:text-[#334155]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            {/* Expand / Collapse */}
            <div className="inline-flex items-center overflow-hidden rounded-xl border border-[#CBD5E1] bg-white text-xs font-semibold text-[#334155]">
              <button
                type="button"
                onClick={() => setExpandMode({ open: true })}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 hover:bg-[#EFF6FF] hover:text-[#1D4ED8]"
                title="Expand all"
              >
                <Maximize2 className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Expand</span>
              </button>
              <button
                type="button"
                onClick={() => setExpandMode({ open: false })}
                className="inline-flex items-center gap-1 border-l border-[#E2E8F0] px-2.5 py-1.5 hover:bg-[#EFF6FF] hover:text-[#1D4ED8]"
                title="Collapse all"
              >
                <Minimize2 className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Collapse</span>
              </button>
            </div>

            {/* Zoom */}
            <div className="inline-flex items-center overflow-hidden rounded-xl border border-[#CBD5E1] bg-white text-xs font-semibold text-[#334155]" aria-label="Tree zoom">
              <button
                type="button"
                aria-label="Zoom out"
                disabled={zoom <= 0.5}
                onClick={() => setZoom(v => Math.max(0.5, Math.round((v - 0.1) * 100) / 100))}
                className="p-1.5 hover:bg-[#EFF6FF] hover:text-[#1D4ED8] disabled:opacity-35"
              >
                <ZoomOut className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setZoom(1)}
                title="Reset zoom"
                className="border-x border-[#E2E8F0] px-2.5 py-1.5 tabular-nums hover:bg-[#EFF6FF]"
              >
                {Math.round(zoom * 100)}%
              </button>
              <button
                type="button"
                aria-label="Zoom in"
                disabled={zoom >= 1.6}
                onClick={() => setZoom(v => Math.min(1.6, Math.round((v + 0.1) * 100) / 100))}
                className="p-1.5 hover:bg-[#EFF6FF] hover:text-[#1D4ED8] disabled:opacity-35"
              >
                <ZoomIn className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* Interactive Department Filter Chips */}
        {allDepts.length > 0 && (
          <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-[#F1F5F9] pt-3">
            <button
              type="button"
              onClick={() => setDeptFilter('')}
              className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                !deptFilter ? 'bg-[#0F172A] text-white' : 'bg-[#F1F5F9] text-[#475569] hover:bg-[#E2E8F0]'
              }`}
            >
              All departments
            </button>
            {allDepts.map(dept => {
              const color = deptColor(dept)
              const active = deptFilter === dept
              return (
                <button
                  key={dept}
                  type="button"
                  onClick={() => setDeptFilter(prev => (prev === dept ? '' : dept))}
                  className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold transition-all ${
                    active ? 'ring-2 ring-[#2563EB] ring-offset-1' : 'hover:opacity-85'
                  }`}
                  style={{ backgroundColor: `${color}15`, color }}
                >
                  <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: color }} />
                  {dept}
                </button>
              )
            })}
          </div>
        )}
      </header>

      {/* Visual Tree Canvas */}
      <div
        className="flex-1 min-h-[65vh] overflow-auto rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-6 shadow-inner"
        style={{
          backgroundImage: 'radial-gradient(#CBD5E1 1px, transparent 1px)',
          backgroundSize: '22px 22px',
        }}
      >
        {!companyId ? (
          <p className="py-20 text-center text-sm text-[#64748B]">Select a company to view its organization chart.</p>
        ) : error ? (
          <p role="alert" className="py-20 text-center text-sm font-medium text-rose-700">
            {error}
          </p>
        ) : !loaded ? (
          <div className="flex items-center justify-center py-24">
            <div className="h-8 w-8 animate-spin rounded-full border-2 border-[#2563EB] border-t-transparent" />
          </div>
        ) : !rootNode ? (
          <div className="py-20 text-center">
            <Users className="mx-auto h-12 w-12 text-[#CBD5E1]" />
            <p className="mt-3 text-sm font-medium text-[#64748B]">
              {q || deptFilter ? 'No employees match your filter.' : 'No organization chart data available.'}
            </p>
          </div>
        ) : (
          <div role="tree" aria-label="Company reporting hierarchy" className="flex min-w-full w-max justify-center pb-10" style={{ zoom }}>
            <div className="w-max">
              <OrgNode
                key={`${companyId}-${viewMode}`}
                node={rootNode}
                search={Boolean(q || deptFilter)}
                depth={0}
                expandMode={expandMode}
                onInspect={setInspected}
              />
            </div>
          </div>
        )}
      </div>

      {/* Employee Quick-Inspect Slide-Over Drawer */}
      <Modal
        open={Boolean(inspected)}
        onClose={() => setInspected(null)}
        variant="drawer"
        size="sm"
        title={inspected?.name || 'Employee'}
        subtitle={inspected?.position || inspected?.jobRole || 'Employee Profile'}
      >
        {inspected && (
          <div className="space-y-5">
            <div className="flex items-center gap-4 rounded-2xl border border-[#DBEAFE] bg-[#F5F9FF] p-4">
              <Avatar name={inspected.name} src={inspected.photoPath} size="xl" />
              <div className="min-w-0">
                <h3 className="truncate text-base font-bold text-[#0F172A]">{inspected.name}</h3>
                <p className="text-xs font-medium text-[#475569]">{inspected.position || inspected.jobRole || 'Position not set'}</p>
                <PositionBadges employee={inspected}/>
                {inspected.department && (
                  <span
                    className="mt-1.5 inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
                    style={{ backgroundColor: `${deptColor(inspected.department)}18`, color: deptColor(inspected.department) }}
                  >
                    {inspected.department}
                  </span>
                )}
              </div>
            </div>

            {inspected.children?.length > 0 && (
              <div>
                <h4 className="mb-2.5 text-xs font-bold uppercase tracking-wider text-[#64748B]">
                  Direct Reports ({inspected.children.length})
                </h4>
                <ul className="divide-y divide-[#F1F5F9] rounded-xl border border-[#E2E8F0] bg-white">
                  {inspected.children.map(child => (
                    <li key={child.id}>
                      <button
                        type="button"
                        onClick={() => setInspected(child)}
                        className="flex w-full items-center gap-3 px-3.5 py-2.5 text-left transition-colors hover:bg-[#F8FAFC]"
                      >
                        <Avatar name={child.name} src={child.photoPath} size="sm" />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-semibold text-[#0F172A]">{child.name}</p>
                          <p className="truncate text-[11px] text-[#64748B]">{child.position || child.department || 'Team member'}</p>
                        </div>
                        <ArrowUpRight className="h-3.5 w-3.5 text-[#94A3B8]" />
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="grid grid-cols-2 gap-2.5 pt-2">
              <Link
                to={`/employees/${inspected.id}`}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#2563EB] px-3.5 py-2.5 text-xs font-semibold text-white shadow-xs hover:bg-[#1D4ED8]"
              >
                Full Profile
                <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
              <Link
                to={`/performance/employees/${inspected.id}`}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-xs font-semibold text-[#334155] hover:border-[#93C5FD] hover:bg-[#EFF6FF] hover:text-[#1D4ED8]"
              >
                Performance
                <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>
        )}
      </Modal>
    </div>
  )
}
