import {useEffect, useMemo, useState} from 'react'
import {useController, useWatch} from 'react-hook-form'
import {ChevronDown, Search, X} from 'lucide-react'
import Select from '../../components/common/Select'
import api from '../../services/api'

export function positionNames(employee) {
  const names = employee?.positions?.map(position => position.name).filter(Boolean) || []
  return [...new Set(names.length ? names : [employee?.jobPositionName || employee?.position].filter(Boolean))].join(' · ')
}

export function PositionBadges({employee}) {
  if (!employee?.positions?.length) return null
  return <div className="mt-2 flex flex-wrap gap-1.5">{employee.positions.filter(position => !position.primary).map(position =>
    <span key={position.id} className="rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-xs font-medium text-slate-600">{position.name}</span>)}</div>
}

export default function PositionAssignments({control, register, options = []}) {
  const {field:primaryField} = useController({control, name:'jobPositionId', defaultValue:''})
  const primary = primaryField.value
  const companyId = useWatch({control, name:'companyId'})
  const [scoped, setScoped] = useState(null)
  useEffect(() => {
    if (!companyId) return
    let cancelled = false
    api.get('/job-positions', {headers:{'X-Company-Id':String(companyId), 'X-Filter-Company-Id':String(companyId)}})
      .then(response => { if (!cancelled) setScoped({companyId,items:(response.data.content || response.data).filter(position => position.isActive !== false).map(position => ({value:position.id,label:position.name}))}) })
      .catch(() => { if (!cancelled) setScoped({companyId,items:[],error:'Unable to load this company’s positions. Close and reopen the employee form to retry.'}) })
    return () => { cancelled = true }
  },[companyId])
  const scopedOptions = companyId ? (String(scoped?.companyId) === String(companyId) ? scoped.items : []) : options
  const {field, fieldState} = useController({control, name:'additionalPositionIds', defaultValue:[],
    rules:{validate:value => !value?.length || Boolean(primary) || 'Choose a primary position first.'}})
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const selected = Array.isArray(field.value) ? field.value.map(String) : []
  const available = useMemo(() => scopedOptions.filter(option => String(option.value) !== String(primary)),[scopedOptions,primary])
  const filtered = available.filter(option => option.label.toLowerCase().includes(query.toLowerCase().trim()))
  const selectedOptions = selected.map(id => scopedOptions.find(option => String(option.value) === id) || {value:id,label:`Position #${id} (unavailable)`})
  useEffect(() => {
    if (selected.includes(String(primary))) field.onChange(selected.filter(id => id !== String(primary)))
  },[primary, field.value])
  function toggle(value) {
    const id = String(value)
    field.onChange(selected.includes(id) ? selected.filter(value => value !== id) : [...selected, id])
  }
  return <div className="space-y-3">
    <Select label="Primary position" options={[{value:'',label:'None'},...scopedOptions]} {...primaryField} value={primary || ''} />
    {companyId && String(scoped?.companyId) !== String(companyId) && <p role="status" className="text-xs text-slate-500">Loading company positions…</p>}
    {String(scoped?.companyId) === String(companyId) && scoped?.error && <p role="alert" className="text-xs text-red-600">{scoped.error}</p>}
    <div>
      <p className="mb-1.5 text-xs font-semibold text-slate-600">Additional positions <span className="font-normal text-slate-400">(optional)</span></p>
      <div className="flex flex-wrap gap-1.5">{selectedOptions.map(option => <span key={option.value} className="inline-flex items-center gap-1 rounded-md bg-blue-50 px-2 py-1 text-xs font-medium text-blue-800">
        {option.label}<button type="button" aria-label={`Remove ${option.label}`} onClick={() => toggle(option.value)} className="rounded p-0.5 hover:bg-blue-100"><X size={13}/></button>
      </span>)}</div>
      <button type="button" disabled={!primary} aria-expanded={open} aria-controls="additional-position-options" onClick={() => setOpen(!open)}
        className="mt-2 flex w-full items-center justify-between rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-left text-sm text-slate-600 disabled:bg-slate-50 disabled:text-slate-400">
        {primary ? 'Select additional positions' : 'Choose a primary position first'}<ChevronDown size={16}/>
      </button>
      {open && primary && <div id="additional-position-options" className="mt-2 rounded-xl border border-slate-200 bg-white p-2 shadow-sm">
        <label className="flex items-center gap-2 rounded-lg border border-slate-200 px-2"><Search size={15} className="text-slate-400"/><input aria-label="Search additional positions" value={query} onChange={event => setQuery(event.target.value)} placeholder="Search positions…" className="min-w-0 flex-1 bg-transparent py-2 text-sm outline-none"/></label>
        <div className="mt-1 max-h-48 overflow-y-auto">{filtered.map(option => <label key={option.value} className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-2 text-sm text-slate-700 hover:bg-slate-50">
          <input type="checkbox" checked={selected.includes(String(option.value))} onChange={() => toggle(option.value)} className="accent-blue-600"/>{option.label}
        </label>)}{!filtered.length && <p className="p-3 text-xs text-slate-500">No matching positions. Add company-specific titles in Setup → Job Positions.</p>}</div>
      </div>}
      {fieldState.error && <p role="alert" className="mt-1 text-xs text-red-600">{fieldState.error.message}</p>}
      <p className="mt-2 text-xs text-slate-500">One employee account, multiple positions. Reporting manager and access permissions stay separate.</p>
    </div>
  </div>
}
