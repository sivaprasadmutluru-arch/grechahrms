import { memo } from 'react'

const VARIANTS = {
  default:   { pill: 'bg-[#F1F5F9] text-[#475569] border-[#E2E8F0]', dot: 'bg-[#64748B]' },
  secondary: { pill: 'bg-[#F1F5F9] text-[#475569] border-[#E2E8F0]', dot: 'bg-[#64748B]' },
  success:   { pill: 'bg-[#ECFDF5] text-[#047857] border-[#A7F3D0]', dot: 'bg-[#10B981]' },
  warning:   { pill: 'bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]', dot: 'bg-[#F59E0B]' },
  danger:    { pill: 'bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]', dot: 'bg-[#EF4444]' },
  primary:   { pill: 'bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE]', dot: 'bg-[#2563EB]' },
  accent:    { pill: 'bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE]', dot: 'bg-[#2563EB]' },
  info:      { pill: 'bg-[#F0F9FF] text-[#0369A1] border-[#BAE6FD]', dot: 'bg-[#0284C7]' },
}

function Badge({ label, variant = 'default', dot = true, className = '' }) {
  const style = VARIANTS[variant] || VARIANTS.default
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11.5px] font-medium leading-4 whitespace-nowrap ${style.pill} ${className}`}
    >
      {dot && <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${style.dot}`} aria-hidden="true" />}
      <span>{label}</span>
    </span>
  )
}

export default memo(Badge)
