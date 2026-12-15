import { memo } from 'react'
import { TrendingUp, TrendingDown } from 'lucide-react'
import Card from './Card'

const COLORS = {
  blue:    'bg-[#EFF6FF] text-[#2563EB] ring-1 ring-[#DBEAFE]',
  indigo:  'bg-[#EFF6FF] text-[#2563EB] ring-1 ring-[#DBEAFE]',
  emerald: 'bg-[#ECFDF5] text-[#047857] ring-1 ring-[#A7F3D0]',
  amber:   'bg-[#FFFBEB] text-[#B45309] ring-1 ring-[#FDE68A]',
  red:     'bg-[#FEF2F2] text-[#B91C1C] ring-1 ring-[#FECACA]',
  violet:  'bg-[#EFF6FF] text-[#1D4ED8] ring-1 ring-[#BFDBFE]',
  slate:   'bg-[#F1F5F9] text-[#475569] ring-1 ring-[#E2E8F0]',
}

function StatCard({ title, value, icon: Icon, trend, trendLabel, color = 'blue', onClick }) {
  return (
    <Card onClick={onClick} className="hover:border-[#CBD5E1]">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[12.5px] font-medium text-[#64748B]">{title}</p>
          <p className="mt-1.5 text-[24px] font-semibold tracking-tight text-[#0F172A] tabular-nums leading-none">
            {value}
          </p>
          {trendLabel && (
            <div
              className={`mt-2 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11.5px] font-medium ${
                trend >= 0
                  ? 'bg-[#ECFDF5] text-[#047857]'
                  : 'bg-[#FEF2F2] text-[#B91C1C]'
              }`}
            >
              {trend >= 0
                ? <TrendingUp className="h-3 w-3" strokeWidth={2} />
                : <TrendingDown className="h-3 w-3" strokeWidth={2} />}
              <span>{trendLabel}</span>
            </div>
          )}
        </div>
        {Icon && (
          <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${COLORS[color] || COLORS.blue}`}>
            <Icon className="h-5 w-5" strokeWidth={1.75} />
          </div>
        )}
      </div>
    </Card>
  )
}

export default memo(StatCard)
