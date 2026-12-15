import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowLeft, ArrowRight, Check, X } from 'lucide-react'
import api from '../../services/api'
import Button from '../common/Button'

const EMPLOYEE_STEPS = [
  { title: 'Welcome to GrechaHR', text: 'This Quick Start Tour shows the essentials. You can close it at any time and reopen it from the help button.', path: '/dashboard' },
  { title: 'Clock in and out', text: 'Use the attendance area each workday to clock in, clock out, and review your daily punch history.', path: '/attendance' },
  { title: 'Apply for leave', text: 'Open Leave to check your balance, submit leave requests, and follow their approval status.', path: '/leave' },
  { title: 'Stay informed', text: 'Use Notifications for approvals and HR updates. Your profile is where you keep your details current.', path: '/notifications' },
]

const MANAGER_STEPS = [
  { title: 'Welcome to GrechaHR', text: 'This Quick Start Tour covers the common tasks for managers and HR users.', path: '/dashboard' },
  { title: 'Manage employees', text: 'Open Employees to search people, review profiles, and maintain employment information.', path: '/employees' },
  { title: 'Review approvals', text: 'Leave and attendance pages place pending requests first, so approval work is easy to find.', path: '/leave' },
  { title: 'Keep staff updated', text: 'Use Announcements for company communications. Employees receive an HRMS notification and email.', path: '/announcements' },
]

const ADMIN_STEPS = [
  { title: 'Welcome to GrechaHR', text: 'This Quick Start Tour covers the main setup and administration areas.', path: '/dashboard' },
  { title: 'Set up your workforce', text: 'Use Company and Setup to maintain departments, job roles, shifts, and employee types.', path: '/companies' },
  { title: 'Create employees safely', text: 'Choose the company first, then create employees. Their role, access, and login are managed together.', path: '/employees' },
  { title: 'Control leave and attendance', text: 'Configure leave types, allocations, approval flows, shifts, and attendance rules before employees use them.', path: '/leave' },
]

function tourFor(roles = []) {
  if (roles.some(role => ['PLATFORM_SUPER_ADMIN', 'SUPER_ADMIN', 'ENTERPRISE_ADMIN', 'BRANCH_ADMIN'].includes(role))) return ADMIN_STEPS
  if (roles.some(role => ['HR_MANAGER', 'DEPARTMENT_MANAGER', 'TEAM_LEAD', 'ACCOUNTANT'].includes(role))) return MANAGER_STEPS
  return EMPLOYEE_STEPS
}

export default function QuickStartTour({ user, roles = [] }) {
  const navigate = useNavigate()
  const steps = useMemo(() => tourFor(roles), [roles])
  const [open, setOpen] = useState(false)
  const [step, setStep] = useState(0)

  useEffect(() => {
    if (user && user.quickStartTourCompleted === false) setOpen(true)
  }, [user])

  useEffect(() => {
    const openTour = () => { setStep(0); setOpen(true) }
    window.addEventListener('grecha:open-quick-start-tour', openTour)
    return () => window.removeEventListener('grecha:open-quick-start-tour', openTour)
  }, [])

  const finish = useCallback(async () => {
    setOpen(false)
    try { await api.post('/auth/quick-start-tour/complete') } catch { /* Tour remains optional. */ }
  }, [])

  const go = useCallback((next) => {
    navigate(steps[next].path)
    setStep(next)
  }, [navigate, steps])

  if (!open) return null
  const current = steps[step]

  return (
    <div className="ui-backdrop-in fixed inset-0 z-[90] flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[2px]" role="dialog" aria-modal="true" aria-label="Quick Start Tour">
      <section className="ui-modal-in w-full max-w-lg overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-2xl">
        <div className="h-1.5 bg-[#F1F5F9]">
          <div className="h-full bg-[#2563EB] transition-all duration-300" style={{ width: `${((step + 1) / steps.length) * 100}%` }} />
        </div>
        <div className="p-6 sm:p-7">
          <div className="mb-5 flex items-start justify-between gap-4">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#2563EB]">
                Quick Start Tour · {step + 1} of {steps.length}
              </p>
              <h2 className="mt-1.5 text-xl font-semibold text-[#0F172A]">{current.title}</h2>
            </div>
            <button
              type="button"
              onClick={finish}
              className="grid size-8 place-items-center rounded-lg text-[#64748B] transition-colors hover:bg-[#F1F5F9] hover:text-[#0F172A]"
              title="Skip tour"
              aria-label="Skip tour"
            >
              <X className="h-4 w-4" strokeWidth={2} />
            </button>
          </div>
          <p className="min-h-14 text-[14.5px] leading-relaxed text-[#475569]">{current.text}</p>
          <div className="mt-7 flex items-center justify-between gap-3">
            <button type="button" onClick={finish} className="text-[13px] font-medium text-[#64748B] transition-colors hover:text-[#0F172A]">
              Skip tour
            </button>
            <div className="flex gap-2">
              {step > 0 && (
                <Button type="button" variant="secondary" size="sm" onClick={() => go(step - 1)}>
                  <ArrowLeft className="h-3.5 w-3.5" strokeWidth={2} />
                  <span>Back</span>
                </Button>
              )}
              {step < steps.length - 1 ? (
                <Button type="button" size="sm" onClick={() => go(step + 1)}>
                  <span>Next</span>
                  <ArrowRight className="h-3.5 w-3.5" strokeWidth={2} />
                </Button>
              ) : (
                <Button type="button" variant="success" size="sm" onClick={finish}>
                  <Check className="h-3.5 w-3.5" strokeWidth={2} />
                  <span>Finish</span>
                </Button>
              )}
            </div>
          </div>
        </div>
      </section>
    </div>
  )
}
