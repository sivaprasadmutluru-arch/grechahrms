import { useCallback, useMemo } from 'react'
import { Menu, Bell, HelpCircle, Home, ChevronRight } from 'lucide-react'
import { useSelector } from 'react-redux'
import { useNavigate, useLocation } from 'react-router-dom'
import Avatar from '../common/Avatar'
import useAuth from '../../hooks/useAuth'
import CompanySwitcher from './CompanySwitcher'
import BranchSwitcher from './BranchSwitcher'
import GlobalSearch from './GlobalSearch'
import { API_BASE_URL } from '../../config/constants'
import { getProfileDisplayName } from '../../utils/profileDisplayName'

function useBreadcrumb() {
  const { pathname } = useLocation()
  return useMemo(() => {
    const parts = pathname.split('/').filter(Boolean)
    return parts.map((p, i) => ({
      label: p.replace(/-/g, ' ').replace(/\b\w/g, c => c.toUpperCase()),
      path: '/' + parts.slice(0, i + 1).join('/'),
    }))
  }, [pathname])
}

export default function Topbar({ onOpenNavigation, navigationOpen }) {
  const auth = useAuth()
  const { user } = auth
  const displayName = getProfileDisplayName(user)
  const navigate = useNavigate()
  const unreadCount = useSelector(s => s.notifications?.unreadCount || 0)
  const breadcrumbs = useBreadcrumb()

  const profilePath = useMemo(() => (
    auth.isPlatformAdmin?.() || auth.isEnterpriseAdmin?.() || auth.isBranchAdmin?.()
    || auth.isHRManager?.() || auth.isAccountant?.() || auth.isDeptManager?.() || auth.isTeamLead?.()
  ) ? '/admin/profile' : '/employees/me', [auth])

  const avatarSrc = useMemo(() => (
    user?.photoPath
      ? (user.photoPath.startsWith('http')
          ? user.photoPath
          : `${API_BASE_URL.replace('/api', '')}/media/${user.photoPath.replace(/^\//, '')}`)
      : null
  ), [user?.photoPath])

  const goHome = useCallback(() => navigate('/dashboard'), [navigate])
  const goHelp = useCallback(() => navigate('/help'), [navigate])
  const goNotifications = useCallback(() => navigate('/notifications'), [navigate])
  const goProfile = useCallback(() => navigate(profilePath), [navigate, profilePath])

  const showCompanySwitcher = auth.isPlatformAdmin?.() || auth.isSuperAdmin?.() || auth.isAccountManager?.()
  const showBranchSwitcher = !showCompanySwitcher && auth.isEnterpriseAdmin?.()

  return (
    <header className="flex h-[60px] shrink-0 items-center justify-between gap-3 border-b border-[#E2E8F0] bg-white px-3 sm:px-5 xl:px-7">
      <div className="flex min-w-0 flex-1 items-center gap-2">
        {onOpenNavigation && (
          <button
            type="button"
            onClick={onOpenNavigation}
            aria-label="Open navigation"
            aria-expanded={navigationOpen}
            aria-haspopup="dialog"
            className="grid size-9 shrink-0 place-items-center rounded-lg text-[#475569] transition-colors duration-150 hover:bg-[#F1F5F9] hover:text-[#0F172A]"
          >
            <Menu className="h-5 w-5" strokeWidth={1.75} />
          </button>
        )}
        <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1.5 overflow-hidden text-[13.5px]">
          <button
            type="button"
            onClick={goHome}
            className="hidden shrink-0 items-center gap-1.5 rounded-md px-1.5 py-1 text-[#64748B] transition-colors duration-150 hover:bg-[#F1F5F9] hover:text-[#2563EB] md:inline-flex"
            title="Dashboard"
          >
            <Home className="h-3.5 w-3.5" strokeWidth={1.8} />
            <span className="font-medium">HR Portal</span>
          </button>
          {breadcrumbs.map((b, i) => {
            const isLast = i === breadcrumbs.length - 1
            return (
              <span
                key={b.path}
                className={`min-w-0 items-center gap-1.5 ${isLast ? 'flex' : 'hidden md:flex'}`}
              >
                <ChevronRight
                  className={`h-3.5 w-3.5 shrink-0 text-[#CBD5E1] ${i === 0 ? 'hidden md:block' : 'hidden md:block'}`}
                  strokeWidth={2}
                />
                <button
                  type="button"
                  title={b.label}
                  onClick={() => navigate(b.path)}
                  className={`min-w-0 truncate rounded-md px-1 py-0.5 transition-colors duration-150 ${
                    isLast
                      ? 'font-semibold text-[#0F172A]'
                      : 'font-medium text-[#64748B] hover:text-[#2563EB]'
                  }`}
                >
                  {b.label}
                </button>
              </span>
            )
          })}
        </nav>
      </div>

      <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
        <GlobalSearch />
        {showCompanySwitcher && <CompanySwitcher />}
        {showBranchSwitcher && <BranchSwitcher />}

        <button
          type="button"
          onClick={goHelp}
          className="grid size-9 place-items-center rounded-lg text-[#475569] transition-colors duration-150 hover:bg-[#EFF6FF] hover:text-[#2563EB]"
          title="Help Center"
          aria-label="Open Help"
        >
          <HelpCircle className="h-[18px] w-[18px]" strokeWidth={1.75} />
        </button>

        <button
          type="button"
          onClick={goNotifications}
          aria-label="Notifications"
          title="Notifications"
          className="relative grid size-9 place-items-center rounded-lg text-[#475569] transition-colors duration-150 hover:bg-[#EFF6FF] hover:text-[#2563EB]"
        >
          <Bell className="h-[18px] w-[18px]" strokeWidth={1.75} />
          {unreadCount > 0 && (
            <span className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#DC2626] px-1 text-[10px] font-bold leading-none text-white ring-2 ring-white tabular-nums">
              {unreadCount > 99 ? '99+' : unreadCount}
            </span>
          )}
        </button>

        <div className="mx-0.5 hidden h-6 w-px bg-[#E2E8F0] sm:block" aria-hidden="true" />

        <button
          type="button"
          className="flex h-9 items-center gap-2 rounded-lg pl-1 pr-2 transition-colors duration-150 hover:bg-[#F1F5F9]"
          onClick={goProfile}
          aria-label="My Profile"
        >
          <Avatar name={displayName} src={avatarSrc} size="sm" className="shrink-0 ring-1 ring-[#E2E8F0]" />
          <span className="hidden max-w-36 truncate text-[13.5px] font-medium text-[#0F172A] lg:block">
            {displayName}
          </span>
        </button>
      </div>
    </header>
  )
}
