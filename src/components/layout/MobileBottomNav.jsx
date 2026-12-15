import { NavLink } from 'react-router-dom'
import { Home, Clock, CalendarDays, Receipt, BarChart3 } from 'lucide-react'

const MOBILE_TABS = [
  { to: '/dashboard', label: 'Home', Icon: Home, end: true },
  { to: '/attendance/calendar', label: 'Attendance', Icon: Clock },
  { to: '/leave', label: 'Leave', Icon: CalendarDays },
  { to: '/payroll/payslips', label: 'Payslips', Icon: Receipt },
  { to: '/performance', label: 'Performance', Icon: BarChart3 },
]

export default function MobileBottomNav() {
  return (
    <nav
      aria-label="Mobile quick navigation"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-[#E2E8F0] bg-white/95 backdrop-blur-xl shadow-[0_-4px_20px_rgba(15,23,42,0.06)] lg:hidden"
      style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
    >
      <div className="mx-auto grid max-w-lg grid-cols-5 px-1 py-1.5">
        {MOBILE_TABS.map(({ to, label, Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) =>
              `relative flex flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 text-[10.5px] font-semibold transition-colors ${
                isActive ? 'text-[#2563EB]' : 'text-[#64748B] hover:text-[#0F172A]'
              }`
            }
          >
            {({ isActive }) => (
              <>
                <span
                  className={`flex h-7 w-11 items-center justify-center rounded-full transition-colors ${
                    isActive ? 'bg-[#EFF6FF] text-[#2563EB]' : ''
                  }`}
                >
                  <Icon className="h-[18px] w-[18px]" strokeWidth={isActive ? 2.3 : 1.85} />
                </span>
                <span className="truncate">{label}</span>
              </>
            )}
          </NavLink>
        ))}
      </div>
    </nav>
  )
}
