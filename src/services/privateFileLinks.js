// Compatibility for existing document links: never navigate directly to a
// private file URL. Use the same authenticated client as the rest of HRMS.
export function installPrivateFileLinks(api) {
  if (window.__grechaPrivateFileLinks) return
  window.__grechaPrivateFileLinks = true
  document.addEventListener('click', async event => {
    const link = event.target.closest?.('a[href]')
    if (!link || event.button !== 0 || event.defaultPrevented) return
    const url = new URL(link.href, location.origin)
    if (url.origin !== location.origin || !url.pathname.startsWith('/api/files/')) return
    const path = decodeURIComponent(url.pathname.slice('/api/files/'.length))
    const parts = path.split('/')
    const folder = parts.length === 2 ? parts[0] : parts.length === 3 ? parts[1] : ''
    if (['logos', 'profile-photos', 'employees'].includes(folder) && /\.(png|jpe?g|webp|gif)$/i.test(path)) return
    event.preventDefault()
    event.stopImmediatePropagation()
    const company = localStorage.getItem('selectedCompanyId')
    const dialog = document.createElement('dialog')
    dialog.setAttribute('aria-label', 'Private document')
    dialog.style.cssText = 'width:min(960px,94vw);max-height:90vh;border:1px solid #e2e8f0;border-radius:16px;padding:24px;color:#0f172a;background:white;'
    const title = document.createElement('h2'); title.textContent = 'Document'; title.style.cssText = 'font-size:18px;font-weight:600;margin:0 0 16px;'
    const close = document.createElement('button'); close.type = 'button'; close.textContent = 'Close'; close.style.cssText = 'float:right;border:1px solid #cbd5e1;border-radius:8px;padding:6px 12px;'
    const status = document.createElement('p'); status.textContent = 'Loading document…'; status.setAttribute('role', 'status')
    dialog.append(close, title, status); document.body.appendChild(dialog); dialog.showModal()
    let blobUrl
    const request = new AbortController()
    const cleanup = () => { request.abort(); if (blobUrl) URL.revokeObjectURL(blobUrl); dialog.remove() }
    close.addEventListener('click', () => dialog.close()); dialog.addEventListener('close', cleanup, { once: true })
    try {
      const headers = company ? { 'X-Company-Id': company, 'X-Filter-Company-Id': company } : {}
      const result = await api.get(url.pathname.slice('/api'.length), { headers, responseType: 'blob', signal: request.signal })
      if (request.signal.aborted || company !== localStorage.getItem('selectedCompanyId')) { dialog.close(); return }
      const type = (result.headers['content-type'] || 'application/octet-stream').split(';')[0]
      blobUrl = URL.createObjectURL(new Blob([result.data], { type }))
      const download = document.createElement('a'); download.href = blobUrl; download.download = parts.at(-1) || 'document'; download.textContent = 'Download'; download.style.cssText = 'display:inline-block;padding:10px 0;color:#4f35ff;font-weight:600;'
      status.replaceWith(download)
      if (['application/pdf', 'image/png', 'image/jpeg', 'image/webp'].includes(type)) {
        const preview = document.createElement(type === 'application/pdf' ? 'iframe' : 'img')
        preview.src = blobUrl; preview.setAttribute('title', 'Private document preview'); preview.style.cssText = 'display:block;width:100%;height:65vh;border:0;object-fit:contain;'
        if (type === 'application/pdf') preview.setAttribute('sandbox', '')
        dialog.append(preview)
      }
      if (link.hasAttribute('download')) download.click()
    } catch {
      if (!request.signal.aborted) status.textContent = 'Unable to open this document. Check your access and selected company.'
    }
  }, true)
}
