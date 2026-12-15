import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Clock, X, Check } from 'lucide-react'

const HOURS_12 = ['01', '02', '03', '04', '05', '06', '07', '08', '09', '10', '11', '12']
const MINUTES_5 = ['00', '05', '10', '15', '20', '25', '30', '35', '40', '45', '50', '55']
const PRESETS = [
  { label: '09:00 AM', value: '09:00' },
  { label: '09:30 AM', value: '09:30' },
  { label: '01:00 PM', value: '13:00' },
  { label: '05:30 PM', value: '17:30' },
  { label: '06:00 PM', value: '18:00' },
  { label: '07:00 PM', value: '19:00' },
]

function parse24h(val) {
  const match = String(val || '').trim().match(/^(\d{1,2}):(\d{2})/)
  if (!match) return { hour12: '09', minute: '00', period: 'AM', valid: false }
  const h24 = Math.min(23, Math.max(0, Number(match[1])))
  const m = Math.min(59, Math.max(0, Number(match[2])))
  const period = h24 >= 12 ? 'PM' : 'AM'
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12
  return {
    hour12: String(h12).padStart(2, '0'),
    minute: String(m).padStart(2, '0'),
    period,
    valid: true,
  }
}

function to24h(hour12, minute, period) {
  let h = Number(hour12) % 12
  if (period === 'PM') h += 12
  return `${String(h).padStart(2, '0')}:${String(Math.min(59, Math.max(0, Number(minute) || 0))).padStart(2, '0')}`
}

export function formatTime12h(val) {
  const parsed = parse24h(val)
  if (!parsed.valid) return ''
  return `${parsed.hour12}:${parsed.minute} ${parsed.period}`
}

