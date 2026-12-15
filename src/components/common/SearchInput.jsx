import { useState, useEffect, useCallback } from 'react'
import { Search, X } from 'lucide-react'

export default function SearchInput({ placeholder = 'Search...', onSearch, delay = 300, className = '' }) {
  const [value, setValue] = useState('')

  useEffect(() => {
    const timer = setTimeout(() => onSearch?.(value), delay)
    return () => clearTimeout(timer)
  }, [value, delay, onSearch])

  const handleClear = useCallback(() => {
    setValue('')
    onSearch?.('')
  }, [onSearch])

  return (
    <div className={`relative ${className}`}>
      <Search
        className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#94A3B8]"
        strokeWidth={1.75}
      />
      <input
        value={value}
        onChange={e => setValue(e.target.value)}
        placeholder={placeholder}
        className="block h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white pl-9 pr-8 text-[13.5px] text-[#0F172A] placeholder:text-[#94A3B8] transition-all duration-150 hover:border-[#94A3B8] focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/15"
      />
      {value && (
        <button
          type="button"
          onClick={handleClear}
          aria-label="Clear search"
          className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-[#94A3B8] transition-colors hover:bg-[#F1F5F9] hover:text-[#475569]"
        >
          <X className="h-3.5 w-3.5" strokeWidth={2} />
        </button>
      )}
    </div>
  )
}
