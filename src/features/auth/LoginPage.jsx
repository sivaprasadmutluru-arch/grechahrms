import { useForm } from 'react-hook-form'
import { useDispatch, useSelector } from 'react-redux'
import { useNavigate, Link, useLocation } from 'react-router-dom'
import { useCallback, useEffect, useState } from 'react'
import {
  ArrowRight,
  BarChart3,
  Clock,
  Eye,
  EyeOff,
  FileSpreadsheet,
  Loader2,
  Lock,
  Mail,
  MapPin,
  ShieldCheck,
  Sparkles,
} from 'lucide-react'
import { login, selectAuth } from './authSlice'
import toast from 'react-hot-toast'
import brandLogo from '../../assets/the-greater-change-logo.png'

const HIGHLIGHTS = [
  {
    Icon: Clock,
    title: 'Smart Attendance & Geo-Tracking',
    desc: 'Live mobile & web check-ins, shift rosters, and 1-click regularisation.',
    tone: 'bg-sky-400/15 text-sky-300 ring-sky-400/25',
  },
  {
    Icon: BarChart3,
    title: 'AI Performance, JDs & KPIs',
    desc: 'Master JD library, approval workflows, live blocker alerts, and branded PDFs.',
    tone: 'bg-indigo-400/15 text-indigo-300 ring-indigo-400/25',
  },
  {
    Icon: FileSpreadsheet,
    title: 'Automated Payroll & Compliance',
    desc: 'Accurate payslips, allowances, gratuity calculations, and scheduled reports.',
    tone: 'bg-emerald-400/15 text-emerald-300 ring-emerald-400/25',
  },
]

