import { Fragment, useCallback, useEffect, useRef, useState } from 'react'
import { Dialog, DialogPanel, DialogTitle, Transition, TransitionChild } from '@headlessui/react'
import { X, Download, Printer, Loader2 } from 'lucide-react'
import { API_BASE_URL } from '../../config/constants'
import Button from './Button'

export default function PdfPreviewModal({ open, onClose, payslipId, fileName, companyId }) {
  const [blobUrl, setBlobUrl] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const iframeRef = useRef(null)

  useEffect(() => {
    if (!open || !payslipId) return

    let url = null
    setLoading(true)
    setError(null)

    const token = localStorage.getItem('token')
    const selectedCompanyId = localStorage.getItem('selectedCompanyId')
    const storedRoles = localStorage.getItem('roles')
    const isPlatformAdmin = storedRoles
      ? (() => { try { return JSON.parse(storedRoles).includes('PLATFORM_SUPER_ADMIN') } catch { return false } })()
      : false
    const fallbackCompanyId = (() => { try { return JSON.parse(localStorage.getItem('user') || '{}')?.companyId } catch { return null } })()
    const resolvedCompanyId = companyId || selectedCompanyId || (isPlatformAdmin ? null : fallbackCompanyId)
    const headers = { Authorization: `Bearer ${token}` }
    if (resolvedCompanyId) headers['X-Company-Id'] = resolvedCompanyId

    fetch(`${API_BASE_URL}/payroll/payslips/${payslipId}/pdf`, { headers })
      .then(res => {
        if (!res.ok) throw new Error(`Server returned ${res.status}`)
        return res.blob()
      })
      .then(blob => {
        url = URL.createObjectURL(new Blob([blob], { type: 'application/pdf' }))
        setBlobUrl(url)
      })
      .catch(err => setError(err.message || 'Failed to load PDF'))
      .finally(() => setLoading(false))

    return () => {
      // cleanup on unmount or payslipId change
    }
  }, [open, payslipId, companyId])

  const handleClose = useCallback(() => {
    if (blobUrl) {
      URL.revokeObjectURL(blobUrl)
      setBlobUrl(null)
    }
    setError(null)
    onClose()
  }, [blobUrl, onClose])

  const handleDownload = useCallback(() => {
    if (!blobUrl) return
    const a = document.createElement('a')
    a.href = blobUrl
    a.download = fileName || `payslip-${payslipId}.pdf`
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
  }, [blobUrl, fileName, payslipId])

  const handlePrint = useCallback(() => {
    if (iframeRef.current?.contentWindow) {
      iframeRef.current.contentWindow.focus()
      iframeRef.current.contentWindow.print()
    }
  }, [])

  return (
    <Transition appear show={open} as={Fragment}>
      <Dialog as="div" className="relative z-50" onClose={handleClose}>
        <TransitionChild
          as={Fragment}
          enter="ease-out duration-200" enterFrom="opacity-0" enterTo="opacity-100"
          leave="ease-in duration-150" leaveFrom="opacity-100" leaveTo="opacity-0"
        >
          <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-[2px]" />
        </TransitionChild>

        <div className="fixed inset-0 overflow-y-auto">
          <div className="flex min-h-full items-center justify-center p-4">
            <TransitionChild
              as={Fragment}
              enter="ease-[cubic-bezier(0.22,1,0.36,1)] duration-220" enterFrom="opacity-0 scale-[0.97]" enterTo="opacity-100 scale-100"
              leave="ease-in duration-150" leaveFrom="opacity-100 scale-100" leaveTo="opacity-0 scale-[0.97]"
            >
              <DialogPanel
                className="flex w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-2xl"
                style={{ height: '90vh' }}
              >
                <div className="flex flex-shrink-0 items-center justify-between border-b border-[#E2E8F0] px-6 py-4">
                  <DialogTitle className="text-[16px] font-semibold text-[#0F172A]">
                    Payslip Preview
                  </DialogTitle>
                  <div className="flex items-center gap-2">
                    <Button type="button" size="sm" variant="secondary" onClick={handlePrint} disabled={!blobUrl}>
                      <Printer className="h-4 w-4" strokeWidth={1.75} />
                      <span>Print</span>
                    </Button>
                    <Button type="button" size="sm" onClick={handleDownload} disabled={!blobUrl}>
                      <Download className="h-4 w-4" strokeWidth={1.75} />
                      <span>Download</span>
                    </Button>
                    <button
                      type="button"
                      onClick={handleClose}
                      aria-label="Close preview"
                      className="ml-1 grid size-8 place-items-center rounded-lg text-[#64748B] transition-colors hover:bg-[#F1F5F9] hover:text-[#0F172A]"
                    >
                      <X className="h-4 w-4" strokeWidth={2} />
                    </button>
                  </div>
                </div>

                <div className="relative flex-1 overflow-hidden bg-[#F1F5F9]">
                  {loading && (
                    <div className="absolute inset-0 flex items-center justify-center">
                      <div className="flex flex-col items-center gap-3 text-[#64748B]">
                        <Loader2 className="h-7 w-7 animate-spin text-[#2563EB]" strokeWidth={2} />
                        <span className="text-sm">Loading PDF...</span>
                      </div>
                    </div>
                  )}

                  {error && !loading && (
                    <div className="absolute inset-0 flex items-center justify-center">
                      <div className="text-center text-[#DC2626]">
                        <p className="text-sm font-medium">{error}</p>
                        <p className="mt-1 text-xs text-[#64748B]">Please try again.</p>
                      </div>
                    </div>
                  )}

                  {blobUrl && !loading && (
                    <iframe
                      ref={iframeRef}
                      src={blobUrl}
                      title="Payslip PDF"
                      className="h-full w-full border-0"
                    />
                  )}
                </div>
              </DialogPanel>
            </TransitionChild>
          </div>
        </div>
      </Dialog>
    </Transition>
  )
}
