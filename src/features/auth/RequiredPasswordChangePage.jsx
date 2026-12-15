import { useForm } from 'react-hook-form'
import { useDispatch, useSelector } from 'react-redux'
import { Navigate, useNavigate } from 'react-router-dom'
import { KeyRound, Lock } from 'lucide-react'
import { toast } from 'react-hot-toast'
import { changePassword, selectAuth } from './authSlice'

export default function RequiredPasswordChangePage() {
  const dispatch = useDispatch()
  const navigate = useNavigate()
  const { isAuthenticated, user } = useSelector(selectAuth)
  const { register, handleSubmit, watch, formState: { errors, isSubmitting } } = useForm()

  if (!isAuthenticated) return <Navigate to="/login" replace />
  if (!user?.mustChangePassword) return <Navigate to="/dashboard" replace />

  const onSubmit = async (data) => {
    const result = await dispatch(changePassword({
      currentPassword: data.currentPassword,
      newPassword: data.newPassword,
    }))
    if (changePassword.rejected.match(result)) {
      toast.error(result.payload || 'Unable to change password')
      return
    }
    toast.success('Password updated. Please sign in with your new password.')
    navigate('/login', { replace: true })
  }

  const fieldClass = 'h-11 w-full rounded-lg border border-[#CBD5E1] bg-white px-3.5 text-[14px] text-[#0F172A] outline-none transition-all duration-150 hover:border-[#94A3B8] focus:border-[#2563EB] focus:ring-4 focus:ring-[#2563EB]/15'

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#F5F7FA] px-4 py-8">
      <section className="ui-modal-in w-full max-w-md rounded-2xl border border-[#E2E8F0] bg-white p-7 shadow-lg shadow-slate-900/5">
        <div className="mb-5 flex h-12 w-12 items-center justify-center rounded-xl bg-[#EFF6FF] text-[#2563EB] ring-1 ring-[#DBEAFE]">
          <KeyRound className="h-6 w-6" strokeWidth={1.85} />
        </div>
        <h1 className="text-xl font-bold text-[#0F172A]">Create a new password</h1>
        <p className="mt-1.5 text-[13.5px] leading-relaxed text-[#64748B]">
          This is your first sign-in. Change the temporary password before continuing to GrechaHR.
        </p>

        <form onSubmit={handleSubmit(onSubmit)} className="mt-6 space-y-4">
          <div>
            <label className="mb-1.5 block text-[12.5px] font-medium text-[#334155]">Temporary password</label>
            <input type="password" autoComplete="current-password" className={fieldClass}
              {...register('currentPassword', { required: 'Temporary password is required' })} />
            {errors.currentPassword && <p className="mt-1 text-xs text-[#DC2626]">{errors.currentPassword.message}</p>}
          </div>
          <div>
            <label className="mb-1.5 block text-[12.5px] font-medium text-[#334155]">New password</label>
            <input type="password" autoComplete="new-password" className={fieldClass}
              {...register('newPassword', { required: 'New password is required', minLength: { value: 8, message: 'Use at least 8 characters' } })} />
            {errors.newPassword && <p className="mt-1 text-xs text-[#DC2626]">{errors.newPassword.message}</p>}
          </div>
          <div>
            <label className="mb-1.5 block text-[12.5px] font-medium text-[#334155]">Confirm new password</label>
            <input type="password" autoComplete="new-password" className={fieldClass}
              {...register('confirmPassword', {
                required: 'Please confirm the new password',
                validate: (value) => value === watch('newPassword') || 'Passwords do not match',
              })} />
            {errors.confirmPassword && <p className="mt-1 text-xs text-[#DC2626]">{errors.confirmPassword.message}</p>}
          </div>
          <button type="submit" disabled={isSubmitting}
            className="flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#2563EB] text-[14.5px] font-semibold text-white shadow-xs transition-colors hover:bg-[#1D4ED8] disabled:opacity-60">
            <Lock className="h-4 w-4" strokeWidth={1.9} />
            {isSubmitting ? 'Updating password...' : 'Change password and continue'}
          </button>
        </form>
      </section>
    </main>
  )
}
