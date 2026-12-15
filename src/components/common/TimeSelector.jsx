import { ChevronDown } from 'lucide-react'
import { splitTimeValue, updateTimeValue } from '../../utils/timeSelector'

const HOURS = Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, '0'))
const MINUTES = Array.from({ length: 60 }, (_, i) => String(i).padStart(2, '0'))

export default function TimeSelector({ id, label, value, onChange, disabled = false, hideLabel = false }) {
  const parts = splitTimeValue(value)
  const select = (field, options, placeholder) => (
    <div className={`relative min-w-0 ${field === 'period' ? 'flex-[1.25]' : 'flex-1'}`}>
      <select
        id={field === 'hour' ? id : `${id}-${field}`}
        value={parts[field]}
        disabled={disabled}
        aria-label={`${label} ${field === 'period' ? 'AM or PM' : field}`}
        onChange={event => onChange(updateTimeValue(value, field, event.target.value))}
        className={`w-full cursor-pointer appearance-none rounded-md py-1.5 pl-1.5 pr-4 text-center text-[13.5px] font-medium tabular-nums outline-none transition-colors duration-150 focus:bg-[#EFF6FF] focus:ring-2 focus:ring-[#2563EB]/25 disabled:cursor-default disabled:text-[#64748B] ${
          field === 'period' ? 'bg-[#EFF6FF] text-[#1D4ED8] disabled:bg-[#F1F5F9]' : 'bg-transparent text-[#0F172A]'
        }`}
      >
        {placeholder && <option value="" disabled>{placeholder}</option>}
        {options.map(option => <option key={option} value={option}>{option}</option>)}
      </select>
      {!disabled && <ChevronDown className="pointer-events-none absolute right-0.5 top-1/2 h-3 w-3 -translate-y-1/2 text-[#64748B]" aria-hidden="true" />}
    </div>
  )
  return (
    <div className="min-w-0">
      <label htmlFor={id} className={`mb-1.5 block text-[12.5px] font-medium text-[#334155] ${hideLabel ? 'lg:sr-only' : ''}`}>{label}</label>
      <div
        role="group"
        aria-label={label}
        className={`flex h-[38px] w-full min-w-0 items-center gap-0.5 rounded-lg border px-1 transition-all duration-150 ${
          disabled ? 'border-transparent bg-[#F8FAFC]' : 'border-[#CBD5E1] bg-white hover:border-[#94A3B8] focus-within:border-[#2563EB] focus-within:ring-2 focus-within:ring-[#2563EB]/15'
        }`}
      >
        {disabled && !value ? <span id={id} className="px-2 text-sm text-[#94A3B8]">—</span> : (
          <>
            {select('hour', HOURS, 'HH')}
            <span className="text-sm font-semibold text-[#94A3B8]" aria-hidden="true">:</span>
            {select('minute', MINUTES, 'MM')}
            {select('period', ['AM', 'PM'])}
          </>
        )}
      </div>
    </div>
  )
}
