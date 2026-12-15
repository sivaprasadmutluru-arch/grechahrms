import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Megaphone } from 'lucide-react'
import { useDispatch } from 'react-redux'
import api from '../../services/api'
import { fetchUnreadCount } from '../notifications/notificationsSlice'
import Button from '../../components/common/Button'

export default function AnnouncementAlert() {
  const dispatch = useDispatch()
  const [alerts, setAlerts] = useState([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const acknowledged = useRef(new Set())

  useEffect(() => {
    const controller = new AbortController()
    let loading = false
    async function refresh() {
      if (loading || document.visibilityState === 'hidden') return
      loading = true
      try {
        const { data } = await api.get('/notifications/announcement-alerts', { signal: controller.signal })
        if (!controller.signal.aborted) setAlerts(data.filter(item => !acknowledged.current.has(item.id)))
      } catch { /* The next poll retries without interrupting the employee's work. */ }
      finally { loading = false }
    }
    refresh()
    const timer = setInterval(refresh, 30000)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      controller.abort()
      clearInterval(timer)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [])

  const alert = alerts[0]

  const dismiss = useCallback(async () => {
    if (!alert || busy) return
    setBusy(true)
    setError('')
    try {
      await api.post(`/notifications/${alert.id}/read`)
      acknowledged.current.add(alert.id)
      setAlerts(current => current.filter(item => item.id !== alert.id))
      dispatch(fetchUnreadCount())
    } catch {
      setError('Could not mark this announcement as read. Please retry.')
    } finally {
      setBusy(false)
    }
  }, [alert, busy, dispatch])

  if (!alert) return null
  return (
    <section
      aria-label="New announcement"
      className="ui-modal-in fixed right-3 top-16 z-40 w-[calc(100%-1.5rem)] max-w-sm rounded-xl border border-[#BFDBFE] bg-white p-4 shadow-xl shadow-slate-900/10 sm:right-5"
    >
      <div role="status" className="flex items-start gap-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#EFF6FF] text-[#2563EB] ring-1 ring-[#DBEAFE]">
          <Megaphone aria-hidden="true" className="h-4 w-4" strokeWidth={1.85} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-semibold uppercase tracking-[0.07em] text-[#2563EB]">Company announcement</p>
          <p className="mt-1 break-words text-[13.5px] font-semibold text-[#0F172A]">{alert.title}</p>
          {alert.message && (
            <p className="mt-1 max-h-28 overflow-auto whitespace-pre-wrap break-words text-[13px] text-[#475569]">
              {alert.message}
            </p>
          )}
        </div>
      </div>
      {error && <p role="alert" className="mt-2 text-xs text-[#DC2626]">{error}</p>}
      <div className="mt-3.5 flex items-center justify-end gap-3 text-[13px]">
        <Link to="/notifications" className="font-medium text-[#2563EB] hover:text-[#1D4ED8] hover:underline">
          View notifications
        </Link>
        <Button type="button" size="sm" loading={busy} onClick={dismiss}>
          {busy ? 'Saving...' : 'Mark read'}
        </Button>
      </div>
    </section>
  )
}
