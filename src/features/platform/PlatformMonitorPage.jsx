import {useEffect, useState} from 'react'
import {useDispatch, useSelector} from 'react-redux'
import {BuildingOffice2Icon, BuildingOfficeIcon, UsersIcon, CheckCircleIcon, ExclamationCircleIcon} from '@heroicons/react/24/outline'
import {fetchPlatformStats} from './platformSlice'
import useAuth from '../../hooks/useAuth'
import PageHeader from '../../components/common/PageHeader'
import Spinner from '../../components/common/Spinner'

const number = value => value == null ? '—' : Number(value).toLocaleString()
function StatCard({label,value,sub,icon:Icon=UsersIcon}) {
 return <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
  <div className="mb-3 flex items-center gap-2 text-sm font-medium text-gray-500"><Icon className="size-5 text-indigo-500"/>{label}</div>
  <p className="text-3xl font-bold text-gray-900">{number(value)}</p><p className="mt-2 text-xs text-gray-500">{sub}</p>
 </div>
}
function StatusRow({label,data}) {
 return <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-b border-gray-100 py-3 last:border-0">
  <span className="w-full text-sm font-medium text-gray-700 sm:w-32">{label}</span>
  <span className="flex items-center gap-1 text-sm text-emerald-700"><CheckCircleIcon className="size-4"/>{number(data?.active)} Active</span>
  {data?.suspended!==undefined&&<span className="text-sm text-amber-700">{number(data.suspended)} Suspended</span>}
  <span className="text-sm text-gray-500">{number(data?.inactive)} Inactive</span>
 </div>
}
export default function PlatformMonitorPage() {
 const dispatch=useDispatch(),{effectiveCompanyId:companyId}=useAuth(),[query,setQuery]=useState('')
 const monitor=useSelector(state=>state.platform)
 // Never display a previous company's snapshot while switching scope.
 const stats=String(monitor.stats?.scopeCompanyId || '')===String(companyId || '')?monitor.stats:null
 const loading=monitor.statsLoading,error=monitor.statsError
 useEffect(()=>{const request=dispatch(fetchPlatformStats(companyId));setQuery('');return()=>request.abort()},[dispatch,companyId])
 const refresh=()=>dispatch(fetchPlatformStats(companyId))
 const rows=(stats?.companyBreakdown || []).filter(row=>[row.name,row.organization,row.status].join(' ').toLowerCase().includes(query.trim().toLowerCase()))
 const complete=stats?.coverage?.complete
 return <div>
  <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
   <PageHeader title="Platform Monitor" subtitle="Employee headcount and company health across your selected scope"/>
   <button type="button" onClick={refresh} disabled={loading} className="rounded-lg border border-gray-200 bg-white px-4 py-2 text-sm font-medium text-indigo-600 disabled:opacity-50">{loading?'Refreshing…':'Refresh'}</button>
  </div>
  {error&&<div role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">{error}. <button type="button" onClick={refresh} disabled={loading} className="font-semibold underline">Try again</button></div>}
  {loading&&!stats?<div className="flex justify-center py-20"><Spinner/></div>:stats?<>
   <div className="mb-5 flex flex-wrap justify-between gap-2 text-sm text-gray-500"><span>Scope: <strong className="text-gray-800">{stats.scopeLabel}</strong></span><span>Last refreshed: {new Date(stats.asOf).toLocaleString()}</span></div>
   {!complete&&<div role="alert" className="mb-5 flex gap-2 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900"><ExclamationCircleIcon className="size-5 shrink-0"/><span>Partial headcount: {number(stats.coverage?.companiesCounted)} of {number(stats.coverage?.companiesTotal)} companies counted. Unavailable or pending companies are not counted as zero. Refresh or investigate the rows below.</span></div>}
   <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
    <StatCard label="Organizations" value={stats.organizations.total} sub={number(stats.organizations.active)+' active'} icon={BuildingOffice2Icon}/>
    <StatCard label="Companies" value={stats.companies.total} sub={number(stats.companies.headOffices)+' head offices · '+number(stats.companies.branches)+' branches'} icon={BuildingOfficeIcon}/>
    <StatCard label={complete?'Total employees':'Employees counted'} value={stats.employees.total} sub="Active + inactive employee records"/>
    <StatCard label="Active employees" value={stats.employees.active} sub="Employee profiles marked active"/>
    <StatCard label="Inactive employees" value={stats.employees.inactive} sub="Employee profiles not marked active"/>
   </div>
   <section className="mb-6 rounded-2xl border border-gray-100 bg-white p-5 shadow-sm"><h2 className="mb-2 font-semibold text-gray-900">Status breakdown</h2>
    <StatusRow label="Organizations" data={stats.organizations}/><StatusRow label="Companies" data={stats.companies}/><StatusRow label="Employees" data={stats.employees}/>
   </section>
   <section className="overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-sm">
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 p-5"><div><h2 className="font-semibold text-gray-900">Employee headcount by company</h2><p className="mt-1 text-xs text-gray-500">Each employee record is counted in its owning company, including branches.</p></div><input aria-label="Filter companies" value={query} onChange={event=>setQuery(event.target.value)} placeholder="Find company or organization…" className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm sm:w-72"/></div>
    <div className="overflow-x-auto"><table className="w-full min-w-[680px] text-left text-sm"><thead className="bg-gray-50 text-xs uppercase text-gray-500"><tr>{['Company / Organization','Type','Status','Total','Active','Inactive','Data coverage'].map(label=><th key={label} className="px-5 py-3">{label}</th>)}</tr></thead><tbody className="divide-y divide-gray-100">
     {rows.map(row=><tr key={row.id}><td className="px-5 py-4"><p className="font-medium text-gray-900">{row.name}</p><p className="text-xs text-gray-500">{row.organization}</p></td><td className="px-5 py-4">{row.type==='BRANCH'?'Branch':'Head office'}</td><td className="px-5 py-4 text-xs">{row.status}</td><td className="px-5 py-4 font-semibold">{number(row.total)}</td><td className="px-5 py-4">{number(row.active)}</td><td className="px-5 py-4">{number(row.inactive)}</td><td className="px-5 py-4"><span className={row.coverage==='READY'?'text-emerald-700':'text-amber-700'}>{row.coverage==='READY'?'Counted':row.coverage==='PENDING'?'Setup pending':'Unavailable'}</span></td></tr>)}
     {!rows.length&&<tr><td colSpan={7} className="p-8 text-center text-gray-500">{query?'No matching companies.':'No companies in this scope.'}</td></tr>}
    </tbody></table></div>
   </section>
   <p className="mt-4 text-xs text-gray-500">Archived companies are excluded. Headcount counts employee records, not login accounts or attendance. Totals are a snapshot taken when refreshed.</p>
  </>:!loading&&!error?<p className="p-8 text-gray-500">No monitor data available. Choose Refresh to try again.</p>:null}
 </div>
}
