import { useCallback, useEffect, useMemo, useState } from 'react'
import { NavLink, useLocation, useNavigate } from 'react-router-dom'
import {
  Home, Building2, Building, Users, Clock, CalendarDays,
  Banknote, Archive, Folder, UserPlus, BarChart3,
  LogIn, LogOut, Ticket, FileText, ShieldCheck, PieChart,
  Bell, PanelLeftClose, PanelLeftOpen, Settings, Receipt,
  ChevronDown, Megaphone, ScanFace, Fingerprint, MapPinHouse, Smile,
} from 'lucide-react'
import { useSelector } from 'react-redux'
import useAuth from '../../hooks/useAuth'
import Avatar from '../common/Avatar'
import ConfirmModal from '../common/ConfirmModal'
import { APP_NAME, API_BASE_URL } from '../../config/constants'
import { selectPlatformCompanies } from '../../features/platform/platformSlice'
import api from '../../services/api'
import { getProfileDisplayName } from '../../utils/profileDisplayName'

// ─── Collapsible nav groups ────────────────────────────────────────────────────

const EMPLOYEE_GROUP = {
  label: 'Employee',
  icon: Users,
  group: 'employee',
  children: [
    { label: 'My Profile',           to: '/employees/me' },
    { label: 'Employees',            to: '/employees' },
    { label: 'Document Requests',    to: '/documents/requests' },
    { label: 'Expiry & HR Letters',  to: '/documents/hub' },
    { label: 'Disciplinary Actions', to: '/disciplinary-actions' },
    { label: 'Bonus Points',         to: '/bonus-points' },
    { label: 'Employee Notes',       to: '/employee-notes' },
    { label: 'Employee Settings',    to: '/employee-settings' },
    { label: 'Policies',             to: '/policies' },
    { label: 'Org Chart',            to: '/org-chart' },
  ],
}

// Admin roles may not have an employee record — profile points to account page
const ADMIN_EMPLOYEE_GROUP = {
  ...EMPLOYEE_GROUP,
  children: [
    { label: 'My Profile',           to: '/admin/profile' },
    ...EMPLOYEE_GROUP.children.slice(1),
  ],
}

const COMPANY_GROUP = {
  label: 'Company',
  icon: Building2,
  group: 'company',
  children: [
    { label: 'Settings',         to: '/companies/settings' },
    { label: 'Email Templates',  to: '/companies/email-templates' },
    { label: 'Email Logs',       to: '/companies/email-logs' },
  ],
}

const ATTENDANCE_GROUP = {
  label: 'Attendance',
  icon: Clock,
  group: 'attendance',
  children: [
    { label: 'Dashboard',          to: '/attendance/dashboard' },
    { label: 'Attendance',         to: '/attendance' },
    { label: 'Calendar',           to: '/attendance/calendar' },
    { label: 'My Team Attendance', to: '/attendance/my-team' },
    { label: 'Register',           to: '/attendance/register' },
    { label: 'Work Records',       to: '/attendance/work-records' },
    { label: 'Regularisation',     to: '/attendance/regularisation' },
    { label: 'Report Schedules',    to: '/attendance/report-schedules' },
    { label: 'Shift Allocations',  to: '/attendance/shift-allocations' },
    { label: 'Rotating Shifts',    to: '/attendance/rotating-shifts' },
    { label: 'Settings',           to: '/attendance/settings' },
  ],
}

// For roles that don't have Work Records access
const ATTENDANCE_GROUP_BASIC = {
  ...ATTENDANCE_GROUP,
  children: ATTENDANCE_GROUP.children.filter(c =>
    ['Dashboard', 'Attendance', 'Calendar', 'My Team Attendance'].includes(c.label)
  ),
}

const LEAVE_GROUP = {
  label: 'Leave',
  icon: CalendarDays,
  group: 'leave',
  children: [
    { label: 'Dashboard',       to: '/leave/dashboard' },
    { label: 'Leave Requests',  to: '/leave' },
    { label: 'Leave Balance',   to: '/leave/balance' },
    { label: 'Allocations',     to: '/leave/allocations' },
    { label: 'Leave Types',          to: '/leave/types' },
    { label: 'Restrictions',         to: '/leave/restrictions' },
    { label: 'Holidays',             to: '/leave/holidays' },
    { label: 'Holiday Allocations',  to: '/leave/holiday-allocations' },
    { label: 'Company Leaves',       to: '/leave/company-leaves' },
  ],
}

// Leave group without Restrictions (for roles that cannot manage restrictions)
const LEAVE_GROUP_BASIC = {
  ...LEAVE_GROUP,
  children: LEAVE_GROUP.children.slice(0, 3),
}

const PAYROLL_GROUP = {
  label: 'Payroll',
  icon: Banknote,
  group: 'payroll',
  children: [
    { label: 'Dashboard',          to: '/payroll/dashboard' },
    { label: 'Manual Payroll',     to: '/payroll/manual' },
    { label: 'Automated Payroll',  to: '/payroll/automated' },
    { label: 'Contracts',          to: '/payroll/contracts' },
    { label: 'Payslips',           to: '/payroll/payslips' },
    { label: 'Allowances',         to: '/payroll/allowances' },
    { label: 'Deductions',         to: '/payroll/deductions' },
    { label: 'Loans',              to: '/payroll/loans' },
    { label: 'Tax Settings',       to: '/payroll/tax-settings' },
    { label: 'Reimbursements',     to: '/payroll/reimbursements' },
    { label: 'Gratuity / EOSB',   to: '/payroll/gratuity' },
    { label: 'Batch Groups',       to: '/payroll/batch-groups' },
    { label: 'Import',             to: '/payroll/import' },
    { label: 'Settings',           to: '/payroll/settings' },
  ],
}

