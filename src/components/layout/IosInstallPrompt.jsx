import { memo, useCallback, useMemo, useState } from 'react'
import { PlusSquare, Share, X } from 'lucide-react'

const DISMISS_KEY = 'grecha_ios_install_prompt_dismissed_v1'

function detectIosSafariBrowser() {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false
  const ua = navigator.userAgent || ''
  const isIos = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  if (!isIos) return false
  const isStandalone = window.navigator.standalone === true || window.matchMedia?.('(display-mode: standalone)')?.matches
  return !isStandalone
}

function IosInstallPrompt() {
  const eligible = useMemo(() => {
    if (!detectIosSafariBrowser()) return false
    try {
      return localStorage.getItem(DISMISS_KEY) !== '1'
    } catch {
      return true
    }
  }, [])

  const [dismissed, setDismissed] = useState(false)

  const handleDismiss = useCallback(() => {
    setDismissed(true)
    try {
      localStorage.setItem(DISMISS_KEY, '1')
    } catch {
      // Ignore storage quota / private mode failures.
    }
  }, [])

  if (!eligible || dismissed) return null

  return (
    <div
      role="region"
      aria-label="Install GrechaHR app on iPhone"
      className="fixed inset-x-3 bottom-3 z-40 mx-auto max-w-md rounded-2xl border border-[#BFDBFE] bg-white/95 p-3.5 shadow-xl shadow-slate-900/12 backdrop-blur-md sm:inset-x-auto sm:right-4 sm:bottom-4"
      style={{ marginBottom: 'env(safe-area-inset-bottom, 0px)' }}
    >
      <div className="flex items-start gap-3">
        <img
          src="/apple-touch-icon.png"
          alt="GrechaHR"
          className="h-11 w-11 shrink-0 rounded-xl border border-[#E2E8F0] shadow-2xs"
        />
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-[13.5px] font-semibold text-[#0F172A]">Use GrechaHR as an iPhone App</p>
              <p className="mt-0.5 text-[12px] leading-snug text-[#475569]">
                Add GrechaHR to your Home Screen for full-screen access:
              </p>
            </div>
            <button
              type="button"
              onClick={handleDismiss}
              aria-label="Dismiss install tip"
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[#64748B] transition-colors hover:bg-[#F1F5F9] hover:text-[#0F172A]"
            >
              <X className="h-4 w-4" strokeWidth={2} />
            </button>
          </div>
          <ol className="mt-2 space-y-1 text-[12px] text-[#334155]">
            <li className="flex items-center gap-1.5">
              <span className="font-semibold text-[#2563EB]">1.</span>
              <span>Tap the</span>
              <span className="inline-flex items-center gap-1 rounded-md bg-[#EFF6FF] px-1.5 py-0.5 font-medium text-[#1D4ED8]">
                <Share className="h-3.5 w-3.5" strokeWidth={2} /> Share
              </span>
              <span>button in Safari</span>
            </li>
            <li className="flex items-center gap-1.5">
              <span className="font-semibold text-[#2563EB]">2.</span>
              <span>Tap</span>
              <span className="inline-flex items-center gap-1 rounded-md bg-[#EFF6FF] px-1.5 py-0.5 font-medium text-[#1D4ED8]">
                <PlusSquare className="h-3.5 w-3.5" strokeWidth={2} /> Add to Home Screen
              </span>
            </li>
          </ol>
        </div>
      </div>
    </div>
  )
}

export default memo(IosInstallPrompt)
