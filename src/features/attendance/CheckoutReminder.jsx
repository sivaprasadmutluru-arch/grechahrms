import { useCallback, useEffect, useRef, useState } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { useNavigate } from 'react-router-dom'
import { Clock, Volume2, VolumeX } from 'lucide-react'
import api from '../../services/api'
import { notificationChime, readSoundPreference } from '../../utils/notificationChime'
import { selectUser, setNotificationSoundEnabled } from '../auth/authSlice'
import Button from '../../components/common/Button'

/** HRMS notification, not a browser/phone push: polls while the portal is open. */
export default function CheckoutReminder({ userId }) {
  const dispatch = useDispatch()
  const navigate = useNavigate()
  const user = useSelector(selectUser)
  const meLoaded = useSelector(s => s.auth.meLoaded)

  const [alerts, setAlerts] = useState([])
  const [busy, setBusy] = useState(false)
  const [savingPref, setSavingPref] = useState(false)
  const [error, setError] = useState('')
  const dismissed = useRef(new Set())

  const [localPreference, setLocalPreference] = useState(() => {
    try { return readSoundPreference(window.localStorage, userId) } catch { return null }
  })

  // DB preference in `public.users.notification_sound_enabled` is authoritative once loaded;
  // localStorage acts as an immediate per-browser cache so the prompt never flickers or re-asks.
  const dbPref = user?.notificationSoundEnabled
  const soundPreference = typeof dbPref === 'boolean'
    ? (dbPref ? 'on' : 'off')
    : localPreference
  const soundEnabled = soundPreference === 'on'

  const [audioReady, setAudioReady] = useState(false)
  const played = useRef(new Set())

  useEffect(() => {
    if (!soundEnabled) return
    let active = true
    const unlock = () => {
      notificationChime.unlock().then(ready => {
        if (active) setAudioReady(ready)
      })
    }
    document.addEventListener('pointerdown', unlock)
    document.addEventListener('keydown', unlock)
    return () => {
      active = false
      document.removeEventListener('pointerdown', unlock)
      document.removeEventListener('keydown', unlock)
    }
  }, [soundEnabled])

  useEffect(() => {
    const controller = new AbortController()
    let loading = false
    async function refresh() {
      if (loading || document.visibilityState === 'hidden') return
      loading = true
      try {
        const { data } = await api.get('/attendance/checkout-reminders', { signal: controller.signal })
        if (!controller.signal.aborted) setAlerts(data.filter(item => !dismissed.current.has(item.id)))
      } catch { /* The next poll retries; do not interrupt other work on a network error. */ }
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

  useEffect(() => {
    if (!alert || !soundEnabled || !audioReady || played.current.has(alert.id)) return
    const key = `grecha.checkoutChime:${userId}:${alert.id}`
    try { if (sessionStorage.getItem(key)) { played.current.add(alert.id); return } } catch { /* Storage is optional. */ }
    if (notificationChime.play()) {
      played.current.add(alert.id)
      try { sessionStorage.setItem(key, 'played') } catch { /* Keep the in-memory guard. */ }
    }
  }, [alert?.id, soundEnabled, audioReady, userId])

  const persistSoundPreference = useCallback(async (enabled) => {
    setLocalPreference(enabled ? 'on' : 'off')
    dispatch(setNotificationSoundEnabled(enabled))
    try {
      localStorage.setItem(`grecha.notificationSound:${userId}`, enabled ? 'on' : 'off')
    } catch { /* Storage is optional. */ }
    setSavingPref(true)
    try {
      await api.post('/auth/notification-sound', { enabled })
    } catch {
      // Keep local & Redux state so the user is never nagged repeatedly even if offline
      // or before the backend migration is rolled out.
    } finally {
      setSavingPref(false)
    }
  }, [dispatch, userId])

  const toggleSound = useCallback(async () => {
    const enabled = !soundEnabled || (!alert && soundPreference === null)
    if (enabled) {
      const ready = await notificationChime.unlock()
      setAudioReady(ready)
      if (!ready) {
        setError('Your browser could not enable audio. Check its sound settings and try again.')
        return
      }
      if (!alert) notificationChime.play()
    }
    setError('')
    await persistSoundPreference(enabled)
  }, [alert, persistSoundPreference, soundEnabled, soundPreference])

  const declineSound = useCallback(async () => {
    setError('')
    await persistSoundPreference(false)
  }, [persistSoundPreference])

  const acknowledge = useCallback(async (openDashboard = false) => {
    if (!alert || busy) return
    setBusy(true)
    setError('')
    try {
      await api.post(`/notifications/${alert.id}/read`)
      dismissed.current.add(alert.id)
      setAlerts(current => current.filter(item => item.id !== alert.id))
      if (openDashboard) navigate('/dashboard')
    } catch {
      setError('Unable to dismiss the reminder. Please try again.')
    } finally {
      setBusy(false)
    }
  }, [alert, busy, navigate])

  // Wait until `/auth/me` has resolved before ever showing the one-time permission prompt,
  // so users who already saved `notification_sound_enabled` in DB never see it again.
  if (!alert && (!meLoaded || soundPreference !== null)) return null

  if (!alert) {
    return (
      <section
        aria-label="Notification sound permission"
        className="ui-modal-in fixed bottom-5 left-3 z-40 w-[calc(100%-1.5rem)] max-w-sm rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-xl shadow-slate-900/10 sm:left-auto sm:right-20"
      >
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EFF6FF] text-[#2563EB] ring-1 ring-[#DBEAFE]">
            <Volume2 className="h-5 w-5" strokeWidth={1.8} />
          </div>
          <div className="min-w-0">
            <h2 className="text-[14.5px] font-semibold text-[#0F172A]">Enable notification sound?</h2>
            <p className="mt-1 text-[13px] leading-relaxed text-[#64748B]">
              Allow a short chime for checkout reminders. Your choice is saved to your account so we won&apos;t ask again.
            </p>
          </div>
        </div>
        {error && <p role="alert" className="mt-2.5 text-xs text-[#DC2626]">{error}</p>}
        <div className="mt-4 flex justify-end gap-2">
          <Button type="button" variant="secondary" size="sm" onClick={declineSound} disabled={savingPref}>
            Not now
          </Button>
          <Button type="button" size="sm" onClick={toggleSound} loading={savingPref}>
            Enable sound
          </Button>
        </div>
      </section>
    )
  }

  return (
    <section
      role="status"
      aria-label="Checkout reminder"
      className="ui-modal-in fixed bottom-5 left-3 z-40 w-[calc(100%-1.5rem)] max-w-sm rounded-2xl border border-[#BFDBFE] bg-white p-5 shadow-xl shadow-slate-900/10 sm:left-auto sm:right-20"
    >
      <div className="flex items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EFF6FF] text-[#2563EB] ring-1 ring-[#DBEAFE]">
          <Clock className="h-5 w-5" strokeWidth={1.8} aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <h2 className="text-[14.5px] font-semibold text-[#0F172A]">{alert.title}</h2>
          <p className="mt-1 text-[13px] leading-relaxed text-[#475569]">{alert.message}</p>
        </div>
      </div>
      {error && <p role="alert" className="mt-3 text-xs text-[#DC2626]">{error}</p>}
      <button
        type="button"
        onClick={toggleSound}
        className="mt-3 inline-flex items-center gap-1.5 text-xs font-medium text-[#2563EB] transition-colors hover:text-[#1D4ED8] hover:underline"
        aria-pressed={soundEnabled}
      >
        {soundEnabled ? <Volume2 className="h-3.5 w-3.5" strokeWidth={1.9} /> : <VolumeX className="h-3.5 w-3.5" strokeWidth={1.9} />}
        <span>{soundEnabled ? 'Sound on · Mute' : 'Enable notification sound'}</span>
      </button>
      <div className="mt-4 flex justify-end gap-2">
        <Button type="button" variant="secondary" size="sm" disabled={busy} onClick={() => acknowledge()}>
          Dismiss
        </Button>
        <Button type="button" size="sm" loading={busy} onClick={() => acknowledge(true)}>
          Go to Check Out
        </Button>
      </div>
    </section>
  )
}