// HR Manager payroll: no manual/batch processing, only settings & configuration
const PAYROLL_GROUP_HR = {
  label: 'Payroll',
  icon: Banknote,
  group: 'payroll',
  children: [
    { label: 'Automated Payroll', to: '/payroll/automated' },
    { label: 'Allowances',        to: '/payroll/allowances' },
    { label: 'Deductions',        to: '/payroll/deductions' },
    { label: 'Tax Settings',      to: '/payroll/tax-settings' },
    { label: 'Reimbursements',    to: '/payroll/reimbursements' },
    { label: 'Gratuity / EOSB',  to: '/payroll/gratuity' },
    { label: 'Loans',             to: '/payroll/loans' },
    { label: 'Settings',          to: '/payroll/settings' },
  ],
}

const RECRUITMENT_GROUP = {
  label: 'Recruitment',
  icon: UserPlus,
  group: 'recruitment',
  children: [
    { label: 'Dashboard',      to: '/recruitment/dashboard' },
    { label: 'Job Posts',      to: '/recruitment/posts' },
    { label: 'Pipeline',       to: '/recruitment/pipeline' },
    { label: 'Applicants',     to: '/recruitment/applicants' },
    { label: 'Interviews',     to: '/recruitment/interviews' },
    { label: 'Skill Zones',    to: '/recruitment/skill-zones' },
    { label: 'Skills',         to: '/recruitment/skills' },
    { label: 'Reject Reasons', to: '/recruitment/reject-reasons' },
    { label: 'Surveys',        to: '/recruitment/surveys' },
    { label: 'Candidate Docs', to: '/recruitment/candidate-docs' },
  ],
}

const OFFBOARDING_GROUP = {
  label: 'Offboarding',
  icon: LogOut,
  group: 'offboarding',
  children: [
    { label: 'Offboarding',  to: '/offboarding' },
    { label: 'Plans',        to: '/offboarding/plans' },
    { label: 'Exit Reasons', to: '/offboarding/exit-reasons' },
    { label: 'Resignations', to: '/offboarding/resignations' },
    { label: 'Settings',     to: '/offboarding/settings' },
  ],
}

const PERFORMANCE_GROUP = {
  label: 'Performance',
  icon: BarChart3,
  group: 'performance',
  defaultTo: '/performance',
  children: [
    { label: 'Overview',         to: '/performance',          exact: true },
    { label: 'Job Descriptions', to: '/performance/library',  matchPrefixes: ['/performance/library', '/performance/assignments', '/performance/onboarding'] },
    { label: 'KPIs',             to: '/performance/kpis',     matchPrefixes: ['/performance/kpis', '/performance/approvals', '/performance/reviews'] },
    { label: 'Settings',         to: '/performance/settings', exact: true },
  ],
}

const BIOMETRIC_GROUP = {
  label: 'Biometric & Hardware',
  icon: Fingerprint,
  group: 'biometric',
  children: [
    { label: 'Biometric Devices',   to: '/biometric/devices',     icon: Fingerprint },
    { label: 'Biometric Employees', to: '/biometric/employees',    icon: Users },
    { label: 'Geo Fencing',         to: '/geofencing',             icon: MapPinHouse },
    { label: 'Face Detection',      to: '/face-detection',         icon: ScanFace },
  ],
}

const ORG_SETUP_GROUP = {
  label: 'Setup',
  icon: Building,
  group: 'org-setup',
  children: [
    { label: 'Departments',     to: '/departments' },
    { label: 'Job Positions',   to: '/job-positions' },
    { label: 'Work Types',      to: '/work-types' },
    { label: 'Shift Schedules', to: '/shift-schedules' },
  ],
}

const ASSETS_GROUP = {
  label: 'Assets',
  icon: Archive,
  group: 'assets',
  children: [
    { label: 'All Assets',  to: '/assets' },
    { label: 'Categories',  to: '/assets/categories' },
    { label: 'Requests',    to: '/assets/requests' },
  ],
}

const SETTINGS_GROUP = {
  label: 'Settings',
  icon: Settings,
  group: 'settings',
  children: [
    { label: 'General',              to: '/settings/general' },
    { label: 'Account',              to: '/settings/account' },
    { label: 'Approval Conditions',  to: '/settings/approval-conditions' },
    { label: 'Mail Automation',      to: '/settings/mail-automation' },
    { label: 'LDAP / AD',            to: '/settings/ldap' },
    { label: 'Backup',               to: '/settings/backup' },
    { label: 'Outlook Auth',         to: '/settings/outlook-auth' },
    { label: 'Accessibility',        to: '/settings/accessibility' },
    { label: 'Dynamic Fields',       to: '/settings/dynamic-fields' },
    { label: 'LinkedIn',             to: '/settings/linkedin' },
  ],
}

