import { useCallback, useEffect, useState, useSyncExternalStore, Suspense } from 'react'
import { Dialog, DialogPanel, DialogTitle } from '@headlessui/react'
import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useDispatch, useSelector } from 'react-redux'
import Sidebar from './Sidebar'
import Topbar from './Topbar'
import MobileBottomNav from './MobileBottomNav'
import { PageSkeleton } from '../common/Skeleton'
import { selectIsAuthenticated, selectRoles, selectUser, fetchMe } from '../../features/auth/authSlice'
import { fetchMyCompany, fetchMyCompanyInfo } from '../../features/companies/companiesSlice'
import { fetchUnreadCount } from '../../features/notifications/notificationsSlice'
import UnresolvedRegularisationReminder from '../../features/attendance/UnresolvedRegularisationReminder'
import LatePunchReasonDialog from '../../features/attendance/LatePunchReasonDialog'
import ChatbotWidget from './ChatbotWidget'
import QuickStartTour from './QuickStartTour'
import IosInstallPrompt from './IosInstallPrompt'
import AnnouncementAlert from '../../features/announcements/AnnouncementAlert'
import CheckoutReminder from '../../features/attendance/CheckoutReminder'

const wideNavigation = window.matchMedia('(min-width: 64rem)')

function subscribeToNavigationWidth(callback) {
  wideNavigation.addEventListener('change', callback)
  return () => wideNavigation.removeEventListener('change', callback)
}

export default function AppLayout() {
  const location = useLocation()
  const showDesktopSidebar = useSyncExternalStore(subscribeToNavigationWidth, () => wideNavigation.matches)
  const [navigationLocation, setNavigationLocation] = useState(null)
  const navigationOpen = !showDesktopSidebar && navigationLocation === location
  useEffect(() => {
    if (showDesktopSidebar) setNavigationLocation(null)
  }, [showDesktopSidebar])

  const openNavigation = useCallback(() => setNavigationLocation(location), [location])
  const closeNavigation = useCallback(() => setNavigationLocation(null), [])

  const dispatch = useDispatch()
  const isAuthenticated = useSelector(selectIsAuthenticated)
  const roles = useSelector(selectRoles)
  const user = useSelector(selectUser)
  const selectedCompanyId = useSelector(s => s.auth.selectedCompanyId)
  const branchFilter = useSelector(s => s.auth.enterpriseBranchFilter)
  const hasPunchReasonPrompt = useSelector(s => Boolean(s.ess.punchReasonPrompt))
  const userId = user?.id ?? user?.userId

  useEffect(() => {
    if (isAuthenticated) {
      dispatch(fetchMe())
    }
  }, [dispatch, isAuthenticated])

  // Poll unread notification count every 2 minutes so the bell badge stays current.
  useEffect(() => {
    if (!isAuthenticated) return
    dispatch(fetchUnreadCount())
    const interval = setInterval(() => dispatch(fetchUnreadCount()), 120000)
    return () => clearInterval(interval)
  }, [dispatch, isAuthenticated])

  // Bootstrap current user's company so useCurrency works on any page after refresh.
  useEffect(() => {
    const isPlatformAdmin = roles.includes('PLATFORM_SUPER_ADMIN')
    const isAdminRole = roles.some(r => ['SUPER_ADMIN', 'ACCOUNT_MANAGER', 'COMPANY_ADMIN', 'ENTERPRISE_ADMIN', 'BRANCH_ADMIN'].includes(r))
    if (!isAuthenticated || isPlatformAdmin) return
    const companyId = selectedCompanyId || user?.companyId
    if (isAdminRole && companyId) {
      dispatch(fetchMyCompany(companyId))
    } else if (user?.companyId) {
      dispatch(fetchMyCompanyInfo())
    }
  }, [dispatch, isAuthenticated, user?.companyId, selectedCompanyId, roles])

  if (!isAuthenticated) return <Navigate to="/login" replace />
  if (user?.mustChangePassword) return <Navigate to="/change-password-required" replace />
  return (
    <div className="pwa-safe-shell flex h-dvh overflow-hidden bg-[#F5F7FA] text-[#0F172A]">
      {showDesktopSidebar && <Sidebar />}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <Topbar
          onOpenNavigation={showDesktopSidebar ? undefined : openNavigation}
          navigationOpen={navigationOpen}
        />
        <main className="pwa-safe-main flex-1 min-w-0 overflow-auto px-4 pb-24 pt-4 sm:px-6 sm:pt-5 lg:pb-6 xl:px-7 xl:py-6">
          <div key={location.pathname} className="ui-page-enter min-h-full">
            <Suspense fallback={<PageSkeleton />}>
              <Outlet />
            </Suspense>
          </div>
        </main>
        <MobileBottomNav />
      </div>
      <Dialog open={navigationOpen} onClose={closeNavigation} className="relative z-50">
        <div className="ui-backdrop-in fixed inset-0 bg-slate-900/50 backdrop-blur-[2px]" aria-hidden="true" />
        <div className="fixed inset-0 flex">
          <DialogPanel className="h-full max-w-full">
            <DialogTitle className="sr-only">Main navigation</DialogTitle>
            <Sidebar onClose={closeNavigation} />
          </DialogPanel>
        </div>
      </Dialog>
      {roles.includes('EMPLOYEE') && <UnresolvedRegularisationReminder suspended={hasPunchReasonPrompt} />}
      <LatePunchReasonDialog />
      {userId != null && <CheckoutReminder userId={userId} key={`checkout:${userId}:${selectedCompanyId || user.companyId || ''}:${branchFilter || ''}`} />}
      {userId != null && <AnnouncementAlert key={`${userId}:${selectedCompanyId || user.companyId || ''}:${branchFilter || ''}`} />}
      <ChatbotWidget />
      <QuickStartTour user={user} roles={roles} />
      <IosInstallPrompt />
    </div>
  )
}
