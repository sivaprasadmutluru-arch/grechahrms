import { useMemo, useState } from 'react'
import { Combobox as HeadlessCombobox } from '@headlessui/react'
import { ChevronDown, Check, Search, AlertCircle } from 'lucide-react'

export default function Combobox({
  options = [],
  value,
  onChange,
  placeholder = 'Select...',
  emptyText = 'No matches found',
  label,
  error,
  helperText,
  disabled = false,
  className = '',
}) {
  const [query, setQuery] = useState('')

  const normalized = useMemo(
    () => options.map((o) => (typeof o === 'string' ? { value: o, label: o } : o)),
    [options]
  )

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return normalized
    return normalized.filter((o) => {
      const hay = `${o.label ?? ''} ${o.sublabel ?? ''} ${o.searchText ?? ''}`.toLowerCase()
      return hay.includes(q)
    })
  }, [normalized, query])

  const selected = useMemo(
    () => normalized.find((o) => String(o.value) === String(value)) || null,
    [normalized, value]
  )

  return (
    <div className={`w-full ${className}`}>
      {label && <label className="mb-1.5 block text-[12.5px] font-medium text-[#334155]">{label}</label>}
      <HeadlessCombobox value={value ?? ''} onChange={onChange} disabled={disabled}>
        <div className="relative">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 z-10 h-4 w-4 -translate-y-1/2 text-[#94A3B8]"
            strokeWidth={1.75}
          />
          <HeadlessCombobox.Input
            className={`block h-[38px] w-full rounded-lg border bg-white pl-9 pr-9 text-[13.5px] text-[#0F172A] placeholder:text-[#94A3B8] transition-all duration-150 focus:outline-none disabled:cursor-not-allowed disabled:bg-[#F8FAFC] disabled:text-[#64748B] ${
              error
                ? 'border-[#FCA5A5] focus:border-[#DC2626] focus:ring-2 focus:ring-[#DC2626]/15'
                : 'border-[#CBD5E1] hover:border-[#94A3B8] focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15'
            }`}
            displayValue={() => selected?.label ?? ''}
            placeholder={selected ? '' : placeholder}
            onChange={(e) => setQuery(e.target.value)}
          />
          <HeadlessCombobox.Button className="absolute inset-y-0 right-0 flex items-center pr-2.5">
            <ChevronDown className="h-4 w-4 text-[#64748B]" strokeWidth={1.75} aria-hidden="true" />
          </HeadlessCombobox.Button>
          <HeadlessCombobox.Options
            anchor="bottom"
            className="ui-popover-in z-[60] mt-1 max-h-60 w-[var(--input-width)] overflow-auto rounded-xl border border-[#E2E8F0] bg-white py-1 text-[13.5px] shadow-lg shadow-slate-900/8 focus:outline-none"
          >
            {filtered.length === 0 && (
              <div className="px-3 py-2.5 text-center text-[13px] text-[#94A3B8]">{emptyText}</div>
            )}
            {filtered.map((o) => (
              <HeadlessCombobox.Option
                key={o.value}
                value={o.value}
                className={({ active }) =>
                  `relative cursor-pointer select-none py-2 pl-9 pr-3 transition-colors duration-100 ${
                    active ? 'bg-[#EFF6FF] text-[#1E3A8A]' : 'text-[#334155]'
                  }`
                }
              >
                {({ selected: isSelected }) => (
                  <>
                    <span className={`block truncate ${isSelected ? 'font-semibold text-[#1D4ED8]' : 'font-normal'}`}>
                      {o.label}
                    </span>
                    {o.sublabel && <span className="block truncate text-xs text-[#64748B]">{o.sublabel}</span>}
                    {isSelected && (
                      <span className="absolute inset-y-0 left-0 flex items-center pl-3 text-[#2563EB]">
                        <Check className="h-4 w-4" strokeWidth={2} />
                      </span>
                    )}
                  </>
                )}
              </HeadlessCombobox.Option>
            ))}
          </HeadlessCombobox.Options>
        </div>
      </HeadlessCombobox>
      {error && (
        <p className="mt-1 flex items-center gap-1 text-xs text-[#DC2626]">
          <AlertCircle className="h-3.5 w-3.5 shrink-0" strokeWidth={2} />
          <span>{error}</span>
        </p>
      )}
      {helperText && !error && <p className="mt-1 text-xs text-[#64748B]">{helperText}</p>}
    </div>
  )
}
