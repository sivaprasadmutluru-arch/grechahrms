import { forwardRef } from 'react'
import { AlertCircle, ChevronDown } from 'lucide-react'

const Select = forwardRef(function Select(
  { label, error, helperText, options = [], placeholder, className = '', ...props },
  ref
) {
  return (
    <div className="w-full">
      {label && (
        <label htmlFor={props.id} className="mb-1.5 block text-[12.5px] font-medium text-[#334155]">
          {label}
          {props.required && <span className="ml-0.5 text-[#DC2626]">*</span>}
        </label>
      )}
      <div className="relative">
        <select
          ref={ref}
          className={`block h-[38px] w-full appearance-none rounded-lg border bg-white pl-3 pr-9 text-[13.5px] text-[#0F172A] transition-all duration-150 focus:outline-none disabled:cursor-not-allowed disabled:bg-[#F8FAFC] disabled:text-[#64748B] ${
            error
              ? 'border-[#FCA5A5] focus:border-[#DC2626] focus:ring-2 focus:ring-[#DC2626]/15'
              : 'border-[#CBD5E1] hover:border-[#94A3B8] focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15'
          } ${className}`}
          {...props}
        >
          {placeholder && <option value="">{placeholder}</option>}
          {options.map((opt) => (
            <option key={opt.value ?? opt} value={opt.value ?? opt}>
              {opt.label ?? opt}
            </option>
          ))}
        </select>
        <ChevronDown
          className="pointer-events-none absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]"
          strokeWidth={1.75}
        />
      </div>
      {error && (
        <p className="mt-1 flex items-center gap-1 text-xs text-[#DC2626]">
          <AlertCircle className="h-3.5 w-3.5 shrink-0" strokeWidth={2} />
          <span>{error}</span>
        </p>
      )}
      {helperText && !error && <p className="mt-1 text-xs text-[#64748B]">{helperText}</p>}
    </div>
  )
})

export default Select
