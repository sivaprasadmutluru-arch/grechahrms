import { useEffect, useMemo, useState } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { fetchMyWorkInfo, selectEssWorkInfo } from '../../features/ess/essSlice'
import Avatar from './Avatar'
import useAuth from '../../hooks/useAuth'
import { API_BASE_URL } from '../../config/constants'

export default function WelcomeHeader() {
  const dispatch = useDispatch()
  const { user } = useAuth()
  const workInfo = useSelector(selectEssWorkInfo)

  useEffect(() => {
    if (!workInfo) dispatch(fetchMyWorkInfo())
  }, [dispatch, workInfo])

  const firstName = user?.firstName || user?.username || 'there'
  const companyName = user?.companyName
  const companyLogoUrl = user?.companyLogoUrl
  const [logoLoadError, setLogoLoadError] = useState(false)

  useEffect(() => { setLogoLoadError(false) }, [companyLogoUrl])

  const photoUrl = useMemo(() => (
    user?.photoPath
      ? (user.photoPath.startsWith('http')
          ? user.photoPath
          : `${API_BASE_URL.replace('/api', '')}/media/${user.photoPath.replace(/^\//, '')}`)
      : null
  ), [user?.photoPath])

  const jobPosition = workInfo?.jobPositionName

  return (
    <div className="flex w-full min-w-0 items-center rounded-xl border border-[#E2E8F0] bg-white px-5 py-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
      <div className="flex min-w-0 flex-1 items-center gap-3.5">
        <Avatar name={firstName} src={photoUrl} size="lg" className="shrink-0 ring-2 ring-[#EFF6FF]" />
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#94A3B8]">Welcome back</p>
          <h2 className="truncate text-[17px] font-semibold leading-snug tracking-tight text-[#0F172A]">{firstName}</h2>
          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
            {jobPosition && (
              <span className="truncate font-medium text-[#2563EB]">{jobPosition}</span>
            )}
            {jobPosition && companyName && (
              <span className="text-[#CBD5E1]" aria-hidden="true">·</span>
            )}
            {companyName && (
              <span className="inline-flex min-w-0 items-center gap-1.5 text-[#64748B]">
                {companyLogoUrl && !logoLoadError && (
                  <img
                    src={companyLogoUrl}
                    alt=""
                    className="h-3.5 w-3.5 shrink-0 rounded object-contain"
                    onError={() => setLogoLoadError(true)}
                  />
                )}
                <span className="truncate">{companyName}</span>
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
