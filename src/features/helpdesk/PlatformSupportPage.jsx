import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, Headphones, Plus } from 'lucide-react'
import api from '../../services/api'
import useAuth from '../../hooks/useAuth'
import Badge from '../../components/common/Badge'
import Button from '../../components/common/Button'
import Input from '../../components/common/Input'
import Modal from '../../components/common/Modal'
import PageHeader from '../../components/common/PageHeader'
import { canContactPlatform } from './HelpCenterPage'
import { formatDate } from '../../utils/formatters'

const endpoint = '/helpdesk/platform-support'
const statuses = { OPEN: ['Open', 'warning'], IN_PROGRESS: ['In progress', 'info'], RESOLVED: ['Resolved', 'success'] }
const fieldClass = 'block w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-[13.5px] text-[#0F172A] transition-all duration-150 hover:border-[#94A3B8] focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/15'
const errorText = (error) => error.response?.data?.message || 'Could not complete this request. Please try again.'

function SupportWorkspace() {
  const [page, setPage] = useState(0)
  const [revision, setRevision] = useState(0)
  const [inbox, setInbox] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [form, setForm] = useState(null)
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    const controller = new AbortController()
    api.get(endpoint, { params: { page }, signal: controller.signal })
      .then(({ data }) => { if (!controller.signal.aborted) setInbox(data) })
      .catch(error => { if (!controller.signal.aborted) setError(errorText(error)) })
      .finally(() => { if (!controller.signal.aborted) setLoading(false) })
    return () => controller.abort()
  }, [page, revision])

  const loadPage = useCallback((next) => {
    setLoading(true)
    setError('')
    setPage(next)
    setRevision(value => value + 1)
  }, [])

  const openForm = useCallback((ticket) => {
    setFormError('')
    setForm(ticket ? { id: ticket.id, status: ticket.status, response: ticket.response || '' } : { subject: '', description: '' })
  }, [])

  const closeForm = useCallback(() => {
    if (!saving) setForm(null)
  }, [saving])

  const save = useCallback(async (event) => {
    event.preventDefault()
    if (saving || !form) return
    setSaving(true)
    setFormError('')
    try {
      if (form.id) {
        await api.put(`${endpoint}/${form.id}/response`, { status: form.status, response: form.response.trim() })
      } else {
        await api.post(endpoint, { subject: form.subject.trim(), description: form.description.trim() })
      }
      setForm(null)
      loadPage(form.id ? page : 0)
    } catch (error) {
      setFormError(errorText(error))
    } finally {
      setSaving(false)
    }
  }, [form, loadPage, page, saving])

  return (
    <div className="mx-auto max-w-4xl">
      <Link
        className="mb-4 inline-flex items-center gap-1.5 text-[13px] font-medium text-[#2563EB] transition-colors hover:text-[#1D4ED8]"
        to="/help"
      >
        <ArrowLeft className="h-3.5 w-3.5" strokeWidth={2} />
        <span>Back to Help Center</span>
      </Link>
      <PageHeader
        icon={Headphones}
        title={inbox?.management ? 'Support Inbox' : 'Contact Grecha Support'}
        subtitle={inbox?.companyName ? `Requests for ${inbox.companyName}` : 'Support for organisation-level Grecha issues'}
        actions={inbox && !inbox.management && (
          <Button onClick={() => openForm()}>
            <Plus className="h-4 w-4" strokeWidth={2} />
            <span>New Request</span>
          </Button>
        )}
      />

      {error ? (
        <div role="alert" className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-4 text-[13.5px] text-[#B91C1C]">
          {error}{' '}
          <button type="button" className="ml-2 font-semibold underline" onClick={() => loadPage(page)}>
            Retry
          </button>
        </div>
      ) : loading ? (
        <p role="status" className="text-[13.5px] text-[#64748B]">Loading support requests...</p>
      ) : inbox?.requests.length === 0 ? (
        <p className="rounded-xl border border-[#E2E8F0] bg-white p-6 text-[13.5px] text-[#64748B]">
          No support requests yet.
        </p>
      ) : (
        <div className="space-y-3">
          {inbox?.requests.map(ticket => (
            <article key={ticket.id} className="rounded-xl border border-[#E2E8F0] bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)] transition-colors hover:border-[#CBD5E1]">
              <details>
                <summary className="flex cursor-pointer items-center justify-between gap-2 font-medium text-[#0F172A]">
                  <span>
                    <span className="mr-2 font-mono text-xs text-[#2563EB]">#{ticket.id}</span>
                    {ticket.subject}
                  </span>
                  <Badge label={statuses[ticket.status]?.[0]} variant={statuses[ticket.status]?.[1]} />
                </summary>
                <p className="mt-2 text-xs text-[#64748B]">{ticket.companyName} · {formatDate(ticket.createdAt)}</p>
                <p className="mt-3 whitespace-pre-wrap break-words text-[13.5px] text-[#334155]">{ticket.description}</p>
                {ticket.response && (
                  <div className="mt-4 rounded-lg border border-[#DBEAFE] bg-[#EFF6FF]/60 p-3.5 text-[13.5px]">
                    <p className="font-semibold text-[#1E3A8A]">Response from Support</p>
                    <p className="mt-1 whitespace-pre-wrap break-words text-[#334155]">{ticket.response}</p>
                  </div>
                )}
                {inbox.management && (
                  <Button className="mt-3" size="sm" onClick={() => openForm(ticket)}>Respond</Button>
                )}
              </details>
            </article>
          ))}
        </div>
      )}

      {!loading && !error && (page > 0 || inbox?.hasMore) && (
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="secondary" disabled={page === 0} onClick={() => loadPage(page - 1)}>Previous</Button>
          <Button variant="secondary" disabled={!inbox?.hasMore} onClick={() => loadPage(page + 1)}>Next</Button>
        </div>
      )}

      {form && (
        <Modal
          open
          title={form.id ? `Respond to request #${form.id}` : 'New platform support request'}
          onClose={closeForm}
          loading={saving}
          footer={
            <div className="flex justify-end gap-2.5">
              <Button type="button" variant="secondary" onClick={closeForm} disabled={saving}>Cancel</Button>
              <Button type="submit" form="platform-support-form" loading={saving}>Submit</Button>
            </div>
          }
        >
          <form id="platform-support-form" onSubmit={save} className="space-y-4">
            {form.id ? (
              <>
                <div>
                  <label className="mb-1.5 block text-[12.5px] font-medium text-[#334155]">Status</label>
                  <select className={fieldClass} value={form.status} onChange={e => setForm({ ...form, status: e.target.value })}>
                    {Object.entries(statuses).map(([value, [label]]) => <option key={value} value={value}>{label}</option>)}
                  </select>
                </div>
                <div>
                  <label className="mb-1.5 block text-[12.5px] font-medium text-[#334155]">Response</label>
                  <textarea
                    className={fieldClass}
                    required
                    maxLength={4000}
                    rows={4}
                    value={form.response}
                    onChange={e => setForm({ ...form, response: e.target.value })}
                  />
                </div>
              </>
            ) : (
              <>
                <p className="text-[13px] text-[#64748B]">
                  Sending for {inbox.companyName}. Don&apos;t include passwords or sensitive employee records.
                </p>
                <Input
                  id="platform-support-subject"
                  label="Subject"
                  required
                  maxLength={160}
                  value={form.subject}
                  onChange={e => setForm({ ...form, subject: e.target.value })}
                />
                <div>
                  <label className="mb-1.5 block text-[12.5px] font-medium text-[#334155]">
                    Describe the issue<span className="ml-0.5 text-[#DC2626]">*</span>
                  </label>
                  <textarea
                    className={fieldClass}
                    required
                    maxLength={4000}
                    rows={4}
                    value={form.description}
                    onChange={e => setForm({ ...form, description: e.target.value })}
                  />
                </div>
              </>
            )}
            {formError && <p role="alert" className="text-[13px] text-[#DC2626]">{formError}</p>}
          </form>
        </Modal>
      )}
    </div>
  )
}

export default function PlatformSupportPage() {
  const auth = useAuth()
  if (!auth.isPlatformAdmin() && !canContactPlatform(auth)) {
    return (
      <p className="text-[13.5px] text-[#475569]">
        For help, please contact your{' '}
        <Link className="font-medium text-[#2563EB] underline" to="/helpdesk">
          organisation&apos;s Helpdesk
        </Link>.
      </p>
    )
  }
  return <SupportWorkspace key={`${auth.user?.id ?? auth.user?.userId}:${auth.effectiveCompanyId}:${auth.isPlatformAdmin()}`} />
}
