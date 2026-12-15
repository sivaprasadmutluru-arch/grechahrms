import { Loader2 } from 'lucide-react'

const VARIANTS = {
  primary: 'bg-[#2563EB] text-white border border-transparent hover:bg-[#1D4ED8] shadow-[0_1px_2px_rgba(37,99,235,0.25)] focus-visible:ring-[#2563EB]/30',
  secondary: 'bg-white text-[#334155] border border-[#CBD5E1] hover:bg-[#F8FAFC] hover:border-[#94A3B8] hover:text-[#0F172A] shadow-[0_1px_2px_rgba(15,23,42,0.03)] focus-visible:ring-[#2563EB]/25',
  danger: 'bg-[#DC2626] text-white border border-transparent hover:bg-[#B91C1C] shadow-[0_1px_2px_rgba(220,38,38,0.22)] focus-visible:ring-[#DC2626]/30',
  ghost: 'bg-transparent text-[#475569] border border-transparent hover:bg-[#F1F5F9] hover:text-[#0F172A] focus-visible:ring-[#94A3B8]/30',
  success: 'bg-[#047857] text-white border border-transparent hover:bg-[#065F46] shadow-[0_1px_2px_rgba(4,120,87,0.22)] focus-visible:ring-[#047857]/30',
  warning: 'bg-[#D97706] text-white border border-transparent hover:bg-[#B45309] shadow-[0_1px_2px_rgba(217,119,6,0.22)] focus-visible:ring-[#D97706]/30',
  soft: 'bg-[#EFF6FF] text-[#1D4ED8] border border-[#BFDBFE] hover:bg-[#DBEAFE] focus-visible:ring-[#2563EB]/25',
}

const SIZES = {
  xs: 'h-7 px-2.5 text-xs gap-1',
  sm: 'h-8 px-3 text-[13px] gap-1.5',
  md: 'h-[38px] px-4 text-[13.5px] gap-2',
  lg: 'h-11 px-5 text-sm gap-2',
}

export default function Button({
  children,
  variant = 'primary',
  size = 'md',
  loading = false,
  className = '',
  ...props
}) {
  const base = 'inline-flex items-center justify-center font-medium rounded-lg transition-all duration-150 ease-out active:scale-[0.985] focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-1 disabled:opacity-55 disabled:cursor-not-allowed disabled:active:scale-100 cursor-pointer'
  return (
    <button
      className={`${base} ${VARIANTS[variant] || VARIANTS.primary} ${SIZES[size] || SIZES.md} ${className}`}
      disabled={loading || props.disabled}
      {...props}
    >
      {loading && <Loader2 className="h-4 w-4 shrink-0 animate-spin" strokeWidth={2} />}
      {children}
    </button>
  )
}