// ─── Navigation definitions per role ─────────────────────────────────────────

function getNavSections(auth) {
  const { isPlatformAdmin, isEnterpriseAdmin, isBranchAdmin, isHRManager, isAccountant, isDeptManager, isTeamLead } = auth

  // Platform Super Admin — full access to everything
  if (isPlatformAdmin()) {
    return [
      {
        title: 'Overview',
        items: [{ label: 'Dashboard', to: '/dashboard', icon: Home }],
      },
      {
        title: 'Platform',
        items: [
          { label: 'Organizations',    to: '/organizations',    icon: ShieldCheck },
          { label: 'Platform Monitor', to: '/platform/monitor', icon: PieChart },
        ],
      },
      {
        title: 'Organization',
        items: [
          { label: 'Companies', to: '/companies', icon: Building2 },
          COMPANY_GROUP,
          ORG_SETUP_GROUP,
        ],
      },
      {
        title: 'Workforce',
        items: [
          ADMIN_EMPLOYEE_GROUP,
          { ...ATTENDANCE_GROUP, children: [ATTENDANCE_GROUP.children[0], { label: 'Employee History', to: '/attendance/employee-history' }, ...ATTENDANCE_GROUP.children.slice(1)] },
          LEAVE_GROUP,
          PAYROLL_GROUP,
          ASSETS_GROUP,
        ],
      },
      {
        title: 'Talent',
        items: [
          RECRUITMENT_GROUP,
          { label: 'Onboarding', to: '/onboarding', icon: LogIn },
          OFFBOARDING_GROUP,
          PERFORMANCE_GROUP,
          { label: 'Team Mood', to: '/team-mood', icon: Smile },
        ],
      },
      {
        title: 'Projects',
        items: [{ label: 'Projects', to: '/projects', icon: Folder }],
      },
      {
        title: 'Support',
        items: [
          { label: 'Helpdesk',      to: '/helpdesk',                        icon: Ticket },
          { label: 'Dept Managers', to: '/helpdesk/department-managers',    icon: UserPlus },
          { label: 'Announcements', to: '/announcements',                   icon: Megaphone },
        ],
      },
      {
        title: 'Admin Settings',
        items: [
          { label: 'Roles & Access', to: '/roles',             icon: Settings },
          { label: 'User Groups',    to: '/roles/user-groups', icon: Users },
          { label: 'Audit Logs',     to: '/audit/logs',        icon: FileText },
          BIOMETRIC_GROUP,
        ],
      },
      {
        title: 'Settings',
        items: [SETTINGS_GROUP],
      },
      {
        title: 'Reports',
        items: [{ label: 'Reports', to: '/reports', icon: PieChart }],
      },
    ]
  }

  // Enterprise / Head Office Admin — full visibility across all branches
  if (isEnterpriseAdmin()) {
    return [
      {
        title: 'Overview',
        items: [{ label: 'Dashboard', to: '/dashboard', icon: Home }],
      },
      {
        title: 'Organization',
        items: [
          { label: 'Companies', to: '/companies', icon: Building2 },
          COMPANY_GROUP,
          ORG_SETUP_GROUP,
        ],
      },
      {
        title: 'Workforce',
        items: [
          ADMIN_EMPLOYEE_GROUP,
          ATTENDANCE_GROUP,
          LEAVE_GROUP,
          PAYROLL_GROUP,
          { label: 'Assets',   to: '/assets', icon: Archive },
        ],
      },
      {
        title: 'Talent',
        items: [
          RECRUITMENT_GROUP,
          { label: 'Onboarding', to: '/onboarding', icon: LogIn },
          OFFBOARDING_GROUP,
          PERFORMANCE_GROUP,
          { label: 'Team Mood', to: '/team-mood', icon: Smile },
        ],
      },
      {
        title: 'Projects',
        items: [{ label: 'Projects', to: '/projects', icon: Folder }],
      },
      {
        title: 'Support',
        items: [
          { label: 'Helpdesk',      to: '/helpdesk',       icon: Ticket },
          { label: 'Announcements', to: '/announcements',  icon: Megaphone },
        ],
      },
      {
        title: 'Admin Settings',
        items: [
          { label: 'Roles & Access', to: '/roles',       icon: Settings },
          { label: 'Audit Logs',     to: '/audit/logs',  icon: FileText },
          BIOMETRIC_GROUP,
        ],
      },
      {
        title: 'Settings',
        items: [SETTINGS_GROUP],
      },
      {
        title: 'Reports',
        items: [{ label: 'Reports', to: '/reports', icon: PieChart }],
      },
    ]
  }

  // Branch Admin — manages their branch only; cannot create companies or change enterprise settings
  if (isBranchAdmin()) {
    return [
      {
        title: 'Overview',
        items: [{ label: 'Dashboard', to: '/dashboard', icon: Home }],
      },
      {
        title: 'Organization',
        items: [
          COMPANY_GROUP,
          ORG_SETUP_GROUP,
        ],
      },
      {
        title: 'Workforce',
        items: [
          ADMIN_EMPLOYEE_GROUP,
          ATTENDANCE_GROUP,
          LEAVE_GROUP,
          PAYROLL_GROUP,
          ASSETS_GROUP,
        ],
      },
      {
        title: 'Talent',
        items: [
          RECRUITMENT_GROUP,
          { label: 'Onboarding', to: '/onboarding', icon: LogIn },
          OFFBOARDING_GROUP,
          PERFORMANCE_GROUP,
          { label: 'Team Mood', to: '/team-mood', icon: Smile },
        ],
      },
      {
        title: 'Projects',
        items: [{ label: 'Projects', to: '/projects', icon: Folder }],
      },
      {
        title: 'Support',
        items: [
          { label: 'Helpdesk',      to: '/helpdesk',                     icon: Ticket },
          { label: 'Dept Managers', to: '/helpdesk/department-managers', icon: UserPlus },
          { label: 'Announcements', to: '/announcements',                icon: Megaphone },
        ],
      },
      {
        title: 'Admin Settings',
        items: [
          { label: 'Audit Logs', to: '/audit/logs', icon: FileText },
          BIOMETRIC_GROUP,
        ],
      },
      {
        title: 'Settings',
        items: [SETTINGS_GROUP],
      },
      {
        title: 'Reports',
        items: [{ label: 'Reports', to: '/reports', icon: PieChart }],
      },
    ]
  }

  // HR Manager — HR operations at their scope level (head office or branch)
  if (isHRManager()) {
    return [
      {
        title: 'Overview',
        items: [{ label: 'Dashboard', to: '/dashboard', icon: Home }],
      },
      {
        title: 'Organization',
        items: [
          COMPANY_GROUP,
          ORG_SETUP_GROUP,
        ],
      },
      {
        title: 'Workforce',
        items: [
          ADMIN_EMPLOYEE_GROUP,
          ATTENDANCE_GROUP,
          LEAVE_GROUP,
          PAYROLL_GROUP_HR,
          { label: 'Assets',  to: '/assets', icon: Archive },
        ],
      },
      {
        title: 'Talent',
        items: [
          RECRUITMENT_GROUP,
          { label: 'Onboarding', to: '/onboarding', icon: LogIn },
          OFFBOARDING_GROUP,
          PERFORMANCE_GROUP,
          { label: 'Team Mood', to: '/team-mood', icon: Smile },
        ],
      },
      {
        title: 'Support',
        items: [
          { label: 'Helpdesk',      to: '/helpdesk',                     icon: Ticket },
          { label: 'Dept Managers', to: '/helpdesk/department-managers', icon: UserPlus },
          { label: 'Announcements', to: '/announcements',                icon: Megaphone },
        ],
      },
      {
        title: 'Admin',
        items: [
          BIOMETRIC_GROUP,
          { label: 'Approval Conditions', to: '/settings/approval-conditions', icon: Settings },
          { label: 'Dynamic Fields',      to: '/settings/dynamic-fields',      icon: FileText },
        ],
      },
      {
        title: 'Reports',
        items: [{ label: 'Reports', to: '/reports', icon: PieChart }],
      },
    ]
  }

  // Accountant / Payroll Manager — finance operations at their scope level
  if (isAccountant()) {
    return [
      {
        title: 'Overview',
        items: [{ label: 'Dashboard', to: '/dashboard', icon: Home }],
      },
      {
        title: 'Finance',
        items: [
          PAYROLL_GROUP,
          ASSETS_GROUP,
        ],
      },
      {
        title: 'Reports',
        items: [{ label: 'Reports', to: '/reports', icon: PieChart }],
      },
    ]
  }

  // Department Manager — team-level view within a branch
  if (isDeptManager()) {
    return [
      {
        title: 'Overview',
        items: [{ label: 'Dashboard', to: '/dashboard', icon: Home }],
      },
      {
        title: 'Workforce',
        items: [
          ATTENDANCE_GROUP_BASIC,
          LEAVE_GROUP_BASIC,
        ],
      },
      {
        title: 'Talent',
        items: [PERFORMANCE_GROUP, { label: 'Team Mood', to: '/team-mood', icon: Smile }],
      },
      {
        title: 'Projects',
        items: [{ label: 'Projects', to: '/projects', icon: Folder }],
      },
      {
        title: 'Support',
        items: [
          { label: 'Helpdesk',      to: '/helpdesk',      icon: Ticket },
          { label: 'Announcements', to: '/announcements', icon: Megaphone },
        ],
      },
    ]
  }

  // Team Lead — limited team visibility and approvals
  if (isTeamLead()) {
    return [
      {
        title: 'Overview',
        items: [{ label: 'Dashboard', to: '/dashboard', icon: Home }],
      },
      {
        title: 'My Work',
        items: [
          { label: 'My Profile',     to: '/employees/me',        icon: Users },
          ATTENDANCE_GROUP_BASIC,
          LEAVE_GROUP_BASIC,
          { label: 'My Documents',   to: '/documents/my',        icon: FileText },
        ],
      },
      {
        title: 'Talent',
        items: [
          PERFORMANCE_GROUP,
          { label: 'Team Mood', to: '/team-mood', icon: Smile },
          { label: 'Projects',    to: '/projects',           icon: Folder },
        ],
      },
      {
        title: 'Support',
        items: [
          { label: 'Helpdesk',      to: '/helpdesk',      icon: Ticket },
          { label: 'Announcements', to: '/announcements', icon: Megaphone },
        ],
      },
    ]
  }

  // Employee (ESS) — self-service only
  return [
    {
      title: 'Overview',
      items: [{ label: 'Dashboard', to: '/dashboard', icon: Home }],
    },
    {
      title: 'My Work',
      items: [
        { label: 'My Profile', to: '/employees/me', icon: Users },
        ATTENDANCE_GROUP_BASIC,
        LEAVE_GROUP_BASIC,
        { label: 'Payslips', to: '/payroll/payslips', icon: Receipt },
        { label: 'Reimbursements', to: '/payroll/reimbursements', icon: Receipt },
        { label: 'Loans', to: '/payroll/loans', icon: Banknote },
        { label: 'My Documents', to: '/documents/my', icon: FileText },
      ],
    },
    {
      title: 'Talent',
      items: [{ label: 'Performance', to: '/performance', icon: BarChart3 }],
    },
    {
      title: 'Support',
      items: [{ label: 'Helpdesk', to: '/helpdesk', icon: Ticket }],
    },
    {
      title: 'Account',
      items: [{ label: 'Notifications', to: '/notifications', icon: Bell }],
    },
  ]
}

