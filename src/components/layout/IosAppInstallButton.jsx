import { memo, useCallback, useMemo, useState } from 'react'
import { Check, Copy, Download, PlusSquare, Share } from 'lucide-react'
import toast from 'react-hot-toast'
import Modal from '../common/Modal'
import Button from '../common/Button'

const APP_URL = 'https://grecha.ai'
const SHARE_STEPS = [
  'How to install GrechaHR on iPhone:',
  '1. Open https://grecha.ai in Safari on your iPhone and sign in.',
  '2. Tap the Share icon at the bottom of Safari.',
  '3. Tap "Add to Home Screen" → "Add", then open GrechaHR from your Home Screen.',
].join('\n')

function AppleIcon({ className = 'h-4 w-4' }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
      <path d="M16.365 1.43c0 1.14-.493 2.27-1.177 3.08-.744.9-1.99 1.57-2.987 1.57-.12 0-.23-.02-.3-.03-.01-.06-.04-.22-.04-.39 0-1.15.572-2.27 1.206-2.98.804-.94 2.142-1.64 3.248-1.68.03.13.05.28.05.43zm4.565 15.71c-.03.07-.463 1.58-1.518 3.12-.945 1.34-1.94 2.71-3.43 2.71-1.517 0-1.9-.88-3.63-.88-1.698 0-2.302.91-3.67.91-1.377 0-2.332-1.26-3.428-2.8-1.287-1.82-2.323-4.63-2.323-7.28 0-4.28 2.797-6.55 5.552-6.55 1.448 0 2.675.95 3.6.95.865 0 2.222-1.01 3.902-1.01.613 0 2.886.06 4.374 2.19-.13.09-2.383 1.37-2.383 4.19 0 3.26 2.854 4.42 2.955 4.45z" />
    </svg>
  )
}

function isRunningStandalone() {
  if (typeof window === 'undefined') return false
  return window.navigator?.standalone === true || Boolean(window.matchMedia?.('(display-mode: standalone)')?.matches)
}

function isIosDevice() {
  if (typeof navigator === 'undefined') return false
  const ua = navigator.userAgent || ''
  return /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
}

