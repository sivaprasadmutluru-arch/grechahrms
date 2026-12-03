import {useEffect, useId, useRef, useState} from 'react'
import {Dialog, DialogPanel, DialogTitle} from '@headlessui/react'
import {MagnifyingGlassIcon, UserIcon, Squares2X2Icon, XMarkIcon} from '@heroicons/react/24/outline'
import {useNavigate} from 'react-router-dom'
import {useSelector} from 'react-redux'
import useAuth from '../../hooks/useAuth'
import api from '../../services/api'
import {getVisibleNavSections} from './Sidebar'
import {selectPlatformCompanies} from '../../features/platform/platformSlice'
import {employeeSearchResults, normalizeSearch, recentPages, searchPages} from '../../utils/globalSearch'

const closedModules = {payslips:false,loans:false,reimbursements:false}
const employeeDetailRoles = ['PLATFORM_SUPER_ADMIN','SUPER_ADMIN','ENTERPRISE_ADMIN','BRANCH_ADMIN','HR_MANAGER']
export default function GlobalSearch() {
 const auth=useAuth(),navigate=useNavigate(),baseId=useId(),input=useRef(null)
 const companyId=auth.effectiveCompanyId
 const scopeKey=`${auth.user?.id || auth.user?.userId}:${companyId || ''}:${auth.roles.join(',')}`
 const companies=useSelector(selectPlatformCompanies),localCompanies=useSelector(s=>s.companies?.data || [])
 const companyName=[...companies,...localCompanies].find(c=>String(c.id)===String(companyId))?.name
  || (String(companyId)===String(auth.user?.companyId)?auth.user?.companyName:'') || 'Selected organisation'
 const [open,setOpen]=useState(false),[query,setQuery]=useState(''),[active,setActive]=useState(0)
 const [visibility,setVisibility]=useState(null),[people,setPeople]=useState(null)
 const [category,setCategory]=useState('all'),[history,setHistory]=useState([])
 const historyKey=`grecha.search.pages.v1:${scopeKey}`
 const term=normalizeSearch(query),requestKey=`${scopeKey}:${term}`
 const headers=companyId?{'X-Company-Id':String(companyId),'X-Filter-Company-Id':String(companyId)}:{}
 const sections=getVisibleNavSections(auth,visibility?.key===scopeKey?visibility.value:closedModules)
 const recent=recentPages(sections,history)
 const matchedPages=searchPages(sections,term)
 const pages=category==='employees'?[]:term?matchedPages:[...recent,...matchedPages.filter(page=>!recent.some(row=>row.to===page.to))].slice(0,7)
 const canSearchPeople=auth.roles.some(role=>employeeDetailRoles.includes(role))
  && sections.some(section=>section.items.some(item=>item.to==='/employees'||item.children?.some(child=>child.to==='/employees')))
 const currentPeople=people?.key===requestKey?people:null
 const employees=category!=='pages'&&canSearchPeople?employeeSearchResults(currentPeople?.rows,companyId):[]
 const results=[...pages,...employees],selected=Math.min(active,Math.max(0,results.length-1))
 const searching=open&&category!=='pages'&&canSearchPeople&&companyId&&term.length>=2&&term.length<=80&&(!currentPeople||currentPeople.loading)

 useEffect(()=>{
  function shortcut(event){if((event.ctrlKey||event.metaKey)&&!event.altKey&&event.key.toLowerCase()==='k'){event.preventDefault();setOpen(value=>!value)}}
  window.addEventListener('keydown',shortcut);return()=>window.removeEventListener('keydown',shortcut)
 },[])
 useEffect(()=>{setOpen(false);setQuery('');setPeople(null);setVisibility(null);setCategory('all')},[scopeKey])
 useEffect(()=>{
  try{const saved=JSON.parse(localStorage.getItem(historyKey)||'[]');setHistory(Array.isArray(saved)?saved.filter(route=>typeof route==='string').slice(0,5):[])}catch{setHistory([])}
 },[historyKey])
 useEffect(()=>{document.getElementById(`${baseId}-${selected}`)?.scrollIntoView({block:'nearest'})},[selected,query,category])
 useEffect(()=>{
  if(!open||!companyId){setVisibility(null);return}
  const abort=new AbortController();let live=true
  api.get('/settings/module-visibility',{params:{companyId},headers,signal:abort.signal})
   .then(({data})=>{if(live)setVisibility({key:scopeKey,value:data})})
   .catch(()=>{if(live)setVisibility({key:scopeKey,value:closedModules})})
  return()=>{live=false;abort.abort()}
 },[open,scopeKey])
 useEffect(()=>{
  if(!open||category==='pages'||!canSearchPeople||!companyId||term.length<2||term.length>80)return
  const abort=new AbortController();let live=true
  const timer=setTimeout(()=>{
   setPeople({key:requestKey,loading:true,rows:[]})
   api.get('/employees/search',{params:{companyId,q:term},headers,signal:abort.signal})
    .then(({data})=>{if(live)setPeople({key:requestKey,rows:data,loading:false})})
    .catch(error=>{if(live)setPeople({key:requestKey,rows:[],loading:false,error:error.response?.status===403
     ?'You do not have permission to search employees in this organisation.':'Employee search is unavailable. Please try again.'})})
  },250)
  return()=>{live=false;clearTimeout(timer);abort.abort()}
 },[open,requestKey,canSearchPeople,category])

 function close(){setOpen(false);setQuery('');setPeople(null);setActive(0)}
 function choose(result){
  if(result.type==='page'){
   const next=[result.to,...history.filter(route=>route!==result.to)].slice(0,5)
   setHistory(next);try{localStorage.setItem(historyKey,JSON.stringify(next))}catch{/* Storage can be disabled. */}
  }
  close();navigate(result.to)
 }
 function clearHistory(){setHistory([]);try{localStorage.removeItem(historyKey)}catch{/* Optional local history. */}}
 function filter(value){setCategory(value);setActive(0);input.current?.focus()}
 function keys(event){
  if(event.key==='ArrowDown'){event.preventDefault();setActive(value=>(value+1)%Math.max(1,results.length))}
  if(event.key==='ArrowUp'){event.preventDefault();setActive(value=>(value-1+results.length)%Math.max(1,results.length))}
  if(event.key==='Enter'&&results[selected]){event.preventDefault();choose(results[selected])}
 }
 function option(result,index){const Icon=result.type==='employee'?UserIcon:Squares2X2Icon
  return <button type="button" role="option" aria-selected={selected===index} id={`${baseId}-${index}`} tabIndex={-1}
   key={`${result.type}:${result.id}`} onMouseMove={()=>setActive(index)} onClick={()=>choose(result)}
   className={`flex w-full items-center gap-3 rounded-lg px-3 py-3 text-left ${selected===index?'bg-indigo-50 text-indigo-950':'text-gray-800 hover:bg-gray-50'}`}>
   <Icon className="size-5 shrink-0 text-indigo-600"/><span className="min-w-0"><span className="block truncate text-sm font-medium">{result.label}</span><span className="block truncate text-xs text-gray-500">{result.description}</span></span>
  </button>
 }
 return <>
  <button type="button" aria-label="Global search" aria-haspopup="dialog" onClick={()=>setOpen(true)} title="Search pages and employees (Ctrl+K)"
   className="flex min-h-10 shrink-0 items-center gap-2 rounded-lg border border-gray-200 bg-gray-50 px-2.5 text-sm text-gray-500 hover:border-indigo-300 xl:w-60">
   <MagnifyingGlassIcon className="size-5 shrink-0"/><span className="hidden xl:inline">Search…</span><kbd className="ml-auto hidden rounded border border-gray-200 px-1 text-[10px] xl:inline">Ctrl K</kbd>
  </button>
  <Dialog open={open} onClose={close} initialFocus={input} className="relative z-[80]">
   <div className="fixed inset-0 bg-gray-950/40" aria-hidden="true"/>
   <div className="fixed inset-0 overflow-y-auto p-3 pt-[8vh] sm:p-6 sm:pt-[12vh]">
    <DialogPanel className="mx-auto w-full max-w-2xl overflow-hidden rounded-2xl bg-white shadow-2xl">
     <DialogTitle className="sr-only">Search pages and employees</DialogTitle>
     <div className="flex items-center gap-3 border-b border-gray-100 p-4"><MagnifyingGlassIcon className="size-5 shrink-0 text-gray-400"/>
      <input ref={input} autoComplete="off" type="text" inputMode="search" role="combobox" aria-label="Search pages and employees" aria-expanded="true" aria-controls={`${baseId}-results`}
       aria-autocomplete="list" aria-activedescendant={results.length?`${baseId}-${selected}`:undefined} maxLength={80}
       value={query} onKeyDown={keys} onChange={event=>{setQuery(event.target.value);setActive(0)}} placeholder={category==='employees'?'Search employee name or employee code…':'Search pages, employee names or codes…'}
       className="min-w-0 flex-1 border-0 bg-transparent text-base text-gray-900 outline-none"/>
      {!!query&&<button type="button" aria-label="Clear search" onClick={()=>{setQuery('');setActive(0);input.current?.focus()}} className="rounded px-2 py-1 text-xs font-medium text-indigo-600 hover:bg-indigo-50">Clear</button>}
      <button type="button" aria-label="Close search" onClick={close} className="rounded-lg p-2 text-gray-500 hover:bg-gray-100"><XMarkIcon className="size-5"/></button>
     </div>
     <p className="border-b border-gray-100 px-4 py-2 text-xs text-gray-500">{companyId?companyName:'Select an organisation to search employees'} · Results follow your access permissions</p>
     <div className="flex items-center gap-2 border-b border-gray-100 px-4 py-3" role="group" aria-label="Search category">
      {[['all','All'],['pages','Pages'],...(canSearchPeople?[['employees','Employees']]:[])].map(([value,label])=><button key={value} type="button" aria-pressed={category===value} onClick={()=>filter(value)} className={`rounded-full px-3 py-1.5 text-xs font-semibold ${category===value?'bg-indigo-600 text-white':'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}>{label}</button>)}
      {!term&&!!recent.length&&category!=='employees'&&<button type="button" onClick={clearHistory} className="ml-auto text-xs text-gray-500 hover:text-indigo-600">Clear recent</button>}
     </div>
     <div id={`${baseId}-results`} role="listbox" aria-label="Search results" className="max-h-[55vh] overflow-y-auto p-2">
      {!!pages.length&&<><p role="presentation" className="px-3 py-2 text-xs font-semibold uppercase tracking-wide text-gray-400">{!term?'Recent & suggested pages':'Pages'}</p>{pages.map(option)}</>}
      {!!employees.length&&<><p role="presentation" className="px-3 py-2 text-xs font-semibold uppercase tracking-wide text-gray-400">Employees</p>{employees.map((row,index)=>option(row,pages.length+index))}</>}
     </div>
     <div role="status" aria-live="polite" className="px-5 pb-3 text-sm text-gray-500">
      {searching?'Searching employees…':(category!=='pages'&&currentPeople?.error)||(!results.length&&term?'No matches. Try a page name, employee name or employee code.':canSearchPeople&&companyId&&category!=='pages'&&term.length<2?'Type at least 2 characters to search employees.':'')}
     </div>
     <p className="border-t border-gray-100 px-5 py-3 text-xs text-gray-400">↑ ↓ to select · Enter to open · Esc to close</p>
    </DialogPanel>
   </div>
  </Dialog>
 </>
}
