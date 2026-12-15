import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { useDispatch } from 'react-redux'
import { Link, useSearchParams } from 'react-router-dom'
import { KeyRound, Loader2 } from 'lucide-react'
import { forgotPassword, resetPassword } from './authSlice'
import toast from 'react-hot-toast'

export default function ForgotPasswordPage() {
  const dispatch = useDispatch()
  const [step] = useState('request')
  const [searchParams] = useSearchParams()
  const [loading, setLoading] = useState(false)
  const [setupToken] = useState(() => new URLSearchParams(window.location.hash.slice(1)).get('setup'))
  useEffect(() => {
    if (setupToken) window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search)
  }, [setupToken])

  const requestForm = useForm()
  const resetForm = useForm()

  const onRequestSubmit = async (data) => {
    setLoading(true)
    try {
      await dispatch(forgotPassword(data)).unwrap()
      toast.success('Reset instructions sent to your email')
    } catch (err) {
      toast.error(err || 'Failed to send reset email')
    } finally {
      setLoading(false)
    }
  }

  const onResetSubmit = async (data) => {
    if (data.newPassword !== data.confirmPassword) {
      toast.error('Passwords do not match')
      return
    }
    setLoading(true)
    try {
      await dispatch(resetPassword({ token: setupToken || data.token, newPassword: data.newPassword })).unwrap()
      toast.success('Password reset successfully')
      window.location.href = '/login'
    } catch (err) {
      toast.error(err || 'Failed to reset password')
    } finally {
      setLoading(false)
    }
  }

  const resetToken = searchParams.get('token')
  const isResetting = step === 'reset' || Boolean(resetToken || setupToken)
  const inputCls = 'block h-10 w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-[13.5px] text-[#0F172A] placeholder:text-[#94A3B8] transition-all duration-150 hover:border-[#94A3B8] focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/15'

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#F5F7FA] p-4">
      <div className="ui-modal-in w-full max-w-md">
        <div className="mb-6 text-center">
          <div className="mb-3 inline-flex h-14 w-14 items-center justify-center rounded-2xl border border-[#DBEAFE] bg-white shadow-sm">
            <KeyRound className="h-6 w-6 text-[#2563EB]" strokeWidth={1.85} />
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight text-[#0F172A]">
            Grecha<span className="text-[#2563EB]">HR</span>
          </h1>
          <p className="mt-1 text-sm text-[#64748B]">Password Recovery</p>
        </div>

        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-7 shadow-lg shadow-slate-900/5 sm:p-8">
          {!isResetting ? (
            <>
              <h2 className="mb-1.5 text-lg font-semibold text-[#0F172A]">Forgot your password?</h2>
              <p className="mb-5 text-[13.5px] text-[#64748B]">Enter your email and we&apos;ll send reset instructions.</p>
              <form onSubmit={requestForm.handleSubmit(onRequestSubmit)} className="space-y-4">
                <div>
                  <label className="mb-1.5 block text-[12.5px] font-medium text-[#334155]">Email Address</label>
                  <input
                    {...requestForm.register('email', { required: 'Email is required' })}
                    type="email"
                    placeholder="you@company.com"
                    className={inputCls}
                  />
                  {requestForm.formState.errors.email && (
                    <p className="mt-1 text-xs text-[#DC2626]">{requestForm.formState.errors.email.message}</p>
                  )}
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-[#2563EB] text-[14px] font-semibold text-white shadow-xs transition-colors hover:bg-[#1D4ED8] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30 disabled:cursor-not-allowed disabled:opacity-55"
                >
                  {loading && <Loader2 className="h-4 w-4 animate-spin" strokeWidth={2} />}
                  <span>{loading ? 'Sending...' : 'Send Reset Instructions'}</span>
                </button>
              </form>
            </>
          ) : (
            <>
              <h2 className="mb-1.5 text-lg font-semibold text-[#0F172A]">{setupToken ? 'Set your password' : 'Reset your password'}</h2>
              <p className="mb-5 text-[13.5px] text-[#64748B]">
                {setupToken ? 'Choose a password for your GrechaHR account.' : 'Enter the token from your email and choose a new password.'}
              </p>
              <form onSubmit={resetForm.handleSubmit(onResetSubmit)} className="space-y-4">
                {!setupToken && (
                  <div>
                    <label className="mb-1.5 block text-[12.5px] font-medium text-[#334155]">Reset Token</label>
                    <input
                      {...resetForm.register('token', { required: 'Token is required' })}
                      defaultValue={resetToken || ''}
                      type="text"
                      placeholder="Paste your reset token"
                      className={inputCls}
                    />
                    {resetForm.formState.errors.token && (
                      <p className="mt-1 text-xs text-[#DC2626]">{resetForm.formState.errors.token.message}</p>
                    )}
                  </div>
                )}
                <div>
                  <label className="mb-1.5 block text-[12.5px] font-medium text-[#334155]">New Password</label>
                  <input
                    {...resetForm.register('newPassword', { required: 'Password is required', minLength: { value: 8, message: 'Minimum 8 characters' } })}
                    type="password"
                    placeholder="New password"
                    className={inputCls}
                  />
                  {resetForm.formState.errors.newPassword && (
                    <p className="mt-1 text-xs text-[#DC2626]">{resetForm.formState.errors.newPassword.message}</p>
                  )}
                </div>
                <div>
                  <label className="mb-1.5 block text-[12.5px] font-medium text-[#334155]">Confirm Password</label>
                  <input
                    {...resetForm.register('confirmPassword', { required: 'Please confirm your password' })}
                    type="password"
                    placeholder="Confirm new password"
                    className={inputCls}
                  />
                  {resetForm.formState.errors.confirmPassword && (
                    <p className="mt-1 text-xs text-[#DC2626]">{resetForm.formState.errors.confirmPassword.message}</p>
                  )}
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-[#2563EB] text-[14px] font-semibold text-white shadow-xs transition-colors hover:bg-[#1D4ED8] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30 disabled:cursor-not-allowed disabled:opacity-55"
                >
                  {loading && <Loader2 className="h-4 w-4 animate-spin" strokeWidth={2} />}
                  <span>{loading ? 'Resetting...' : 'Reset Password'}</span>
                </button>
              </form>
            </>
          )}

          <div className="mt-6 text-center">
            <Link to="/login" className="text-[13.5px] font-semibold text-[#2563EB] transition-colors hover:text-[#1D4ED8]">
              Back to Sign In
            </Link>
          </div>
        </div>
      </div>
    </div>
  )
}