function IosAppInstallButton() {
  const standalone = useMemo(() => isRunningStandalone(), [])
  const onIos = useMemo(() => isIosDevice(), [])
  const canNativeShare = useMemo(
    () => typeof navigator !== 'undefined' && typeof navigator.share === 'function',
    []
  )
  const [open, setOpen] = useState(false)
  const [copiedLink, setCopiedLink] = useState(false)

  const handleOpen = useCallback(() => setOpen(true), [])
  const handleClose = useCallback(() => setOpen(false), [])

  const handleCopyLink = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(APP_URL)
      setCopiedLink(true)
      toast.success('Copied https://grecha.ai')
      setTimeout(() => setCopiedLink(false), 2000)
    } catch {
      toast.error('Could not copy link')
    }
  }, [])

  const handleCopySteps = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(SHARE_STEPS)
      toast.success('Copied iPhone install steps')
    } catch {
      toast.error('Could not copy steps')
    }
  }, [])

  const handleNativeShare = useCallback(async () => {
    try {
      await navigator.share({
        title: 'GrechaHR',
        text: 'Install GrechaHR on your iPhone Home Screen',
        url: APP_URL,
      })
    } catch {
      // User dismissed share sheet.
    }
  }, [])

  if (standalone) return null

  return (
    <>
      <button
        type="button"
        onClick={handleOpen}
        title="Download GrechaHR for iOS (iPhone)"
        className="inline-flex h-9 items-center gap-2 rounded-lg border border-[#CBD5E1] bg-white px-3.5 text-[13px] font-semibold text-[#0F172A] shadow-2xs transition-all duration-150 hover:border-[#93C5FD] hover:bg-[#EFF6FF] hover:text-[#1D4ED8] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]/25"
      >
        <AppleIcon className="h-4 w-4 text-[#0F172A]" />
        <span>iOS App</span>
        <Download className="h-3.5 w-3.5 text-[#2563EB]" strokeWidth={2.2} />
      </button>

      <Modal
        open={open}
        onClose={handleClose}
        size="md"
        title="Install GrechaHR on iPhone"
        subtitle="Use GrechaHR full-screen like a native iOS app — no App Store download needed."
        footer={
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Button type="button" variant="secondary" size="sm" onClick={handleCopySteps}>
              <Copy className="h-3.5 w-3.5" strokeWidth={2} />
              <span>Copy steps</span>
            </Button>
            <div className="flex items-center gap-2">
              {onIos && canNativeShare && (
                <Button type="button" variant="secondary" size="sm" onClick={handleNativeShare}>
                  <Share className="h-3.5 w-3.5" strokeWidth={2} />
                  <span>Open Share</span>
                </Button>
              )}
              <Button type="button" size="sm" onClick={handleClose}>
                Done
              </Button>
            </div>
          </div>
        }
      >
        <div className="space-y-4">
          <div className="flex items-center gap-3.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5">
            <img
              src="/apple-touch-icon.png"
              alt="GrechaHR"
              className="h-12 w-12 shrink-0 rounded-xl border border-[#E2E8F0] shadow-xs"
            />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-[14.5px] font-semibold text-[#0F172A]">GrechaHR for iOS</p>
                <span className="rounded-full bg-[#EFF6FF] px-2 py-0.5 text-[11px] font-semibold text-[#1D4ED8] ring-1 ring-[#BFDBFE]">
                  Instant Install
                </span>
              </div>
              <p className="mt-0.5 text-[12.5px] text-[#64748B]">
                Clock In/Out with GPS, Leaves, Payslips &amp; Performance in full-screen app mode.
              </p>
            </div>
          </div>

          <ol className="space-y-3 text-[13px] text-[#334155]">
            <li className="flex items-start gap-3">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#EFF6FF] text-xs font-bold text-[#2563EB] ring-1 ring-[#BFDBFE]">
                1
              </span>
              <div className="min-w-0 flex-1 pt-0.5">
                <p className="font-medium text-[#0F172A]">
                  Open <span className="font-semibold text-[#2563EB]">https://grecha.ai</span> in Safari on your iPhone
                </p>
                <div className="mt-1.5 flex items-center gap-2">
                  <code className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-1 text-[12px] text-[#334155]">
                    {APP_URL}
                  </code>
                  <button
                    type="button"
                    onClick={handleCopyLink}
                    className="inline-flex items-center gap-1 rounded-md border border-[#CBD5E1] bg-white px-2 py-1 text-[11.5px] font-medium text-[#334155] transition-colors hover:border-[#93C5FD] hover:text-[#1D4ED8]"
                  >
                    {copiedLink ? <Check className="h-3.5 w-3.5 text-[#047857]" strokeWidth={2.2} /> : <Copy className="h-3.5 w-3.5" strokeWidth={2} />}
                    <span>{copiedLink ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>
              </div>
            </li>

            <li className="flex items-start gap-3">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#EFF6FF] text-xs font-bold text-[#2563EB] ring-1 ring-[#BFDBFE]">
                2
              </span>
              <p className="pt-0.5">
                Tap the{' '}
                <span className="inline-flex items-center gap-1 rounded-md bg-[#EFF6FF] px-1.5 py-0.5 font-semibold text-[#1D4ED8]">
                  <Share className="h-3.5 w-3.5" strokeWidth={2} /> Share
                </span>{' '}
                icon at the bottom of Safari.
              </p>
            </li>

            <li className="flex items-start gap-3">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#EFF6FF] text-xs font-bold text-[#2563EB] ring-1 ring-[#BFDBFE]">
                3
              </span>
              <p className="pt-0.5">
                Scroll down, tap{' '}
                <span className="inline-flex items-center gap-1 rounded-md bg-[#EFF6FF] px-1.5 py-0.5 font-semibold text-[#1D4ED8]">
                  <PlusSquare className="h-3.5 w-3.5" strokeWidth={2} /> Add to Home Screen
                </span>
                , then tap <strong className="text-[#0F172A]">Add</strong>.
              </p>
            </li>
          </ol>

          <p className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-[12px] text-[#64748B]">
            Open <strong className="text-[#334155]">GrechaHR</strong> from your Home Screen icon and tap <strong className="text-[#334155]">Allow</strong> when asked for Location access so GPS Clock In/Out works smoothly.
          </p>
        </div>
      </Modal>
    </>
  )
}

export default memo(IosAppInstallButton)
