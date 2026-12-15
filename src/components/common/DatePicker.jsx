import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Calendar, ChevronLeft, ChevronRight, X } from 'lucide-react'

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
]
const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa']

function parseDate(val) {
  const match = String(val || '').trim().match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (!match) return null
  return { year: Number(match[1]), month: Number(match[2]) - 1, day: Number(match[3]) }
}

function toIsoDate(year, monthIdx, day) {
  return `${year}-${String(monthIdx + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

function todayIso() {
  const d = new Date()
  return toIsoDate(d.getFullYear(), d.getMonth(), d.getDate())
}

export function formatDateDisplay(val) {
  const parsed = parseDate(val)
  if (!parsed) return ''
  return `${String(parsed.day).padStart(2, '0')} ${MONTHS[parsed.month].slice(0, 3)} ${parsed.year}`
}

export default function DatePicker({
  id,
  value = '',
  onChange,
  min,
  max,
  placeholder = 'Select date',
  disabled = false,
  className = '',
}) {
  const [open, setOpen] = useState(false)
  const [coords, setCoords] = useState({ top: 0, left: 0, width: 292 })
  const triggerRef = useRef(null)
  const popoverRef = useRef(null)

  const parsed = useMemo(() => parseDate(value), [value])
  const now = new Date()
  const [viewYear, setViewYear] = useState(parsed?.year ?? now.getFullYear())
  const [viewMonth, setViewMonth] = useState(parsed?.month ?? now.getMonth())

  useEffect(() => {
    if (parsed) {
      setViewYear(parsed.year)
      setViewMonth(parsed.month)
    }
  }, [parsed?.year, parsed?.month])

  function updatePosition() {
    if (!triggerRef.current) return
    const rect = triggerRef.current.getBoundingClientRect()
    const popW = 296
    const popH = 328
    const spaceBelow = window.innerHeight - rect.bottom
    const top = spaceBelow >= popH + 10 ? rect.bottom + 6 : Math.max(12, rect.top - popH - 6)
    const left = Math.min(window.innerWidth - popW - 12, Math.max(12, rect.left))
    setCoords({ top, left, width: popW })
  }

  useEffect(() => {
    if (!open) return
    updatePosition()
    function onDocClick(e) {
      if (triggerRef.current?.contains(e.target) || popoverRef.current?.contains(e.target)) return
      setOpen(false)
    }
    function onKey(e) {
      if (e.key === 'Escape') setOpen(false)
    }
    window.addEventListener('resize', updatePosition)
    window.addEventListener('scroll', updatePosition, true)
    document.addEventListener('mousedown', onDocClick)
    document.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('resize', updatePosition)
      window.removeEventListener('scroll', updatePosition, true)
      document.removeEventListener('mousedown', onDocClick)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  function shiftMonth(delta) {
    const next = new Date(viewYear, viewMonth + delta, 1)
    setViewYear(next.getFullYear())
    setViewMonth(next.getMonth())
  }

  const firstDayOfWeek = new Date(viewYear, viewMonth, 1).getDay()
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate()
  const cells = Array.from({ length: firstDayOfWeek + daysInMonth }, (_, i) =>
    i < firstDayOfWeek ? null : i - firstDayOfWeek + 1
  )
  const today = todayIso()
  const display = formatDateDisplay(value)

  return (
    <>
      <div className={`relative flex items-center ${className}`}>
        <button
          ref={triggerRef}
          id={id}
          type="button"
          disabled={disabled}
          aria-haspopup="dialog"
          aria-expanded={open}
          onClick={() => !disabled && setOpen(v => !v)}
          className={`flex h-[38px] w-full items-center justify-between gap-2 rounded-lg border bg-white px-3 text-left text-[13.5px] transition-all duration-150 focus:outline-none disabled:cursor-not-allowed disabled:bg-[#F8FAFC] disabled:text-[#64748B] ${
            open
              ? 'border-[#2563EB] ring-2 ring-[#2563EB]/20'
              : 'border-[#CBD5E1] hover:border-[#94A3B8]'
          }`}
        >
          <span className={`flex items-center gap-2 truncate ${display ? 'font-medium text-[#0F172A]' : 'text-[#94A3B8]'}`}>
            <Calendar className={`h-4 w-4 shrink-0 ${display ? 'text-[#2563EB]' : 'text-[#94A3B8]'}`} />
            <span className="tabular-nums">{display || placeholder}</span>
          </span>
        </button>
        {Boolean(display && !disabled) && (
          <button
            type="button"
            aria-label="Clear date"
            onClick={e => {
              e.stopPropagation()
              onChange?.('')
            }}
            className="absolute right-2.5 grid h-5 w-5 place-items-center rounded-full text-[#94A3B8] hover:bg-[#F1F5F9] hover:text-[#475569]"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {open && createPortal(
        <div
          ref={popoverRef}
          role="dialog"
          aria-label="Choose date"
          style={{ top: coords.top, left: coords.left, width: coords.width }}
          className="fixed z-[140] rounded-xl border border-[#E2E8F0] bg-white p-3.5 shadow-xl shadow-slate-900/15"
        >
          {/* Month / Year Header */}
          <div className="flex items-center justify-between gap-2 pb-2.5">
            <button
              type="button"
              aria-label="Previous month"
              onClick={() => shiftMonth(-1)}
              className="grid h-7 w-7 place-items-center rounded-lg border border-[#E2E8F0] text-[#475569] hover:bg-[#F8FAFC] hover:text-[#0F172A]"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <div className="flex items-center gap-1.5">
              <select
                aria-label="Month"
                value={viewMonth}
                onChange={e => setViewMonth(Number(e.target.value))}
                className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-1 text-xs font-semibold text-[#0F172A] focus:border-[#2563EB] focus:outline-none"
              >
                {MONTHS.map((m, idx) => (
                  <option key={m} value={idx}>{m.slice(0, 3)}</option>
                ))}
              </select>
              <select
                aria-label="Year"
                value={viewYear}
                onChange={e => setViewYear(Number(e.target.value))}
                className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-1 text-xs font-semibold text-[#0F172A] focus:border-[#2563EB] focus:outline-none"
              >
                {Array.from({ length: 15 }, (_, i) => now.getFullYear() - 7 + i).map(y => (
                  <option key={y} value={y}>{y}</option>
                ))}
              </select>
            </div>
            <button
              type="button"
              aria-label="Next month"
              onClick={() => shiftMonth(1)}
              className="grid h-7 w-7 place-items-center rounded-lg border border-[#E2E8F0] text-[#475569] hover:bg-[#F8FAFC] hover:text-[#0F172A]"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          {/* Weekday labels */}
          <div className="grid grid-cols-7 gap-1 border-t border-[#F1F5F9] pt-2 text-center">
            {WEEKDAYS.map(w => (
              <span key={w} className="text-[11px] font-semibold text-[#94A3B8]">{w}</span>
            ))}
          </div>

          {/* Calendar grid */}
          <div className="mt-1 grid grid-cols-7 gap-1">
            {cells.map((day, idx) => {
              if (!day) return <div key={`e-${idx}`} />
              const iso = toIsoDate(viewYear, viewMonth, day)
              const isSelected = value === iso
              const isToday = iso === today
              const isDisabled = Boolean((min && iso < min) || (max && iso > max))
              return (
                <button
                  key={iso}
                  type="button"
                  disabled={isDisabled}
                  onClick={() => {
                    onChange?.(iso)
                    setOpen(false)
                  }}
                  className={`flex h-8 w-8 items-center justify-center rounded-full text-xs font-medium tabular-nums transition-colors ${
                    isSelected
                      ? 'bg-[#2563EB] font-semibold text-white'
                      : isToday
                      ? 'ring-1 ring-[#2563EB] text-[#2563EB] font-semibold hover:bg-[#EFF6FF]'
                      : isDisabled
                      ? 'cursor-not-allowed text-[#CBD5E1]'
                      : 'text-[#334155] hover:bg-[#EFF6FF] hover:text-[#2563EB]'
                  }`}
                >
                  {day}
                </button>
              )
            })}
          </div>

          <div className="mt-2.5 flex items-center justify-between border-t border-[#F1F5F9] pt-2">
            <button
              type="button"
              onClick={() => {
                onChange?.('')
                setOpen(false)
              }}
              className="text-xs font-medium text-[#64748B] hover:text-[#0F172A]"
            >
              Clear
            </button>
            <button
              type="button"
              disabled={Boolean((min && today < min) || (max && today > max))}
              onClick={() => {
                onChange?.(today)
                setOpen(false)
              }}
              className="rounded-md bg-[#EFF6FF] px-2.5 py-1 text-xs font-semibold text-[#2563EB] hover:bg-[#DBEAFE] disabled:opacity-40"
            >
              Today
            </button>
          </div>
        </div>,
        document.body
      )}
    </>
  )
}
