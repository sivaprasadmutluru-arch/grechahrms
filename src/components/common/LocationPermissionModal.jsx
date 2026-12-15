import { MapPin, AlertTriangle } from 'lucide-react'
import Modal from './Modal'
import Button from './Button'

function detectPlatform() {
  const ua = navigator.userAgent || ''
  if (/Android/i.test(ua)) return 'android'
  if (/iPhone|iPad|iPod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) return 'ios'
  if (/Mac/i.test(navigator.platform)) return 'mac'
  if (/Win/i.test(navigator.platform)) return 'windows'
  return 'other'
}

const LOCATION_SERVICES_HELP = {
  android: "Open your phone's Settings → Location and turn it on, then Settings → Apps → your browser → Permissions → Location, and set it to Allow.",
  ios: 'Open Settings → Privacy & Security → Location Services, turn it on, then find your browser in the list below and set it to "While Using the App".',
  mac: 'macOS can block location for the whole browser even when the site is allowed. Go to System Settings → Privacy & Security → Location Services, turn it on, and make sure your browser is checked in the list.',
  windows: 'Go to Settings → Privacy & security → Location, turn on "Location services", and make sure your browser is allowed to access it.',
  other: "Check your device's location settings and make sure this browser is allowed to use them.",
}

export default function LocationPermissionModal({ phase, busy, reason, onAllow, onRetry, onCancel }) {
  const open = phase === 'prompt' || phase === 'blocked'
  const isBlocked = phase === 'blocked'
  const platform = detectPlatform()
  const isTouch = platform === 'android' || platform === 'ios'

  return (
    <Modal
      open={open}
      onClose={onCancel}
      title="Location Access Required"
      size="sm"
      loading={busy}
      footer={
        <div className="flex justify-end gap-2.5">
          <Button type="button" variant="secondary" onClick={onCancel} disabled={busy}>
            Cancel
          </Button>
          {isBlocked ? (
            <Button type="button" onClick={onRetry} loading={busy}>
              {busy ? 'Checking...' : 'Try Again'}
            </Button>
          ) : (
            <Button type="button" onClick={onAllow} loading={busy}>
              {busy ? 'Requesting...' : 'Allow Location'}
            </Button>
          )}
        </div>
      }
    >
      <div className="space-y-4">
        <div className="flex items-start gap-3">
          <div className={`flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full ring-1 ${isBlocked ? 'bg-[#FEF2F2] text-[#DC2626] ring-[#FECACA]' : 'bg-[#EFF6FF] text-[#2563EB] ring-[#DBEAFE]'}`}>
            {isBlocked
              ? <AlertTriangle className="h-5 w-5" strokeWidth={1.75} />
              : <MapPin className="h-5 w-5" strokeWidth={1.75} />}
          </div>
          <p className="text-[13.5px] leading-relaxed text-[#475569]">
            {isBlocked
              ? (reason || "We couldn't get your location, so we can't record where you clock in and out.")
              : 'GrechaHR needs your location to record where you clock in and out. Your browser will ask you to confirm.'}
          </p>
        </div>

        {isBlocked && (
          <div className="space-y-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 text-[13px] text-[#475569]">
            <div>
              <p className="font-semibold text-[#0F172A]">1. Site permission</p>
              <p className="mt-0.5">
                {isTouch ? 'Tap' : 'Click'} the lock or info icon next to the address bar and set &quot;Location&quot; to Allow.
              </p>
            </div>
            <div>
              <p className="font-semibold text-[#0F172A]">2. Your device&apos;s location settings</p>
              <p className="mt-0.5">{LOCATION_SERVICES_HELP[platform]}</p>
            </div>
            <div>
              <p className="font-semibold text-[#0F172A]">3. Connection</p>
              <p className="mt-0.5">
                {platform === 'android' || platform === 'ios'
                  ? 'Make sure Wi-Fi or mobile data is on for a faster, more accurate fix.'
                  : 'Make sure Wi-Fi is on — desktop browsers use it to estimate your position.'}
              </p>
            </div>
          </div>
        )}
      </div>
    </Modal>
  )
}
