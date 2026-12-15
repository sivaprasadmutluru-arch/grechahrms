import { useEffect, useState } from 'react'
import { Sparkles, Building2, Briefcase, CheckCircle2 } from 'lucide-react'
import toast from 'react-hot-toast'
import Modal from './Modal'
import Button from './Button'
import api from '../../services/api'

/**
 * Reusable Industry Starter Pack modal used on Organizations, Departments, and Job Positions pages.
 * Safely seeds missing starter Departments & Job Positions without overwriting existing ones.
 */
export default function IndustryStarterModal({
  open,
  onClose,
  onSeeded,
  initialIndustry = 'GENERAL',
  organizationId = null,
  companyId = null,
  targetLabel = 'this company',
}) {
  const [industries, setIndustries] = useState([])
  const [loadingList, setLoadingList] = useState(false)
  const [selected, setSelected] = useState(initialIndustry || 'GENERAL')
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    if (!open) return
    setSelected(initialIndustry && initialIndustry !== 'CUSTOM' ? initialIndustry : 'GENERAL')
    if (industries.length > 0) return
    setLoadingList(true)
    api.get('/organizations/industries')
      .then(res => setIndustries((res.data || []).filter(i => i.code !== 'CUSTOM')))
      .catch(() => toast.error('Could not load industry templates'))
      .finally(() => setLoadingList(false))
  }, [open, initialIndustry, industries.length])

  const activeTemplate = industries.find(i => i.code === selected) || industries[0]

  async function applyStarterPack() {
    if (!selected || submitting) return
    setSubmitting(true)
    try {
      const endpoint = organizationId
        ? `/organizations/${organizationId}/seed-industry`
        : '/departments/seed-industry'
      const params = organizationId
        ? { industry: selected }
        : { industry: selected, ...(companyId ? { companyId } : {}) }
      const { data } = await api.post(endpoint, null, { params })
      const createdDepts = data?.departmentsCreated ?? 0
      const createdPos = data?.positionsCreated ?? 0
      if (createdDepts === 0 && createdPos === 0) {
        toast.success(`All ${data?.industryLabel || 'starter'} departments & positions already exist.`)
      } else {
        toast.success(`Added ${createdDepts} department(s) and ${createdPos} job position(s) for ${data?.industryLabel || selected}.`)
      }
      onSeeded?.(data)
      onClose?.()
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Could not apply industry starter pack')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={() => { if (!submitting) onClose?.() }}
      size="lg"
      title="Load Industry Starter Pack"
      subtitle={`Pre-fill standard Departments & Job Positions for ${targetLabel}. Existing records are never overwritten.`}
      footer={
        <div className="flex items-center justify-end gap-2">
          <Button variant="secondary" disabled={submitting} onClick={onClose}>Cancel</Button>
          <Button
            loading={submitting}
            disabled={submitting || loadingList || !activeTemplate}
            onClick={applyStarterPack}
          >
            <Sparkles className="mr-1.5 h-4 w-4" />
            Apply Starter Pack
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        <div>
          <label className="mb-1.5 block text-xs font-semibold text-[#334155]">Select Industry Type</label>
          <select
            className="w-full rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-sm font-medium text-[#0F172A] focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/15"
            value={selected}
            disabled={loadingList || submitting}
            onChange={e => setSelected(e.target.value)}
          >
            {industries.map(ind => (
              <option key={ind.code} value={ind.code}>
                {ind.label} ({ind.departments?.length || 0} depts)
              </option>
            ))}
          </select>
          {activeTemplate?.description && (
            <p className="mt-1.5 text-xs text-[#64748B]">{activeTemplate.description}</p>
          )}
        </div>

        {activeTemplate && (
          <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5">
            <div className="mb-2.5 flex items-center justify-between text-xs font-semibold text-[#334155]">
              <span className="inline-flex items-center gap-1.5">
                <Building2 className="h-3.5 w-3.5 text-[#2563EB]" />
                {activeTemplate.departments.length} Departments
              </span>
              <span className="inline-flex items-center gap-1.5 text-[#64748B]">
                <Briefcase className="h-3.5 w-3.5 text-[#2563EB]" />
                {activeTemplate.departments.reduce((sum, d) => sum + (d.positions?.length || 0), 0)} Job Positions
              </span>
            </div>
            <div className="grid max-h-72 gap-2.5 overflow-y-auto pr-1 sm:grid-cols-2">
              {activeTemplate.departments.map(dept => (
                <div key={dept.name} className="rounded-lg border border-[#E2E8F0] bg-white p-3">
                  <p className="text-xs font-bold text-[#0F172A]">{dept.name}</p>
                  <ul className="mt-1.5 space-y-1">
                    {(dept.positions || []).map(pos => (
                      <li key={pos} className="flex items-center gap-1.5 text-[11.5px] text-[#475569]">
                        <CheckCircle2 className="h-3 w-3 shrink-0 text-emerald-500" />
                        <span>{pos}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </Modal>
  )
}