const OPTIONAL_MODULE_PATHS = {
  payslips: '/payroll/payslips',
  loans: '/payroll/loans',
  reimbursements: '/payroll/reimbursements',
  projects: '/projects',
}

function applyModuleVisibility(sections, visibility) {
  const hiddenPaths = new Set(
    Object.entries(OPTIONAL_MODULE_PATHS)
      .filter(([key]) => visibility?.[key] === false)
      .map(([, path]) => path)
  )
  if (!hiddenPaths.size) return sections

  return sections
    .map(section => ({
      ...section,
      items: section.items
        .map(item => {
          if (item.group && item.children) {
            return { ...item, children: item.children.filter(child => !hiddenPaths.has(child.to)) }
          }
          return hiddenPaths.has(item.to) ? null : item
        })
        .filter(Boolean),
    }))
    .filter(section => section.items.length)
}

// Reused by header search so hidden modules and role-specific pages stay aligned.
export function getVisibleNavSections(auth, visibility) {
  const managesPerformanceSettings = auth.hasRole('PLATFORM_SUPER_ADMIN', 'SUPER_ADMIN', 'ENTERPRISE_ADMIN', 'COMPANY_ADMIN', 'BRANCH_ADMIN', 'HR_MANAGER')
  return applyModuleVisibility(getNavSections(auth), visibility).map(section => ({
    ...section,
    items: section.items.map(item => item.group === 'performance' && !managesPerformanceSettings
      ? { ...item, children: item.children.filter(child => child.to !== '/performance/settings') }
      : item),
  }))
}

