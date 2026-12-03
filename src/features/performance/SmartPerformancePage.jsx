import { useState } from 'react'
import { Link, Navigate, useParams, useSearchParams } from 'react-router-dom'
import { CalendarDaysIcon, ClipboardDocumentCheckIcon, DocumentTextIcon } from '@heroicons/react/24/outline'
import PageHeader from '../../components/common/PageHeader'
import useAuth from '../../hooks/useAuth'
import { BackToPerformance, control, dayText, Download, Empty, Field, jdFields, LoadState, panel, PerformanceAvatar, PerformanceNav, Status, usePerformance } from './SmartPerformanceUi'
import { PerformanceCreateJd, PerformanceJdHistory, PerformanceLibrary, PerformanceOnboarding, PerformanceSettings } from './SmartPerformanceLibrary'
import PerformanceRecord from './SmartPerformanceRecord'
import PerformanceHome from './PerformanceHome'
import PerformanceApprovals from './PerformanceApprovals'
import { performancePeople, performanceReviewState, performanceReviewLabels, kpiTargetLabels } from './performance-workspace'
import {PerformanceJdLibrary,PerformanceJdDocument,PerformanceJdVersions,PerformanceJdAssignments} from './PerformanceJdWorkspace'
import './performance-kpis.css'

const filterOptions = {
  jd: [['NOT_ASSIGNED', 'No current JD'], ['DRAFT', 'Draft'], ['PUBLISHED', 'Current JD'], ['ACKNOWLEDGED', 'Employee confirmed']],
  kpi: Object.entries(kpiTargetLabels).filter(([status]) => status !== 'ACKNOWLEDGED'),
  due: [['overdue', 'Overdue updates'], ['review', 'Review due']],
  review: Object.entries(performanceReviewLabels),
}

export default function SmartPerformancePage({ screen = 'overview' }) {
  const { effectiveCompanyId } = useAuth()
  const [searchParams] = useSearchParams()
  const kpiView = screen === 'reviews' || screen === 'approvals' || (screen === 'record' && (searchParams.get('section') === 'kpis' || searchParams.get('tab') === 'kpis'))
  return (
    <div className={`mx-auto max-w-[1320px] ${kpiView ? 'performance-kpis-view' : ''}`} key={effectiveCompanyId ?? 'no-company'}>
      {screen === 'overview' && <PerformanceHome />}
      {screen === 'reviews' && <Overview />}
      {screen === 'approvals' && <PerformanceApprovals />}
      {screen === 'library' && <PerformanceJdLibrary />}
      {screen === 'library-view' && <PerformanceJdDocument />}
      {screen === 'assignments' && <PerformanceJdAssignments />}
      {screen === 'library-create' && <PerformanceCreateJd />}
      {screen === 'library-history' && <PerformanceJdVersions />}
      {screen === 'onboarding' && <PerformanceOnboarding />}
      {screen === 'settings' && <PerformanceSettings />}
      {screen === 'record' && <RecordRoute />}
      {screen === 'archive' && <Archive />}
    </div>
  )
}

function RecordRoute() {
  const { employeeId } = useParams()
  return <PerformanceRecord key={employeeId} employeeId={employeeId} />
}

