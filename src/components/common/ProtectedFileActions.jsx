import { useEffect, useRef, useState } from 'react'
import { useSelector } from 'react-redux'
import { toast } from 'react-hot-toast'
import api from '../../services/api'
import Modal from './Modal'

export default function ProtectedFileActions({ filePath, companyId }) {
  const [busy, setBusy] = useState(false)
  const [preview, setPreview] = useState(null)
  const selectedCompanyId = useSelector(state => state.auth?.selectedCompanyId)
  const effectiveCompanyId = companyId || selectedCompanyId
  const context = `${filePath}|${effectiveCompanyId}`
  const currentContext = useRef(context)
  const request = useRef(null)
  currentContext.current = context
  useEffect(() => {
    currentContext.current = context
    setPreview(null)
    setBusy(false)
    return () => { request.current?.abort(); currentContext.current = null }
  }, [context])
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview.url) }, [preview])
  if (!filePath) return null
  const open = async (download) => {
    if (busy) return
    setBusy(true)
    const startedContext = currentContext.current
    const controller = new AbortController()
    request.current = controller
    try {
      // Private content always goes through the authenticated API; never put a
      // token in a link/query string or send it to an external URL.
      const relative = String(filePath).replace(/^\/?(?:api\/)?files\//, '')
      const parts = relative.split('/')
      if (relative.includes(':') || relative.includes('\\') || parts.some(p => !p || p === '.' || p === '..')) throw new Error('Invalid document path')
      const { data, headers } = await api.get(`/files/${parts.map(encodeURIComponent).join('/')}`, {
        responseType: 'blob', signal: controller.signal, headers: effectiveCompanyId ? { 'X-Company-Id': effectiveCompanyId, 'X-Filter-Company-Id': effectiveCompanyId } : {},
      })
      if (controller.signal.aborted || currentContext.current !== startedContext) return
      const type = (headers['content-type'] || 'application/octet-stream').split(';')[0]
      const url = URL.createObjectURL(new Blob([data], { type }))
      if (!download && ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'].includes(type)) {
        setPreview({ url, type })
      } else {
        const a = document.createElement('a')
        a.href = url
        a.download = parts.at(-1)
        document.body.appendChild(a)
        a.click()
        a.remove()
        setTimeout(() => URL.revokeObjectURL(url), 1000)
      }
    } catch {
      if (controller.signal.aborted || currentContext.current !== startedContext) return
      toast.error('Unable to open this document. Check your access and selected company.')
    } finally { if (currentContext.current === startedContext) setBusy(false) }
  }
  return <>
    <div className="flex gap-3">
      <button type="button" disabled={busy} onClick={() => open(false)} className="text-xs text-indigo-700 hover:underline disabled:opacity-50">{busy ? 'Loading…' : 'View'}</button>
      <button type="button" disabled={busy} onClick={() => open(true)} className="text-xs text-indigo-700 hover:underline disabled:opacity-50">Download</button>
    </div>
    <Modal
      open={!!preview}
      onClose={() => setPreview(null)}
      title="Document"
      size="xl"
      footer={preview && (
        <div className="flex justify-end gap-2">
          <a
            href={preview.url}
            target="_blank"
            rel="noopener noreferrer"
            className="px-3 py-1.5 text-xs font-medium rounded-lg border border-gray-300 text-gray-700 hover:bg-gray-50"
          >
            Open in new tab
          </a>
          <button
            type="button"
            onClick={() => open(true)}
            className="px-3 py-1.5 text-xs font-medium rounded-lg bg-indigo-600 text-white hover:bg-indigo-700"
          >
            Download
          </button>
        </div>
      )}
    >
      {preview?.type === 'application/pdf'
        ? <iframe title="Document preview" src={preview.url} className="w-full h-[65vh] rounded border border-gray-200" />
        : preview && <img src={preview.url} alt="Document" className="max-h-[65vh] max-w-full mx-auto" />}
    </Modal>
  </>
}