// ─── Component ────────────────────────────────────────────────────────────────

export default function Sidebar({ onClose }) {
  const [collapsed, setCollapsed] = useState(false)
  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false)
  const [openGroups, setOpenGroups] = useState(new Set())
  const location = useLocation()
  const navigate = useNavigate()
  const auth = useAuth()
  const { user, logout, isPlatformAdmin } = auth
  const profileDisplayName = getProfileDisplayName(user)
  const unreadCount = useSelector(s => s.notifications?.unreadCount || 0)
  const selectedCompanyId = useSelector(s => s.auth.selectedCompanyId)
  const platformCompanies = useSelector(selectPlatformCompanies)
  const companiesData = useSelector(s => s.companies.data)
  const activeCompanyId = selectedCompanyId ?? user?.companyId
  const [moduleVisibility, setModuleVisibility] = useState(null)

  useEffect(() => {
    if (!activeCompanyId) {
      setModuleVisibility(null)
      return
    }
    let active = true
    api.get('/settings/module-visibility', { params: { companyId: activeCompanyId } })
      .then(({ data }) => { if (active) setModuleVisibility(data) })
      .catch(() => { if (active) setModuleVisibility(null) })
    return () => { active = false }
  }, [activeCompanyId])

  // Compute profile photo URL from user.photoPath
  const userPhotoUrl = user?.photoPath
    ? (user.photoPath.startsWith('http')
        ? user.photoPath
        : `${API_BASE_URL.replace('/api', '')}/media/${user.photoPath.replace(/^\//, '')}`)
    : null

  // Look up selected company in both slices (platformCompanies has logoUrl after scope fetch;
  // companiesData has logoPath from full entity fetches — use whichever is available)
  const selectedCompanyScope = selectedCompanyId
    ? platformCompanies.find(c => String(c.id) === String(selectedCompanyId))
    : null
  const selectedCompanyFull = selectedCompanyId
    ? companiesData.find(c => String(c.id) === String(selectedCompanyId))
    : null
  // Every role that can switch company context should see the active company's
  // branding. Previously this was limited to PLATFORM_SUPER_ADMIN, so scoped
  // Super Admins such as Arushi kept seeing their home company after switching.
  const displayName = selectedCompanyId
    ? (selectedCompanyScope?.name || selectedCompanyFull?.name || user?.companyName || APP_NAME)
    : (isPlatformAdmin() ? APP_NAME : user?.companyName || APP_NAME)
  const displayLogoUrl = selectedCompanyId
    ? (selectedCompanyScope?.logoUrl
        || (selectedCompanyFull?.logoPath ? `/api/files/${selectedCompanyFull.logoPath}` : null))
    : (isPlatformAdmin() ? null : user?.companyLogoUrl || null)

  const [logoLoadError, setLogoLoadError] = useState(false)
  useEffect(() => { setLogoLoadError(false) }, [displayLogoUrl])

  const sections = useMemo(() => getVisibleNavSections(auth, moduleVisibility), [auth, moduleVisibility])

  const childMatchesPath = useCallback((child, pathname) => {
    if (child.matchPrefixes?.length) {
      return child.matchPrefixes.some(prefix => pathname === prefix || pathname.startsWith(`${prefix}/`))
    }
    if (child.exact) return pathname === child.to
    return pathname === child.to || pathname.startsWith(`${child.to}/`)
  }, [])

  // Auto-expand groups whose child route is active
  useEffect(() => {
    const activeGroups = new Set()
    sections.forEach(section => {
      section.items.forEach(item => {
        if (item.group && item.children) {
          if (item.children.some(child => childMatchesPath(child, location.pathname))
            || (item.defaultTo && (location.pathname === item.defaultTo || location.pathname.startsWith(`${item.defaultTo}/`)))) {
            activeGroups.add(item.group)
          }
        }
      })
    })
    if (activeGroups.size > 0) {
      setOpenGroups(prev => new Set([...prev, ...activeGroups]))
    }
  }, [location.pathname]) // eslint-disable-line react-hooks/exhaustive-deps

  const toggleGroup = useCallback((key) => {
    setOpenGroups(prev => {
      const next = new Set(prev)
      next.has(key) ? next.delete(key) : next.add(key)
      return next
    })
  }, [])

  const handleGroupClick = useCallback((item) => {
    if (collapsed) {
      if (item.defaultTo) {
        navigate(item.defaultTo)
        onClose?.()
      }
      return
    }
    if (item.defaultTo) {
      const isCurrentlyOpen = openGroups.has(item.group)
      const onDefaultRoute = location.pathname === item.defaultTo
      const inGroupRoute = location.pathname === item.defaultTo || location.pathname.startsWith(`${item.defaultTo}/`)
      if (!inGroupRoute) {
        setOpenGroups(prev => new Set([...prev, item.group]))
        navigate(item.defaultTo)
        return
      }
      if (!isCurrentlyOpen) {
        setOpenGroups(prev => new Set([...prev, item.group]))
        if (!onDefaultRoute) navigate(item.defaultTo)
        return
      }
      if (!onDefaultRoute) {
        navigate(item.defaultTo)
        return
      }
    }
    toggleGroup(item.group)
  }, [collapsed, location.pathname, navigate, onClose, openGroups, toggleGroup])

  const toggleCollapsed = useCallback(() => setCollapsed(c => !c), [])
  const openLogoutConfirm = useCallback(() => setLogoutConfirmOpen(true), [])
  const closeLogoutConfirm = useCallback(() => setLogoutConfirmOpen(false), [])

  // Check whether any child of a group is the active route
  const isGroupActive = useCallback(
    (item) => (item.children?.some(child => childMatchesPath(child, location.pathname))
      || (item.defaultTo && (location.pathname === item.defaultTo || location.pathname.startsWith(`${item.defaultTo}/`)))) ?? false,
    [childMatchesPath, location.pathname]
  )

  // Shared NavLink class builder — Light Ice-Blue sidebar + Crisp White elevated active pill
  const navItemClass = (isActive, extra = '') =>
    [
      'group relative flex items-center gap-3 rounded-lg px-3 py-2 text-[13.5px]',
      'transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]',
      isActive
        ? 'sidebar-nav-active font-semibold text-[#1D4ED8]'
        : 'font-medium text-[#334155] hover:bg-white/80 hover:text-[#0F172A]',
      extra,
    ].join(' ')

  return (
    <>
      {/* Scoped thin scrollbar for light ice-blue sidebar */}
      <style>{`
        .sidebar-scroll { scrollbar-width: thin; scrollbar-color: rgba(59,130,246,0.22) transparent; }
        .sidebar-scroll::-webkit-scrollbar { width: 4px; height: 4px; }
        .sidebar-scroll::-webkit-scrollbar-track { background: transparent; }
        .sidebar-scroll::-webkit-scrollbar-thumb {
          background-color: rgba(59,130,246,0.22);
          border-radius: 9999px;
        }
        .sidebar-scroll:hover::-webkit-scrollbar-thumb { background-color: rgba(37,99,235,0.38); }
        @media (prefers-reduced-motion: reduce) {
          .sidebar-scroll { scrollbar-color: rgba(59,130,246,0.3) transparent; }
        }
      `}</style>
    <aside
      className={`group/sidebar relative flex h-dvh max-w-[calc(100dvw-2rem)] flex-shrink-0 flex-col overflow-hidden border-r border-[#D5E3F7] bg-gradient-to-b from-[#EDF4FF] to-[#E5EFFD] text-[#334155] transition-[width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
        collapsed ? 'w-[72px]' : 'w-[260px]'
      }`}
    >
      {/* ── Logo / Brand (min 60px aligned to topbar, expands cleanly for long company names) */}
      <div className={`relative flex min-h-[60px] flex-shrink-0 items-center border-b border-[#D5E3F7] bg-[#EDF4FF]/90 ${collapsed ? 'justify-center px-3' : 'justify-between gap-2 px-3.5 py-2.5'}`}>
        <div className={`flex min-w-0 flex-1 items-center ${collapsed ? 'justify-center' : 'gap-2.5'}`}>
          <div className={`${collapsed ? 'h-10 w-10' : 'h-9 w-9'} flex flex-shrink-0 items-center justify-center overflow-hidden rounded-lg border border-[#D5E3F7] bg-white shadow-2xs`}>
            {displayLogoUrl && !logoLoadError ? (
              <img
                src={displayLogoUrl}
                alt={`${displayName} logo`}
                className="h-full w-full object-contain p-1 [image-rendering:-webkit-optimize-contrast]"
                onError={() => setLogoLoadError(true)}
              />
            ) : (
              <img
                src="/grecha-favicon.png"
                alt="GrechaHR"
                className="h-full w-full object-contain p-1 [image-rendering:-webkit-optimize-contrast]"
              />
            )}
          </div>
          {!collapsed && (
            <div className="min-w-0 flex-1">
              <span
                title={displayName}
                className={`block break-words font-bold tracking-tight text-[#0F172A] ${
                  displayName === APP_NAME
                    ? 'text-[15px] leading-tight'
                    : displayName.length > 22
                      ? 'text-[12.5px] leading-[1.25]'
                      : 'text-[13.5px] leading-[1.25]'
                }`}
              >
                {displayName === APP_NAME ? (
                  <>Grecha<span className="text-[#2563EB]">HR</span></>
                ) : (
                  displayName
                )}
              </span>
              <span className="mt-0.5 block text-[10px] font-semibold uppercase tracking-[0.12em] text-[#5A708D]">
                HRMS Portal
              </span>
            </div>
          )}
        </div>
        {!collapsed && (
          <button
            type="button"
            onClick={onClose || toggleCollapsed}
            data-autofocus={onClose ? true : undefined}
            className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg border border-transparent text-[#526A8A] transition-all duration-150 hover:border-[#BFDBFE] hover:bg-white hover:text-[#2563EB] hover:shadow-2xs"
            title={onClose ? 'Close navigation' : 'Collapse sidebar'}
            aria-label={onClose ? 'Close navigation' : 'Collapse sidebar'}
          >
            <PanelLeftClose className="h-[18px] w-[18px]" strokeWidth={1.75} />
          </button>
        )}
      </div>

      {/* Expand toggle when collapsed — clean dedicated button without covering logo */}
      {collapsed && (
        <div className="flex justify-center border-b border-[#D5E3F7]/80 py-2">
          <button
            type="button"
            onClick={toggleCollapsed}
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#D5E3F7] bg-white text-[#475569] shadow-2xs transition-all duration-150 hover:border-[#93C5FD] hover:bg-[#EFF6FF] hover:text-[#2563EB]"
            title="Expand sidebar"
            aria-label="Expand sidebar"
          >
            <PanelLeftOpen className="h-[18px] w-[18px]" strokeWidth={1.75} />
          </button>
        </div>
      )}

      {/* ── Nav (4px thin scrollbar) ─────────────────────────────────── */}
      <nav className="sidebar-scroll flex-1 overflow-y-auto px-2.5 py-3.5">
        <div className="space-y-4">
          {sections.map(section => (
            <div key={section.title}>
              {!collapsed && (
                <p className="mb-1.5 px-3 text-[10.5px] font-semibold uppercase tracking-[0.09em] text-[#5A708D]">
                  {section.title}
                </p>
              )}
              {collapsed && (
                <div className="mx-auto mb-1.5 h-px w-6 bg-[#C7DBF6]" />
              )}
              <div className="space-y-0.5">
                {section.items.map(item => {
                  if (item.group) {
                    const isOpen = openGroups.has(item.group)
                    const groupActive = isGroupActive(item)
                    return (
                      <div key={item.group}>
                        <button
                          type="button"
                          onClick={() => handleGroupClick(item)}
                          title={collapsed ? item.label : undefined}
                          className={navItemClass(groupActive, 'w-full')}
                        >
                          <item.icon className={`h-[18px] w-[18px] flex-shrink-0 transition-colors ${groupActive ? 'text-[#2563EB]' : 'text-[#526A8A] group-hover:text-[#2563EB]'}`} strokeWidth={1.75} />
                          {!collapsed && (
                            <>
                              <span className="flex-1 truncate text-left">{item.label}</span>
                              <ChevronDown
                                className={`h-3.5 w-3.5 flex-shrink-0 transition-transform duration-200 ease-out ${groupActive ? 'text-[#2563EB]' : 'text-[#7A90AD] group-hover:text-[#334155]'} ${isOpen ? 'rotate-180' : ''}`}
                                strokeWidth={2}
                              />
                            </>
                          )}
                        </button>
                        {/* Smooth collapsible children */}
                        <div
                          className={`grid transition-all duration-250 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                            isOpen && !collapsed ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
                          }`}
                        >
                          <div className="overflow-hidden">
                            <div className="ml-4 mt-1 space-y-0.5 border-l border-[#C7DBF6] pl-2.5">
                              {item.children.map(child => {
                                const childActive = child.matchPrefixes?.length
                                  ? childMatchesPath(child, location.pathname)
                                  : undefined
                                return (
                                  <NavLink
                                    key={child.to}
                                    to={child.to}
                                    end
                                    className={({ isActive }) => {
                                      const active = childActive ?? isActive
                                      return `flex items-center rounded-md px-2.5 py-1.5 text-[13px] transition-all duration-150 ${
                                        active
                                          ? 'sidebar-child-active font-semibold text-[#1D4ED8]'
                                          : 'font-medium text-[#3B4F6B] hover:bg-white/80 hover:text-[#0F172A]'
                                      }`
                                    }}
                                  >
                                    {child.label}
                                  </NavLink>
                                )
                              })}
                            </div>
                          </div>
                        </div>
                      </div>
                    )
                  }
                  return (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      end
                      title={collapsed ? item.label : undefined}
                      className={({ isActive }) => navItemClass(isActive)}
                    >
                      {({ isActive }) => (
                        <>
                          <item.icon className={`h-[18px] w-[18px] flex-shrink-0 transition-colors ${isActive ? 'text-[#2563EB]' : 'text-[#526A8A] group-hover:text-[#2563EB]'}`} strokeWidth={1.75} />
                          {!collapsed && <span className="truncate">{item.label}</span>}
                        </>
                      )}
                    </NavLink>
                  )
                })}
              </div>
            </div>
          ))}
        </div>

        {/* Notifications — always shown */}
        <div className="mt-4">
          {!collapsed && (
            <p className="mb-1.5 px-3 text-[10.5px] font-semibold uppercase tracking-[0.09em] text-[#5A708D]">
              Account
            </p>
          )}
          {collapsed && <div className="mx-auto mb-1.5 h-px w-6 bg-[#C7DBF6]" />}
          <NavLink
            to="/notifications"
            end
            title={collapsed ? 'Notifications' : undefined}
            className={({ isActive }) => navItemClass(isActive)}
          >
            {({ isActive }) => (
              <>
                <div className="relative flex-shrink-0">
                  <Bell className={`h-[18px] w-[18px] transition-colors ${isActive ? 'text-[#2563EB]' : 'text-[#526A8A] group-hover:text-[#2563EB]'}`} strokeWidth={1.75} />
                  {unreadCount > 0 && (
                    <span className="absolute -right-1.5 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#DC2626] px-1 text-[10px] font-bold text-white ring-2 ring-[#E8F1FD]">
                      {unreadCount > 9 ? '9+' : unreadCount}
                    </span>
                  )}
                </div>
                {!collapsed && (
                  <>
                    <span className="truncate">Notifications</span>
                    {unreadCount > 0 && (
                      <span className="ml-auto rounded-full bg-[#FEF2F2] px-1.5 py-0.5 text-[10px] font-semibold text-[#DC2626] ring-1 ring-[#FECACA] tabular-nums">
                        {unreadCount}
                      </span>
                    )}
                  </>
                )}
              </>
            )}
          </NavLink>
        </div>
      </nav>

      {/* ── User footer ──────────────────────────────────────────────── */}
      <div className="border-t border-[#D5E3F7] bg-[#DFEBFB]/75 p-3">
        <div className={`flex items-center ${collapsed ? 'justify-center' : 'gap-2.5'}`}>
          <Avatar name={profileDisplayName} src={userPhotoUrl} size="sm" className="ring-2 ring-white" />
          {!collapsed && (
            <div className="flex min-w-0 flex-1 items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate text-[13px] font-semibold text-[#0F172A]">{profileDisplayName}</p>
                <p className="truncate text-[11px] capitalize text-[#64748B]">{user?.role?.replace(/_/g, ' ').toLowerCase()}</p>
              </div>
              <button
                type="button"
                onClick={openLogoutConfirm}
                className="flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-md text-[#64748B] transition-colors duration-150 hover:bg-white hover:text-[#DC2626]"
                title="Logout"
                aria-label="Logout"
              >
                <LogOut className="h-4 w-4" strokeWidth={1.75} />
              </button>
            </div>
          )}
          {collapsed && (
            <button
              type="button"
              onClick={openLogoutConfirm}
              className="absolute bottom-3 left-1/2 flex h-7 w-7 -translate-x-1/2 translate-y-8 items-center justify-center rounded-md border border-[#CBD5E1] bg-white text-[#64748B] opacity-0 shadow-xs transition-all duration-200 hover:border-[#FECACA] hover:text-[#DC2626] group-hover/sidebar:opacity-100"
              title="Logout"
              aria-label="Logout"
            >
              <LogOut className="h-4 w-4" strokeWidth={1.75} />
            </button>
          )}
        </div>
      </div>
    </aside>
      <ConfirmModal
        open={logoutConfirmOpen}
        onClose={closeLogoutConfirm}
        onConfirm={logout}
        title="Log out?"
        message="Do you want to log out of your session?"
        confirmLabel="Log out"
      />
    </>
  )
}