export default function TimePicker({
  id,
  value = '',
  onChange,
  placeholder = 'Select time',
  disabled = false,
  required = false,
  className = '',
}) {
  const [open, setOpen] = useState(false)
  const [coords, setCoords] = useState({ top: 0, left: 0, width: 296 })
  const triggerRef = useRef(null)
  const popoverRef = useRef(null)

  const parsed = useMemo(() => parse24h(value), [value])
  const [hour12, setHour12] = useState(parsed.hour12)
  const [minute, setMinute] = useState(parsed.minute)
  const [period, setPeriod] = useState(parsed.period)

  useEffect(() => {
    setHour12(parsed.hour12)
    setMinute(parsed.minute)
    setPeriod(parsed.period)
  }, [parsed.hour12, parsed.minute, parsed.period])

  function updatePosition() {
    if (!triggerRef.current) return
    const rect = triggerRef.current.getBoundingClientRect()
    const popW = Math.max(296, Math.min(320, rect.width + 40))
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

  function commit(nextH, nextM, nextP) {
    setHour12(nextH)
    setMinute(nextM)
    setPeriod(nextP)
    onChange?.(to24h(nextH, nextM, nextP))
  }

  const display = formatTime12h(value)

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
          className={`flex h-[40px] w-full items-center justify-between gap-2 rounded-lg border bg-white px-3 text-left text-[13.5px] transition-all duration-150 focus:outline-none disabled:cursor-not-allowed disabled:bg-[#F8FAFC] disabled:text-[#64748B] ${
            open
              ? 'border-[#2563EB] ring-2 ring-[#2563EB]/20'
              : 'border-[#CBD5E1] hover:border-[#94A3B8]'
          }`}
        >
          <span className={`flex items-center gap-2 truncate ${display ? 'font-medium text-[#0F172A]' : 'text-[#94A3B8]'}`}>
            <Clock className={`h-4 w-4 shrink-0 ${display ? 'text-[#2563EB]' : 'text-[#94A3B8]'}`} />
            <span className="tabular-nums">{display || placeholder}</span>
          </span>
          {!display && required && <span className="text-[11px] font-medium text-rose-500">Required</span>}
        </button>
        {Boolean(display && !disabled) && (
          <button
            type="button"
            aria-label="Clear time"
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
          aria-label="Choose time"
          style={{ top: coords.top, left: coords.left, width: coords.width }}
          className="fixed z-[140] rounded-xl border border-[#E2E8F0] bg-white p-3.5 shadow-xl shadow-slate-900/15"
        >
          {/* Selected preview + AM/PM toggle */}
          <div className="flex items-center justify-between gap-2 border-b border-[#F1F5F9] pb-2.5">
            <div className="flex items-baseline gap-1.5">
              <span className="text-lg font-bold tracking-tight text-[#0F172A] tabular-nums">
                {hour12}:{minute}
              </span>
              <span className="text-xs font-semibold text-[#2563EB]">{period}</span>
            </div>
            <div className="inline-flex rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-0.5">
              {['AM', 'PM'].map(p => (
                <button
                  key={p}
                  type="button"
                  onClick={() => commit(hour12, minute, p)}
                  className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${
                    period === p
                      ? 'bg-[#2563EB] text-white shadow-sm'
                      : 'text-[#64748B] hover:text-[#0F172A]'
                  }`}
                >
                  {p}
                </button>
              ))}
            </div>
          </div>

          {/* Quick shift presets */}
          <div className="mt-2.5">
            <p className="mb-1.5 text-[10.5px] font-semibold uppercase tracking-wider text-[#94A3B8]">Quick select</p>
            <div className="flex flex-wrap gap-1.5">
              {PRESETS.map(p => {
                const active = value === p.value
                return (
                  <button
                    key={p.value}
                    type="button"
                    onClick={() => {
                      const next = parse24h(p.value)
                      commit(next.hour12, next.minute, next.period)
                      setOpen(false)
                    }}
                    className={`rounded-md border px-2 py-1 text-[11px] font-medium transition-colors ${
                      active
                        ? 'border-[#2563EB] bg-[#EFF6FF] text-[#1D4ED8]'
                        : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#475569] hover:border-[#CBD5E1] hover:bg-white'
                    }`}
                  >
                    {p.label}
                  </button>
                )
              })}
            </div>
          </div>

          {/* Hour & Minute Grids */}
          <div className="mt-3 grid grid-cols-2 gap-3 border-t border-[#F1F5F9] pt-2.5">
            <div>
              <p className="mb-1.5 text-[10.5px] font-semibold uppercase tracking-wider text-[#94A3B8]">Hour</p>
              <div className="grid grid-cols-4 gap-1">
                {HOURS_12.map(h => (
                  <button
                    key={h}
                    type="button"
                    onClick={() => commit(h, minute, period)}
                    className={`rounded-md py-1.5 text-xs font-medium tabular-nums transition-colors ${
                      hour12 === h
                        ? 'bg-[#2563EB] text-white font-semibold'
                        : 'bg-[#F8FAFC] text-[#334155] hover:bg-[#EFF6FF] hover:text-[#2563EB]'
                    }`}
                  >
                    {h}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <p className="text-[10.5px] font-semibold uppercase tracking-wider text-[#94A3B8]">Min</p>
                <input
                  type="number"
                  min={0}
                  max={59}
                  aria-label="Exact minute"
                  value={minute}
                  onChange={e => {
                    const raw = e.target.value.replace(/\D/g, '').slice(0, 2)
                    if (raw === '') {
                      setMinute('00')
                      return
                    }
                    const clamped = String(Math.min(59, Number(raw))).padStart(2, '0')
                    commit(hour12, clamped, period)
                  }}
                  className="w-11 rounded border border-[#CBD5E1] px-1 py-0.5 text-center text-[11px] font-semibold text-[#0F172A] focus:border-[#2563EB] focus:outline-none"
                />
              </div>
              <div className="grid grid-cols-4 gap-1">
                {MINUTES_5.map(m => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => commit(hour12, m, period)}
                    className={`rounded-md py-1.5 text-xs font-medium tabular-nums transition-colors ${
                      minute === m
                        ? 'bg-[#2563EB] text-white font-semibold'
                        : 'bg-[#F8FAFC] text-[#334155] hover:bg-[#EFF6FF] hover:text-[#2563EB]'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="mt-3 flex items-center justify-end gap-2 border-t border-[#F1F5F9] pt-2.5">
            <button
              type="button"
              onClick={() => {
                commit(hour12, minute, period)
                setOpen(false)
              }}
              className="inline-flex items-center gap-1 rounded-lg bg-[#2563EB] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#1D4ED8]"
            >
              <Check className="h-3.5 w-3.5" />
              Done
            </button>
          </div>
        </div>,
        document.body
      )}
    </>
  )
}