export default function LoginPage() {
  const dispatch = useDispatch()
  const navigate = useNavigate()
  const location = useLocation()
  const destination = location.state?.from || '/dashboard'
  const sessionPrompt = new URLSearchParams(location.search).get('reason') === 'session'
  const { loading, error, isAuthenticated, user } = useSelector(selectAuth)
  const { register, handleSubmit, formState: { errors } } = useForm()
  const [showPassword, setShowPassword] = useState(false)

  useEffect(() => {
    if (isAuthenticated) {
      navigate(user?.mustChangePassword ? '/change-password-required' : destination, { replace: true })
    }
  }, [isAuthenticated, user?.mustChangePassword, navigate, destination])

  const toggleShowPassword = useCallback(() => {
    setShowPassword(value => !value)
  }, [])

  const onSubmit = useCallback(async (data) => {
    const result = await dispatch(login(data))
    if (login.fulfilled.match(result)) {
      toast.success('Welcome back!')
      navigate(result.payload.mustChangePassword ? '/change-password-required' : destination, { replace: true })
    } else if (result.payload === 'ORGANIZATION_SUSPENDED') {
      navigate('/suspended', { replace: true })
    } else {
      toast.error(result.payload || 'Login failed', { duration: 10000 })
    }
  }, [dispatch, navigate, destination])

  return (
    <div className="flex min-h-[100dvh] flex-col bg-[#F1F5F9] text-[#0F172A] lg:grid lg:min-h-screen lg:grid-cols-12 lg:bg-[#F8FAFC]">
      {/* Mobile Executive Hero Header (hidden on desktop) */}
      <div className="relative overflow-hidden bg-gradient-to-br from-[#0A162E] via-[#10244D] to-[#1D4ED8] px-5 pb-14 pt-[max(1.75rem,env(safe-area-inset-top))] text-white lg:hidden">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-14 -top-14 h-48 w-48 rounded-full bg-[#60A5FA]/25 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-16 -left-10 h-44 w-44 rounded-full bg-[#38BDF8]/20 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-[0.07]"
          style={{
            backgroundImage: 'radial-gradient(#FFFFFF 1px, transparent 1px)',
            backgroundSize: '20px 20px',
          }}
        />

        <div className="relative z-10 mx-auto flex max-w-md flex-col items-center text-center">
          <div className="flex items-center gap-3">
            <div className="flex h-11 items-center rounded-2xl bg-white px-3 shadow-lg shadow-slate-950/25">
              <img
                src={brandLogo}
                alt="The Greater Change"
                className="h-7 w-auto object-contain [image-rendering:-webkit-optimize-contrast]"
              />
            </div>
            <div className="text-left">
              <p className="text-xl font-extrabold leading-tight tracking-tight text-white">
                Grecha<span className="text-[#93C5FD]">HR</span>
              </p>
              <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-blue-200/90">
                Enterprise HR Portal
              </p>
            </div>
          </div>

          <p className="mt-3.5 text-xs font-medium text-blue-100/85">
            Attendance · Leave · Payroll · Performance
          </p>
        </div>
      </div>

      {/* Desktop Left Executive Brand Panel */}
      <aside className="relative hidden overflow-hidden bg-gradient-to-br from-[#0A162E] via-[#10244D] to-[#1D4ED8] p-10 text-white lg:col-span-7 lg:flex lg:flex-col lg:justify-between xl:p-14">
        {/* Ambient Mesh Glow & Subtle Grid */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -left-24 -top-24 h-96 w-96 rounded-full bg-[#3B82F6]/25 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-32 right-0 h-[440px] w-[440px] rounded-full bg-[#60A5FA]/20 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-[0.07]"
          style={{
            backgroundImage: 'radial-gradient(#FFFFFF 1px, transparent 1px)',
            backgroundSize: '26px 26px',
          }}
        />

        {/* Top Brand Row */}
        <div className="relative z-10 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-11 items-center rounded-xl bg-white px-3.5 shadow-md shadow-slate-950/20">
              <img
                src={brandLogo}
                alt="The Greater Change"
                className="h-7 w-auto object-contain [image-rendering:-webkit-optimize-contrast]"
              />
            </div>
            <div className="h-6 w-px bg-white/20" />
            <div>
              <p className="text-lg font-extrabold tracking-tight text-white">
                Grecha<span className="text-[#93C5FD]">HR</span>
              </p>
              <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-blue-200/85">
                Enterprise HR Suite
              </p>
            </div>
          </div>

          <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-xs font-medium text-blue-100 backdrop-blur-md">
            <Sparkles className="h-3.5 w-3.5 text-[#93C5FD]" />
            AI-Assisted HRMS
          </span>
        </div>

        {/* Center Hero & Feature Bento */}
        <div className="relative z-10 my-auto max-w-xl py-8">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#93C5FD]">
            Small Changes · Greater Impact
          </p>
          <h1 className="mt-3 text-3xl font-extrabold leading-[1.15] tracking-tight text-white xl:text-[42px]">
            Modern people operations, built for clarity and speed.
          </h1>
          <p className="mt-4 text-[15px] leading-relaxed text-blue-100/85">
            Unify attendance, leave, UAE payroll, and AI-assisted performance management in one secure workspace designed for HR leaders, managers, and teams.
          </p>

          <div className="mt-8 grid gap-3">
            {HIGHLIGHTS.map(({ Icon, title, desc, tone }) => (
              <div
                key={title}
                className="flex items-start gap-3.5 rounded-2xl border border-white/12 bg-white/[0.06] p-4 backdrop-blur-md transition-colors hover:bg-white/[0.1]"
              >
                <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ring-1 ${tone}`}>
                  <Icon className="h-5 w-5" strokeWidth={1.9} />
                </span>
                <div className="min-w-0">
                  <h2 className="text-sm font-semibold text-white">{title}</h2>
                  <p className="mt-0.5 text-xs leading-relaxed text-blue-100/75">{desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Bottom Trust & Dubai HQ Strip */}
        <div className="relative z-10 flex flex-wrap items-center justify-between gap-3 border-t border-white/12 pt-5 text-xs text-blue-100/75">
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="h-4 w-4 text-[#60A5FA]" />
            Isolated multi-tenant security &amp; encrypted sessions
          </span>
          <span className="inline-flex items-center gap-1.5">
            <MapPin className="h-3.5 w-3.5 text-[#93C5FD]" />
            Business Bay, Dubai, UAE
          </span>
        </div>
      </aside>

      {/* Sign-In Column (Floating Card on Mobile, Clean Full-Height Column on Desktop) */}
      <main className="relative z-10 -mt-8 flex flex-1 flex-col justify-between px-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:px-6 lg:col-span-5 lg:mt-0 lg:min-h-screen lg:bg-white lg:px-12 lg:py-8 xl:px-16">
        {/* Desktop Top Link */}
        <div className="hidden items-center justify-end lg:flex">
          <a
            href="https://thegreaterchange.com"
            target="_blank"
            rel="noreferrer"
            className="text-xs font-semibold text-[#64748B] transition-colors hover:text-[#2563EB]"
          >
            thegreaterchange.com ↗
          </a>
        </div>

        {/* Sign-In Card */}
        <section className="ui-modal-in mx-auto w-full max-w-[410px] rounded-3xl border border-[#E2E8F0] bg-white p-6 shadow-xl shadow-slate-900/10 sm:p-7 lg:my-auto lg:max-w-[390px] lg:rounded-none lg:border-0 lg:bg-transparent lg:p-0 lg:py-8 lg:shadow-none">
          <div className="mb-6 lg:mb-7">
            <div className="mb-4 hidden items-center gap-2.5 lg:inline-flex">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#EFF6FF] text-[#2563EB] ring-1 ring-[#BFDBFE]">
                <Lock className="h-4 w-4" strokeWidth={2.2} />
              </span>
              <span className="text-xs font-bold uppercase tracking-[0.16em] text-[#2563EB]">
                GrechaHR Portal
              </span>
            </div>
            <h2 className="text-xl font-bold tracking-tight text-[#0F172A] sm:text-2xl lg:text-[28px]">
              Welcome back
            </h2>
            <p className="mt-1 text-[13.5px] leading-snug text-[#64748B] lg:mt-1.5 lg:text-sm">
              Sign in with your work email to access your HR workspace.
            </p>
          </div>

          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <div>
              <label htmlFor="login-email" className="mb-1.5 block text-xs font-semibold text-[#334155]">
                Work Email
              </label>
              <div className="relative">
                <Mail
                  className="pointer-events-none absolute left-3.5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-[#94A3B8]"
                  strokeWidth={1.75}
                />
                <input
                  id="login-email"
                  {...register('usernameOrEmail', { required: 'Work email is required' })}
                  type="email"
                  inputMode="email"
                  autoCapitalize="none"
                  autoCorrect="off"
                  autoComplete="username"
                  placeholder="name@company.com"
                  className="block h-12 w-full rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] pl-11 pr-4 text-base font-medium text-[#0F172A] placeholder:text-[#94A3B8] outline-none transition-all duration-150 hover:border-[#94A3B8] focus:border-[#2563EB] focus:bg-white focus:ring-4 focus:ring-[#2563EB]/12 lg:h-11 lg:text-[14.5px]"
                />
              </div>
              {errors.usernameOrEmail && (
                <p className="mt-1.5 text-xs font-medium text-[#DC2626]">{errors.usernameOrEmail.message}</p>
              )}
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <label htmlFor="login-password" className="block text-xs font-semibold text-[#334155]">
                  Password
                </label>
                <Link
                  to="/forgot-password"
                  className="text-xs font-semibold text-[#2563EB] transition-colors hover:text-[#1D4ED8] hover:underline"
                >
                  Forgot password?
                </Link>
              </div>
              <div className="relative">
                <Lock
                  className="pointer-events-none absolute left-3.5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-[#94A3B8]"
                  strokeWidth={1.75}
                />
                <input
                  id="login-password"
                  {...register('password', { required: 'Password is required' })}
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  placeholder="Enter your password"
                  className="block h-12 w-full rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] pl-11 pr-12 text-base font-medium text-[#0F172A] placeholder:text-[#94A3B8] outline-none transition-all duration-150 hover:border-[#94A3B8] focus:border-[#2563EB] focus:bg-white focus:ring-4 focus:ring-[#2563EB]/12 lg:h-11 lg:pr-11 lg:text-[14.5px]"
                />
                <button
                  type="button"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  aria-pressed={showPassword}
                  onClick={toggleShowPassword}
                  className="absolute right-2 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-[#94A3B8] transition-colors hover:bg-[#EFF6FF] hover:text-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/25 lg:h-8 lg:w-8"
                >
                  {showPassword ? (
                    <EyeOff className="h-[18px] w-[18px]" strokeWidth={1.75} />
                  ) : (
                    <Eye className="h-[18px] w-[18px]" strokeWidth={1.75} />
                  )}
                </button>
              </div>
              {errors.password && (
                <p className="mt-1.5 text-xs font-medium text-[#DC2626]">{errors.password.message}</p>
              )}
            </div>

            <label className="flex cursor-pointer items-center gap-2.5 py-0.5 text-xs font-medium text-[#475569] select-none">
              <input
                type="checkbox"
                className="h-4 w-4 rounded border-[#CBD5E1] text-[#2563EB] focus:ring-[#2563EB]"
              />
              Keep me signed in on this device
            </label>

            {sessionPrompt && !error && (
              <div className="rounded-xl border border-[#BFDBFE] bg-[#EFF6FF] px-3.5 py-2.5 text-xs font-medium text-[#1D4ED8]">
                Your session expired. Please sign in to continue.
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800"
              >
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="group mt-1 flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#2563EB] px-5 text-[15px] font-semibold text-white shadow-md shadow-[#2563EB]/25 transition-all duration-150 hover:bg-[#1D4ED8] active:scale-[0.99] focus:outline-none focus:ring-4 focus:ring-[#2563EB]/25 disabled:cursor-not-allowed disabled:opacity-55 lg:h-11 lg:text-sm"
            >
              {loading && <Loader2 className="h-4 w-4 animate-spin" strokeWidth={2} />}
              <span>{loading ? 'Signing in…' : 'Sign In'}</span>
              {!loading && (
                <ArrowRight
                  className="h-4 w-4 transition-transform duration-150 group-hover:translate-x-0.5"
                  strokeWidth={2}
                />
              )}
            </button>
          </form>

          <div className="mt-5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3 text-center lg:mt-6">
            <p className="flex items-center justify-center gap-1.5 text-xs font-semibold text-[#1E3A8A]">
              <ShieldCheck className="h-4 w-4 text-[#2563EB]" />
              Secure · Reliable · Intelligent
            </p>
            <p className="mt-1 text-[11.5px] text-[#64748B]">
              Need workspace access? Contact your HR administrator.
            </p>
          </div>
        </section>

        {/* Clean Responsive Footer */}
        <footer className="mx-auto mt-6 flex w-full max-w-[410px] flex-col items-center gap-2 pt-2 text-center text-xs text-[#64748B] lg:mx-0 lg:mt-0 lg:max-w-none lg:flex-row lg:justify-between lg:border-t lg:border-[#F1F5F9] lg:pt-4 lg:text-left">
          <nav aria-label="Legal information" className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 lg:order-2">
            <a
              href="https://thegreaterchange.com"
              target="_blank"
              rel="noreferrer"
              className="font-semibold text-[#2563EB] hover:underline lg:hidden"
            >
              thegreaterchange.com ↗
            </a>
            <Link to="/privacy-policy" className="font-medium text-[#475569] hover:text-[#2563EB] hover:underline">
              Privacy Policy
            </Link>
            <Link to="/terms-and-conditions" className="font-medium text-[#475569] hover:text-[#2563EB] hover:underline">
              Terms &amp; Conditions
            </Link>
          </nav>
          <span className="lg:order-1">
            © {new Date().getFullYear()} <strong className="font-semibold text-[#0F172A]">GrechaHR</strong> · The Greater Change
          </span>
        </footer>
      </main>
    </div>
  )
}
