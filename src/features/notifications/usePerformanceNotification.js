import { useRef } from 'react'
import { useDispatch } from 'react-redux'
import { useNavigate } from 'react-router-dom'
import toast from 'react-hot-toast'
import useAuth from '../../hooks/useAuth'
import { setSelectedCompany, setEnterpriseBranchFilter } from '../auth/authSlice'
import { validateCompanyScope } from '../platform/platformSlice'
import { performanceNotificationTarget } from './performanceNotificationRoute'

export default function usePerformanceNotification() {
  const dispatch = useDispatch(), navigate = useNavigate(), auth = useAuth(), opening = useRef(false)
  return async (notification, beforeNavigate) => {
    const target = performanceNotificationTarget(notification)
    if (!target || opening.current) return false
    opening.current = true
    try {
      const switchCompany = target.companyId && Number(auth.effectiveCompanyId) !== target.companyId
      const multiCompany = auth.isPlatformAdmin() || auth.isSuperAdmin() || auth.isAccountManager()
      const enterprise = auth.isCompanyAdmin()
      if (switchCompany) {
        if (!multiCompany && !enterprise) throw new Error('Select the notification’s company before opening this performance request.')
        const result = await dispatch(validateCompanyScope(target.companyId)).unwrap()
        if (!result.valid) throw new Error('You no longer have access to the company for this performance request.')
      }
      // Mark the notification in its originating tenant before changing the selected scope.
      if (beforeNavigate) await beforeNavigate()
      if (switchCompany) {
        if (multiCompany) {
          dispatch(setSelectedCompany(target.companyId))
          dispatch(setEnterpriseBranchFilter(null))
        } else dispatch(setEnterpriseBranchFilter(target.companyId))
      }
      navigate(target.path)
      return true
    } catch (error) {
      toast.error(typeof error === 'string' ? error : error.message || 'Could not open this performance request.')
      return false
    } finally { opening.current = false }
  }
}