function Overview() {
  const resource = usePerformance('/overview')
  const [query, setQuery] = useState('')
  const [department, setDepartment] = useState('')
  const [kpi, setKpi] = useState('')
  const [due, setDue] = useState('')
  const [review, setReview] = useState('')
  const [params] = useSearchParams()
  const { data } = resource
  if (!data) return <><PageHeader title="KPIs" /><LoadState {...resource} /></>
  if (!data.editor && data.selfId) return <Navigate replace to={`/performance/employees/${data.selfId}?section=kpis&tab=kpis`} />

  const newJoiners = params.get('newJoiners') === '1'
  const viewAs = params.get('viewAs') || 'HR'
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dubai', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
  const employees = data.employees || []
  const scopedEmployees = performancePeople(employees, viewAs, data.selfId)
  const registered = (newJoiners ? scopedEmployees.filter(e => e.joined && e.joined >= data.settings.start) : scopedEmployees)
  const departments = [...new Set(registered.map(e => e.department).filter(Boolean))].sort()
  const reviewState = employee => performanceReviewState(employee, data.settings, today)
  const visible = registered.filter(e => {
    return (!query || `${e.name} ${e.designation} ${e.department} ${e.manager}`.toLowerCase().includes(query.trim().toLowerCase()))
      && (!department || e.department === department)
      && (!kpi || e.kpiStatus === kpi || kpi === 'APPROVED' && e.kpiStatus === 'ACKNOWLEDGED')
      && (!review || reviewState(e) === review)
      && (!due || (due === 'overdue' ? e.overdue : e.reviewDue && e.reviewDue <= today && e.reviewStatus !== 'RELEASED'))
  })
  const approvedKpis = registered.filter(e => ['APPROVED', 'ACKNOWLEDGED'].includes(e.kpiStatus)).length
  const counts = [
    [ClipboardDocumentCheckIcon, 'Employees in this view', registered.length],
    [ClipboardDocumentCheckIcon, 'Targets agreed', `${approvedKpis} / ${registered.length}`],
    [ClipboardDocumentCheckIcon, 'Target agreements pending', registered.filter(e => e.kpiStatus === 'SUBMITTED').length],
    [CalendarDaysIcon, 'Overdue updates', registered.filter(e => e.overdue).length],
  ]

  return (
    <>
      <PerformanceNav editor={data.editor} hr={data.hr} />
      <PageHeader title={newJoiners ? 'New joiner KPIs' : 'KPIs'}
        subtitle={`${data.company} · ${dayText(data.settings.start)} – ${dayText(data.settings.end)}`}
        actions={<><Download path="/report.csv" filename="performance-overview.csv">Export overview</Download>
          {data.hr && <Link to="/performance/archive" className="rounded-lg px-3 py-2 text-sm font-medium text-indigo-700 hover:bg-indigo-50">Previous records</Link>}</>} />
      <p className="mb-4 text-xs text-gray-500">Agree targets → Track progress → Manager review → HR approval → Employee acknowledgement</p>
      {data.hr && viewAs !== 'HR' && <div role="status" className="mb-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
        Previewing the {viewAs} view in read-only mode. Your signed-in account and permissions have not changed.
      </div>}
      <div className="kpi-metrics mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {counts.map(([Icon, name, value]) => (
          <div key={name} className={`${panel} flex flex-col gap-2 p-3 sm:flex-row sm:items-start sm:gap-3 sm:p-4`}>
            <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-indigo-50 text-indigo-700"><Icon className="size-5" /></span>
            <div className="min-w-0"><p className="text-xl font-semibold text-gray-900">{value}</p><p className="text-xs text-gray-600">{name}</p></div>
          </div>
        ))}
      </div>
      <section aria-label="Employee performance records" className={`${panel} kpi-list-panel`}>
        <div className="kpi-list-filters grid gap-3 border-b border-gray-100 p-4 sm:grid-cols-2 xl:grid-cols-[2fr_repeat(4,minmax(0,1fr))]">
          <Field label="Search employees"><input className={control} placeholder="Employee, role, department, or manager" value={query} onChange={e => setQuery(e.target.value)} /></Field>
          <Filter label="Department" value={department} onChange={setDepartment} options={departments.map(item => [item, item])} />
          <Filter label="KPI status" value={kpi} onChange={setKpi} options={filterOptions.kpi} />
          <Filter label="Due dates" value={due} onChange={setDue} options={filterOptions.due} />
          <Filter label="Review status" value={review} onChange={setReview} options={filterOptions.review} />
        </div>
        {!visible.length ? <Empty>{registered.length ? 'No employees match the selected filters.' : 'No employee records are available in this view.'}</Empty> : (
          <div className="overflow-x-auto">
            <table className="kpi-employee-table min-w-full divide-y divide-gray-100 text-left text-sm">
              <thead className="hidden text-xs font-semibold text-gray-500 md:table-header-group">
                <tr>{['Employee', 'Department', 'Target agreement', 'Next update', 'Performance review', ''].map((column, i) => <th key={i} className="px-4 py-3">{column}</th>)}</tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {visible.map(row => (
                  <tr key={row.id} className="grid grid-cols-2 gap-3 p-4 md:table-row md:p-0">
                    <td className="col-span-2 min-w-0 md:table-cell md:px-4 md:py-3">
                      <div className="flex items-center gap-3"><PerformanceAvatar name={row.name} photoPath={row.photoPath} /><div className="min-w-0"><Link to={`/performance/employees/${row.id}?section=kpis&tab=kpis${viewAs === 'HR' ? '' : `&viewAs=${viewAs}`}`} className="font-semibold text-indigo-700 hover:underline wrap-anywhere">{row.name}</Link><p className="text-xs text-gray-600">{row.designation}</p></div></div>
                    </td>
                    <Cell label="Department"><span className="text-gray-700">{row.department || '—'}</span></Cell>
                    <Cell label="Target agreement"><Status value={row.kpiStatus} label={kpiTargetLabels[row.kpiStatus]} /></Cell>
                    <Cell label="Next update"><span className={row.overdue ? 'font-medium text-rose-700' : 'text-gray-700'}>{dayText(row.nextUpdate)}</span></Cell>
                    <Cell label="Performance review"><Status value={reviewState(row)} label={performanceReviewLabels[reviewState(row)]} />{row.reviewDue && <p className="mt-1 text-xs text-gray-500">Review opens {dayText(row.reviewDue)}</p>}{row.finalRating && <p className="mt-1 text-xs">Overall {row.finalRating}/3</p>}</Cell>
                    <td className="col-span-2 md:px-4 md:py-3"><div className="flex flex-col items-start gap-2"><Link to={`/performance/employees/${row.id}?section=kpis&tab=kpis${viewAs === 'HR' ? '' : `&viewAs=${viewAs}`}`} className="text-sm font-medium text-indigo-700 hover:underline">{viewAs === 'HR' && row.managerEdit && !row.own && ['APPROVED','ACKNOWLEDGED'].includes(row.kpiStatus) && row.reviewStatus !== 'RELEASED' ? 'Update progress' : 'Open KPIs'} <span aria-hidden="true">→</span></Link>{viewAs === 'HR' && row.managerEdit && !row.own && ['READY','DRAFT'].includes(reviewState(row)) && <Link className="text-sm font-medium text-indigo-700 hover:underline" to={`/performance/employees/${row.id}?section=kpis&tab=kpis&review=1`}>{reviewState(row) === 'DRAFT' ? 'Continue review' : 'Start review'} →</Link>}</div></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  )
}

function Cell({ label, children }) {
  return <td className="md:px-4 md:py-3"><p className="mb-1 text-xs text-gray-500 md:hidden">{label}</p>{children}</td>
}

function Filter({ label, value, onChange, options }) {
  const allLabel = { Department: 'All departments', 'KPI status': 'All KPI statuses', 'Due dates': 'All due dates', 'Review status': 'All reviews' }[label] || 'All'
  return <Field label={label}><select className={control} value={value} onChange={e => onChange(e.target.value)}>
    <option value="">{allLabel}</option>{options.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
  </select></Field>
}

function Archive() {
  const [params] = useSearchParams()
  const preview = (params.get('viewAs') || 'HR') !== 'HR'
  const id = params.get('id')
  const employee = params.get('employee')
  const resource = usePerformance(preview ? null : '/archive' + (id ? `?id=${encodeURIComponent(id)}` : employee ? `?employeeId=${encodeURIComponent(employee)}` : ''))
  const { data } = resource
  if (preview) return <><BackToPerformance/><p role="status" className={`${panel} mt-4 p-5 text-sm text-gray-600`}>The legacy archive is not available in role preview. Return to the overview to view records within the selected preview.</p></>
  return (
    <>
      <BackToPerformance />
      <div className="mt-3"><PageHeader title="Previous performance records" subtitle="Read-only history from the previous module." /></div>
      <LoadState {...resource} />
      {data && <section className={`${panel} p-4 sm:p-6`}>
        {Array.isArray(data) ? (data.length ? <ul className="divide-y divide-gray-100">
          {data.map(row => <li key={row.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
            <Link to={`/performance/archive?id=${row.id}`} className="font-medium text-indigo-700 hover:underline">{row.title}</Link>
            <span className="text-sm text-gray-600">{row.employee} · {dayText(row.date)}</span>
          </li>)}
        </ul> : <Empty>No previous records are available.</Empty>) : (
          <div className="space-y-4 text-sm">
            <div><h2 className="text-lg font-semibold">{data.title}</h2><p className="text-gray-600">{data.employee} · Version {data.version}</p></div>
            <dl className="grid gap-3 sm:grid-cols-2">{jdFields.filter(([key]) => !['purpose', 'responsibilities'].includes(key)).map(([key, label]) => <div key={key}>
              <dt className="font-medium">{label}</dt><dd className="whitespace-pre-wrap wrap-anywhere">{data[key] || '—'}</dd>
            </div>)}</dl>
            {data.purpose && <div><p className="font-medium">Role purpose</p><p className="mt-1 whitespace-pre-wrap wrap-anywhere">{data.purpose}</p></div>}
            {data.responsibilities?.length > 0 && <ul className="list-disc space-y-1 pl-5">{data.responsibilities.map((line, index) => <li key={index}>{line}</li>)}</ul>}
            {data.measures?.map((row, index) => <div key={index} className="rounded-xl bg-gray-50 p-3"><p className="font-medium">{row.description}</p><p>{row.measure}</p><p>Target {row.target ?? '—'} · Actual {row.actual ?? '—'}</p></div>)}
          </div>
        )}
      </section>}
    </>
  )
}
