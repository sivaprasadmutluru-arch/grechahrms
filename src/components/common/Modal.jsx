import { Dialog, DialogPanel, DialogTitle, Transition, TransitionChild } from '@headlessui/react'
import { Fragment, useCallback } from 'react'
import { X } from 'lucide-react'
import Spinner from './Spinner'

const MODAL_SIZES = {
  sm: 'max-w-md',
  md: 'max-w-lg',
  lg: 'max-w-2xl',
  xl: 'max-w-4xl',
}

const DRAWER_SIZES = {
  sm: 'max-w-md',
  md: 'max-w-xl',
  lg: 'max-w-2xl',
  xl: 'max-w-4xl',
}

export default function Modal({
  open,
  onClose,
  title,
  subtitle,
  children,
  footer,
  size = 'md',
  variant = 'modal',
  loading = false,
  pendingMessage,
  panelClassName = '',
}) {
  const locked = Boolean(pendingMessage || loading)

  const handleClose = useCallback(() => {
    if (!locked) onClose?.()
  }, [locked, onClose])

  const isDrawer = variant === 'drawer'

  return (
    <Transition appear show={open} as={Fragment}>
      <Dialog as="div" className="relative z-50" onClose={handleClose}>
        <TransitionChild
          as={Fragment}
          enter="ease-out duration-200"
          enterFrom="opacity-0"
          enterTo="opacity-100"
          leave="ease-in duration-150"
          leaveFrom="opacity-100"
          leaveTo="opacity-0"
        >
          <div className="fixed inset-0 bg-slate-900/45 backdrop-blur-[2px]" />
        </TransitionChild>

        {isDrawer ? (
          <div className="fixed inset-0 overflow-hidden">
            <div className="fixed inset-y-0 right-0 flex max-w-full pl-6 sm:pl-12">
              <TransitionChild
                as={Fragment}
                enter="transform transition ease-[cubic-bezier(0.22,1,0.36,1)] duration-250"
                enterFrom="translate-x-full"
                enterTo="translate-x-0"
                leave="transform transition ease-in duration-180"
                leaveFrom="translate-x-0"
                leaveTo="translate-x-full"
              >
                <DialogPanel
                  className={`flex h-full w-screen ${DRAWER_SIZES[size] || DRAWER_SIZES.md} flex-col border-l border-[#E2E8F0] bg-white shadow-2xl shadow-slate-900/15 ${panelClassName}`}
                >
                  {pendingMessage ? (
                    <div className="flex flex-1 flex-col items-center justify-center px-6 py-10 text-center" role="status">
                      <div aria-hidden="true"><Spinner /></div>
                      <DialogTitle className="mt-4 text-base font-semibold text-[#0F172A]">{pendingMessage}</DialogTitle>
                      <p className="mt-1 text-sm text-[#64748B]">Please wait while this request completes.</p>
                    </div>
                  ) : (
                    <>
                      <div className="flex shrink-0 items-start justify-between gap-3 border-b border-[#E2E8F0] bg-white px-5 py-4 sm:px-6">
                        <div className="min-w-0">
                          <DialogTitle className="wrap-anywhere text-[16px] font-semibold tracking-tight text-[#0F172A]">
                            {title}
                          </DialogTitle>
                          {subtitle && (
                            <p className="mt-0.5 text-[12.5px] text-[#64748B]">{subtitle}</p>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={handleClose}
                          disabled={locked}
                          aria-label="Close dialog"
                          className="grid size-8 shrink-0 place-items-center rounded-lg text-[#64748B] transition-colors duration-150 hover:bg-[#F1F5F9] hover:text-[#0F172A] disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          <X className="h-4 w-4" strokeWidth={2} />
                        </button>
                      </div>
                      <div className="flex-1 overflow-y-auto px-5 py-5 sm:px-6">{children}</div>
                      {footer && (
                        <div className="shrink-0 border-t border-[#E2E8F0] bg-[#F8FAFC] px-5 py-3.5 sm:px-6">
                          {footer}
                        </div>
                      )}
                    </>
                  )}
                </DialogPanel>
              </TransitionChild>
            </div>
          </div>
        ) : (
          <div className="fixed inset-0 overflow-y-auto">
            <div className="flex min-h-full items-center justify-center p-3 sm:p-5">
              <TransitionChild
                as={Fragment}
                enter="ease-[cubic-bezier(0.22,1,0.36,1)] duration-220"
                enterFrom="opacity-0 scale-[0.97] translate-y-2"
                enterTo="opacity-100 scale-100 translate-y-0"
                leave="ease-in duration-150"
                leaveFrom="opacity-100 scale-100 translate-y-0"
                leaveTo="opacity-0 scale-[0.97] translate-y-1"
              >
                <DialogPanel
                  className={`flex max-h-[90dvh] w-full min-w-0 flex-col ${
                    pendingMessage ? 'max-w-sm' : (MODAL_SIZES[size] || MODAL_SIZES.md)
                  } overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-2xl shadow-slate-900/15 ${panelClassName}`}
                >
                  {pendingMessage && (
                    <div className="px-6 py-9 text-center" role="status">
                      <div aria-hidden="true"><Spinner /></div>
                      <DialogTitle className="mt-4 text-base font-semibold text-[#0F172A]">{pendingMessage}</DialogTitle>
                      <p className="mt-1 text-sm text-[#64748B]">Please wait while this request completes.</p>
                    </div>
                  )}
                  <div hidden={!!pendingMessage} className="flex min-h-0 flex-1 flex-col">
                    {!pendingMessage && (
                      <div className="flex shrink-0 items-start justify-between gap-3 border-b border-[#E2E8F0] bg-white px-5 py-4 sm:px-6">
                        <div className="min-w-0">
                          <DialogTitle className="wrap-anywhere text-[16px] font-semibold tracking-tight text-[#0F172A]">
                            {title}
                          </DialogTitle>
                          {subtitle && (
                            <p className="mt-0.5 text-[12.5px] text-[#64748B]">{subtitle}</p>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={handleClose}
                          disabled={locked}
                          aria-label="Close dialog"
                          className="grid size-8 shrink-0 place-items-center rounded-lg text-[#64748B] transition-colors duration-150 hover:bg-[#F1F5F9] hover:text-[#0F172A] disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          <X className="h-4 w-4" strokeWidth={2} />
                        </button>
                      </div>
                    )}
                    <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4 sm:px-6">{children}</div>
                    {footer && (
                      <div className="shrink-0 border-t border-[#E2E8F0] bg-[#F8FAFC] px-5 py-3.5 sm:px-6">
                        {footer}
                      </div>
                    )}
                  </div>
                </DialogPanel>
              </TransitionChild>
            </div>
          </div>
        )}
      </Dialog>
    </Transition>
  )
}
