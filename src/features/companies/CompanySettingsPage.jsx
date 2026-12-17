import { useEffect, useState } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { useForm } from 'react-hook-form'
import toast from 'react-hot-toast'
import {
  fetchEmailConfig, saveEmailConfig,
  fetchTags, createTag, updateTag, deleteTag,
  fetchPenaltyAccounts, createPenaltyAccount, updatePenaltyAccount, deletePenaltyAccount,
  selectEmailConfig, selectTags, selectPenaltyAccounts, selectBaseExtrasLoading,
} from '../base/baseExtrasSlice'
import { fetchById, updateCurrency } from './companiesSlice'
import PageHeader from '../../components/common/PageHeader'
import Button from '../../components/common/Button'
import DataTable from '../../components/common/DataTable'
import Modal from '../../components/common/Modal'
import Input from '../../components/common/Input'
import ConfirmModal from '../../components/common/ConfirmModal'
import useAuth from '../../hooks/useAuth'
import useCurrency from '../../hooks/useCurrency'
import api from '../../services/api'

const TABS = ['Email Config', 'Tags', 'Penalty Accounts', 'Currency', 'Module Visibility', 'Team Mood', 'Performance']
const MOOD_FREQ_OPTIONS = [
  { value: 'DAILY', label: 'Daily' },
  { value: 'WEEKLY', label: 'Weekly' },
  { value: 'MONTHLY', label: 'Monthly' },
  { value: 'QUARTERLY', label: 'Quarterly' },
  { value: 'BIANNUALLY', label: 'Bi-annually' },
  { value: 'ANNUALLY', label: 'Annually' },
]
const ENPS_FREQ_OPTIONS = [
  { value: 'MONTHLY', label: 'Monthly' },
  { value: 'QUARTERLY', label: 'Quarterly' },
  { value: 'BIANNUALLY', label: 'Bi-annually' },
  { value: 'ANNUALLY', label: 'Annually' },
]
const DEDUCT_FROM = ['SALARY', 'LEAVE', 'BONUS']
const OPTIONAL_MODULES = [
  { key: 'payslips', label: 'Payslips', description: 'Employee payslips and salary documents' },
  { key: 'loans', label: 'Loans', description: 'Employee loan requests and repayments' },
  { key: 'reimbursements', label: 'Reimbursements', description: 'Employee reimbursement claims' },
  { key: 'projects', label: 'Projects', description: 'Project tracking, tasks, and timesheets' },
]

const COMMON_CURRENCIES = [
  { code: 'USD', name: 'US Dollar' },
  { code: 'EUR', name: 'Euro' },
  { code: 'GBP', name: 'British Pound' },
  { code: 'INR', name: 'Indian Rupee' },
  { code: 'AED', name: 'UAE Dirham' },
  { code: 'SAR', name: 'Saudi Riyal' },
  { code: 'QAR', name: 'Qatari Riyal' },
  { code: 'KWD', name: 'Kuwaiti Dinar' },
  { code: 'BHD', name: 'Bahraini Dinar' },
  { code: 'OMR', name: 'Omani Rial' },
  { code: 'SGD', name: 'Singapore Dollar' },
  { code: 'MYR', name: 'Malaysian Ringgit' },
  { code: 'JPY', name: 'Japanese Yen' },
  { code: 'CAD', name: 'Canadian Dollar' },
  { code: 'AUD', name: 'Australian Dollar' },
  { code: 'CHF', name: 'Swiss Franc' },
  { code: 'CNY', name: 'Chinese Yuan' },
  { code: 'PKR', name: 'Pakistani Rupee' },
  { code: 'BDT', name: 'Bangladeshi Taka' },
  { code: 'LKR', name: 'Sri Lankan Rupee' },
  { code: 'NGN', name: 'Nigerian Naira' },
  { code: 'KES', name: 'Kenyan Shilling' },
  { code: 'ZAR', name: 'South African Rand' },
  { code: 'BRL', name: 'Brazilian Real' },
  { code: 'MXN', name: 'Mexican Peso' },
  { code: 'IDR', name: 'Indonesian Rupiah' },
  { code: 'PHP', name: 'Philippine Peso' },
  { code: 'THB', name: 'Thai Baht' },
  { code: 'VND', name: 'Vietnamese Dong' },
  { code: 'EGP', name: 'Egyptian Pound' },
]

function currencyPreview(code) {
  try {
    return new Intl.NumberFormat('en-US', { style: 'currency', currency: code }).format(1234.56)
  } catch {
    return `${code} 1,234.56`
  }
}

export default function CompanySettingsPage() {
  const dispatch = useDispatch()
  const { user } = useAuth()
  const { currency: activeCurrency } = useCurrency()
  const selectedCompanyId = useSelector(s => s.auth.selectedCompanyId)
  const companyId = selectedCompanyId ?? user?.companyId
  const loading = useSelector(selectBaseExtrasLoading)
  const emailConfig = useSelector(selectEmailConfig)
  const tags = useSelector(selectTags)
  const penaltyAccounts = useSelector(selectPenaltyAccounts)

  const [tab, setTab] = useState('Email Config')
  const [tagModal, setTagModal] = useState(false)
  const [editingTag, setEditingTag] = useState(null)
  const [penaltyModal, setPenaltyModal] = useState(false)
  const [editingPenalty, setEditingPenalty] = useState(null)
  const [confirmModal, setConfirmModal] = useState({ open: false, id: null, action: null })

  // Currency tab state
  const [currencyInput, setCurrencyInput] = useState(activeCurrency)
  const [currencySaving, setCurrencySaving] = useState(false)
  const [moduleVisibility, setModuleVisibility] = useState(null)
  const [modulesLoading, setModulesLoading] = useState(false)
  const [modulesSaving, setModulesSaving] = useState(false)
  const [moodSettings, setMoodSettings] = useState({
    moodMeterEnabled: true,
    moodFrequency: 'DAILY',
    enpsEnabled: false,
    enpsFrequency: 'QUARTERLY',
  })
  const [moodLoading, setMoodLoading] = useState(false)
  const [moodSaving, setMoodSaving] = useState(false)
  const [perfSettings, setPerfSettings] = useState({
    enabled: true,
    allowHigherRoles: true,
    positionIds: [],
    availablePositions: [],
  })
  const [perfLoading, setPerfLoading] = useState(false)
  const [perfSaving, setPerfSaving] = useState(false)

  const emailForm = useForm()
  const { register: regTag, handleSubmit: handleTagSubmit, reset: resetTag, formState: { errors: errTag } } = useForm()
  const { register: regPenalty, handleSubmit: handlePenaltySubmit, reset: resetPenalty, formState: { errors: errPenalty } } = useForm()

  useEffect(() => {
    if (!companyId) return
    dispatch(fetchEmailConfig(companyId))
    dispatch(fetchTags())
    dispatch(fetchPenaltyAccounts())
  }, [dispatch, companyId])

  useEffect(() => {
    if (emailConfig) {
      emailForm.reset({
        host: emailConfig.host || '',
        port: emailConfig.port || '',
        username: emailConfig.username || '',
        fromEmail: emailConfig.fromEmail || '',
        fromName: emailConfig.fromName || '',
        useTls: emailConfig.useTls ? 'true' : 'false',
        useSsl: emailConfig.useSsl ? 'true' : 'false',
        isActive: emailConfig.isActive ? 'true' : 'false',
      })
    }
  }, [emailConfig])

  // Sync currency input when active company changes
  useEffect(() => {
    setCurrencyInput(activeCurrency)
  }, [activeCurrency])

  useEffect(() => {
    if (tab !== 'Module Visibility' || !companyId) return
    let active = true
    setModulesLoading(true)
    api.get('/settings/module-visibility', { params: { companyId } })
      .then(({ data }) => { if (active) setModuleVisibility(data) })
      .catch(err => { if (active) toast.error(err.response?.data?.message || 'Failed to load module visibility') })
      .finally(() => { if (active) setModulesLoading(false) })
    return () => { active = false }
  }, [tab, companyId])

  useEffect(() => {
    if (tab !== 'Team Mood' || !companyId) return
    let active = true
    setMoodLoading(true)
    api.get('/mood/settings', { headers: { 'X-Company-Id': companyId } })
      .then(({ data }) => { if (active && data) setMoodSettings(data) })
      .catch(err => { if (active) toast.error(err.response?.data?.message || 'Failed to load Team Mood settings') })
      .finally(() => { if (active) setMoodLoading(false) })
    return () => { active = false }
  }, [tab, companyId])

  useEffect(() => {
    if (tab !== 'Performance' || !companyId) return
    let active = true
    setPerfLoading(true)
    api.get('/smart-performance/self-assign-settings', { headers: { 'X-Company-Id': companyId } })
      .then(({ data }) => { if (active && data) setPerfSettings(data) })
      .catch(err => { if (active) toast.error(err.response?.data?.message || 'Failed to load Performance settings') })
      .finally(() => { if (active) setPerfLoading(false) })
    return () => { active = false }
  }, [tab, companyId])

  const onSaveEmailConfig = async (data) => {
    try {
      await dispatch(saveEmailConfig({
        companyId,
        data: { ...data, useTls: data.useTls === 'true', useSsl: data.useSsl === 'true', isActive: data.isActive === 'true' }
      })).unwrap()
      toast.success('Email config saved')
    } catch (e) { toast.error(e || 'Error') }
  }

  const onSaveCurrency = async () => {
    const code = currencyInput.trim().toUpperCase()
    if (!code) return toast.error('Enter a currency code')
    try {
      setCurrencySaving(true)
      await dispatch(updateCurrency({ id: companyId, currency: code })).unwrap()
      // Refresh company list so useCurrency hook picks up the new value
      dispatch(fetchById(companyId))
      toast.success(`Currency updated to ${code}`)
    } catch (e) {
      toast.error(e || 'Failed to save currency')
    } finally {
      setCurrencySaving(false)
    }
  }

  const onSaveModuleVisibility = async () => {
    if (!companyId || !moduleVisibility) return
    try {
      setModulesSaving(true)
      const { data } = await api.post('/settings/module-visibility', moduleVisibility, { params: { companyId } })
      setModuleVisibility(data)
      toast.success('Module visibility saved')
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save module visibility')
    } finally {
      setModulesSaving(false)
    }
  }

  const onSaveMoodSettings = async () => {
    if (!companyId) return
    try {
      setMoodSaving(true)
      const { data } = await api.put('/mood/settings', moodSettings, {
        headers: { 'X-Company-Id': companyId },
      })
      setMoodSettings(data)
      toast.success('Team mood settings saved')
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save Team mood settings')
    } finally {
      setMoodSaving(false)
    }
  }

  const togglePerfPosition = (posId) => {
    setPerfSettings(s => {
      const exists = (s.positionIds || []).includes(posId)
      return {
        ...s,
        positionIds: exists
          ? (s.positionIds || []).filter(id => id !== posId)
          : [...(s.positionIds || []), posId],
      }
    })
  }

  const onSavePerfSettings = async () => {
    if (!companyId) return
    try {
      setPerfSaving(true)
      const { data } = await api.put('/smart-performance/self-assign-settings', {
        enabled: perfSettings.enabled,
        allowHigherRoles: perfSettings.allowHigherRoles,
        positionIds: perfSettings.positionIds || [],
      }, {
        headers: { 'X-Company-Id': companyId },
      })
      setPerfSettings(data)
      toast.success('Performance self-assignment settings saved')
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save Performance settings')
    } finally {
      setPerfSaving(false)
    }
  }

  const openCreateTag = () => { setEditingTag(null); resetTag({}); setTagModal(true) }
  const openEditTag = (t) => { setEditingTag(t); resetTag({ name: t.name, color: t.color }); setTagModal(true) }
  const onSubmitTag = async (data) => {
    try {
      if (editingTag) {
        await dispatch(updateTag({ id: editingTag.id, data })).unwrap()
        toast.success('Tag updated')
      } else {
        await dispatch(createTag({ ...data, company: { id: companyId } })).unwrap()
        toast.success('Tag created')
      }
      setTagModal(false)
    } catch (e) { toast.error(e || 'Error') }
  }
  const handleDeleteTag = (id) => setConfirmModal({ open: true, id, action: 'tag' })

  const openCreatePenalty = () => { setEditingPenalty(null); resetPenalty({}); setPenaltyModal(true) }
  const openEditPenalty = (p) => { setEditingPenalty(p); resetPenalty({ title: p.title, deductFrom: p.deductFrom, deductionAmount: p.deductionAmount, description: p.description }); setPenaltyModal(true) }
  const onSubmitPenalty = async (data) => {
    try {
      if (editingPenalty) {
        await dispatch(updatePenaltyAccount({ id: editingPenalty.id, data })).unwrap()
        toast.success('Penalty account updated')
      } else {
        await dispatch(createPenaltyAccount({ ...data, company: { id: companyId } })).unwrap()
        toast.success('Penalty account created')
      }
      setPenaltyModal(false)
    } catch (e) { toast.error(e || 'Error') }
  }
  const handleDeletePenalty = (id) => setConfirmModal({ open: true, id, action: 'penalty' })
  const onConfirmDelete = async () => {
    const { id, action } = confirmModal
    try {
      if (action === 'tag') { await dispatch(deleteTag(id)).unwrap(); toast.success('Deleted') }
      else if (action === 'penalty') { await dispatch(deletePenaltyAccount(id)).unwrap(); toast.success('Deleted') }
    } catch (e) { toast.error(e || 'Error') }
    finally { setConfirmModal({ open: false, id: null, action: null }) }
  }

  const { format } = useCurrency()

  const tagColumns = [
    { accessorKey: 'name', header: 'Name' },
    { accessorKey: 'color', header: 'Color', cell: ({ getValue }) => getValue()
      ? <span className="inline-flex items-center gap-2"><span className="inline-block w-4 h-4 rounded" style={{ backgroundColor: getValue() }} />{getValue()}</span>
      : '—' },
    { id: 'actions', header: '', cell: ({ row }) => (
      <div className="flex gap-2">
        <Button size="sm" variant="secondary" onClick={() => openEditTag(row.original)}>Edit</Button>
        <Button size="sm" variant="danger" onClick={() => handleDeleteTag(row.original.id)}>Delete</Button>
      </div>
    )},
  ]

  const penaltyColumns = [
    { accessorKey: 'title', header: 'Title' },
    { accessorKey: 'deductFrom', header: 'Deduct From' },
    { accessorKey: 'deductionAmount', header: 'Amount', cell: ({ getValue }) => getValue() ? format(getValue()) : '—' },
    { id: 'actions', header: '', cell: ({ row }) => (
      <div className="flex gap-2">
        <Button size="sm" variant="secondary" onClick={() => openEditPenalty(row.original)}>Edit</Button>
        <Button size="sm" variant="danger" onClick={() => handleDeletePenalty(row.original.id)}>Delete</Button>
      </div>
    )},
  ]

  return (
    <div className="space-y-6">
      <PageHeader title="Company Settings" subtitle="Email configuration, tags, and penalty accounts" />

      <div className="flex flex-wrap gap-2 border-b border-gray-200">
        {TABS.map(t => (
          <button key={t} onClick={() => setTab(t)}
            className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors ${tab === t ? 'border-indigo-600 text-indigo-600' : 'border-transparent text-gray-500 hover:text-gray-700'}`}>
            {t}
          </button>
        ))}
      </div>

      {tab === 'Email Config' && (
        <div className="bg-white rounded-xl border border-gray-200 p-6 max-w-lg">
          <h3 className="text-base font-semibold text-gray-800 mb-4">SMTP Email Configuration</h3>
          <form onSubmit={emailForm.handleSubmit(onSaveEmailConfig)} className="space-y-4">
            <Input label="Host" {...emailForm.register('host')} />
            <Input label="Port" type="number" {...emailForm.register('port')} />
            <Input label="Username" {...emailForm.register('username')} />
            <Input label="Password" type="password" placeholder="Leave blank to keep existing" {...emailForm.register('password')} />
            <Input label="From Email" {...emailForm.register('fromEmail')} />
            <Input label="From Name" {...emailForm.register('fromName')} />
            <div className="grid grid-cols-3 gap-4">
              {[['useTls', 'Use TLS'], ['useSsl', 'Use SSL'], ['isActive', 'Active']].map(([field, label]) => (
                <div key={field}>
                  <label className="block text-sm font-medium text-gray-700 mb-1">{label}</label>
                  <select className="block w-full rounded-lg border border-gray-300 px-3 py-2 text-sm" {...emailForm.register(field)}>
                    <option value="true">Yes</option>
                    <option value="false">No</option>
                  </select>
                </div>
              ))}
            </div>
            <div className="flex justify-end"><Button type="submit" disabled={loading}>Save Config</Button></div>
          </form>
        </div>
      )}

      {tab === 'Tags' && (
        <div className="space-y-4">
          <div className="flex justify-end"><Button onClick={openCreateTag}>+ Add Tag</Button></div>
          <DataTable columns={tagColumns} data={tags} loading={loading} />
          <Modal open={tagModal} onClose={() => setTagModal(false)} title={editingTag ? 'Edit Tag' : 'Add Tag'}
            footer={<div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setTagModal(false)}>Cancel</Button><Button onClick={handleTagSubmit(onSubmitTag)}>{editingTag ? 'Update' : 'Create'}</Button></div>}>
            <div className="space-y-4">
              <Input label="Name" error={errTag.name?.message} {...regTag('name', { required: 'Required' })} />
              <Input label="Color (hex)" placeholder="#4f46e5" {...regTag('color')} />
            </div>
          </Modal>
        </div>
      )}

      {tab === 'Penalty Accounts' && (
        <div className="space-y-4">
          <div className="flex justify-end"><Button onClick={openCreatePenalty}>+ Add Penalty Account</Button></div>
          <DataTable columns={penaltyColumns} data={penaltyAccounts} loading={loading} />
          <Modal open={penaltyModal} onClose={() => setPenaltyModal(false)} title={editingPenalty ? 'Edit Penalty Account' : 'Add Penalty Account'}
            footer={<div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setPenaltyModal(false)}>Cancel</Button><Button onClick={handlePenaltySubmit(onSubmitPenalty)}>{editingPenalty ? 'Update' : 'Create'}</Button></div>}>
            <div className="space-y-4">
              <Input label="Title" error={errPenalty.title?.message} {...regPenalty('title', { required: 'Required' })} />
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Deduct From</label>
                <select className="block w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  {...regPenalty('deductFrom')}>
                  {DEDUCT_FROM.map(d => <option key={d} value={d}>{d}</option>)}
                </select>
              </div>
              <Input label="Deduction Amount" type="number" step="0.01" {...regPenalty('deductionAmount')} />
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Description</label>
                <textarea className="block w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  rows={3} {...regPenalty('description')} />
              </div>
            </div>
          </Modal>
        </div>
      )}

      {tab === 'Currency' && (
        <div className="bg-white rounded-xl border border-gray-200 p-6 max-w-lg space-y-6">
          <div>
            <h3 className="text-base font-semibold text-gray-800 mb-1">Branch Currency</h3>
            <p className="text-sm text-gray-500">
              Set the currency for this branch. Select from the list or type any valid ISO 4217 currency code (e.g. <span className="font-mono">OMR</span>, <span className="font-mono">XOF</span>).
            </p>
          </div>

          <div className="space-y-2">
            <label className="block text-sm font-medium text-gray-700">Currency Code</label>
            <input
              list="currency-list"
              value={currencyInput}
              onChange={e => setCurrencyInput(e.target.value.toUpperCase())}
              placeholder="e.g. USD, INR, EUR"
              className="block w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 font-mono uppercase"
            />
            <datalist id="currency-list">
              {COMMON_CURRENCIES.map(c => (
                <option key={c.code} value={c.code}>{c.code} — {c.name}</option>
              ))}
            </datalist>
            <p className="text-xs text-gray-400">Start typing to filter, or enter any ISO 4217 code directly.</p>
          </div>

          {currencyInput && (
            <div className="rounded-lg bg-indigo-50 border border-indigo-100 p-4">
              <p className="text-xs font-semibold text-indigo-600 uppercase tracking-wide mb-1">Preview</p>
              <p className="text-2xl font-bold text-indigo-800">{currencyPreview(currencyInput.trim())}</p>
              <p className="text-xs text-indigo-400 mt-1">How amounts will appear across payroll</p>
            </div>
          )}

          <div className="flex justify-end">
            <Button onClick={onSaveCurrency} disabled={currencySaving}>
              {currencySaving ? 'Saving...' : 'Save Currency'}
            </Button>
          </div>
        </div>
      )}

      {tab === 'Module Visibility' && (
        <div className="bg-white rounded-xl border border-gray-200 p-6 max-w-2xl space-y-5">
          <div>
            <h3 className="text-base font-semibold text-gray-800 mb-1">Optional Modules</h3>
            <p className="text-sm text-gray-500">Choose which optional modules are available for this company. Hidden modules are removed from the employee and admin navigation.</p>
          </div>

          {modulesLoading ? (
            <p className="text-sm text-gray-500">Loading module settings…</p>
          ) : (
            <div className="divide-y divide-gray-100 rounded-lg border border-gray-200">
              {OPTIONAL_MODULES.map(module => (
                <label key={module.key} className="flex items-center justify-between gap-6 px-4 py-4 cursor-pointer hover:bg-gray-50">
                  <span>
                    <span className="block text-sm font-semibold text-gray-800">{module.label}</span>
                    <span className="block text-sm text-gray-500 mt-0.5">{module.description}</span>
                  </span>
                  <input
                    type="checkbox"
                    className="h-5 w-5 rounded border-gray-300 text-indigo-600 focus:ring-indigo-500"
                    checked={moduleVisibility?.[module.key] !== false}
                    disabled={!moduleVisibility || modulesSaving}
                    onChange={e => setModuleVisibility(current => ({ ...current, [module.key]: e.target.checked }))}
                  />
                </label>
              ))}
            </div>
          )}

          <div className="flex justify-end">
            <Button onClick={onSaveModuleVisibility} disabled={modulesLoading || !moduleVisibility || modulesSaving}>
              {modulesSaving ? 'Saving…' : 'Save Module Visibility'}
            </Button>
          </div>
        </div>
      )}

      {tab === 'Team Mood' && (
        <div className="bg-white rounded-xl border border-gray-200 p-6 max-w-md space-y-5 shadow-sm">
          <div>
            <h2 className="text-base font-semibold text-gray-900">Team mood settings</h2>
            <p className="mt-0.5 text-xs text-gray-500">
              Configure anonymous mood pulse and eNPS survey cadence for this company.
            </p>
          </div>

          {moodLoading ? (
            <p className="text-sm text-gray-500">Loading Team mood settings…</p>
          ) : (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium text-gray-800">Mood meter</span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={moodSettings.moodMeterEnabled}
                  onClick={() => setMoodSettings(s => ({ ...s, moodMeterEnabled: !s.moodMeterEnabled }))}
                  className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ${
                    moodSettings.moodMeterEnabled ? 'bg-[#6854E8]' : 'bg-gray-200'
                  }`}
                >
                  <span
                    className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition duration-200 ${
                      moodSettings.moodMeterEnabled ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              <div className="flex items-center justify-between gap-4">
                <label htmlFor="mood-freq" className="text-sm font-medium text-gray-800">Ask employees</label>
                <select
                  id="mood-freq"
                  disabled={!moodSettings.moodMeterEnabled}
                  value={moodSettings.moodFrequency}
                  onChange={e => setMoodSettings(s => ({ ...s, moodFrequency: e.target.value }))}
                  className="rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-sm text-gray-800 focus:border-[#6854E8] focus:outline-none disabled:bg-gray-100 disabled:text-gray-400"
                >
                  {MOOD_FREQ_OPTIONS.map(o => (
                    <option key={o.value} value={o.value}>{o.label}</option>
                  ))}
                </select>
              </div>

              <label className="flex items-center gap-2.5 pt-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(moodSettings.enpsEnabled)}
                  onChange={e => setMoodSettings(s => ({ ...s, enpsEnabled: e.target.checked }))}
                  className="h-4 w-4 rounded border-gray-300 text-[#6854E8] focus:ring-[#6854E8]"
                />
                <span className="text-sm font-medium text-gray-800">Make eNPS live</span>
              </label>

              <div className="flex items-center justify-between gap-4">
                <label htmlFor="enps-freq" className="text-sm font-medium text-gray-800">eNPS cycle</label>
                <select
                  id="enps-freq"
                  disabled={!moodSettings.enpsEnabled}
                  value={moodSettings.enpsFrequency}
                  onChange={e => setMoodSettings(s => ({ ...s, enpsFrequency: e.target.value }))}
                  className="rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-sm text-gray-800 focus:border-[#6854E8] focus:outline-none disabled:bg-gray-100 disabled:text-gray-400"
                >
                  {ENPS_FREQ_OPTIONS.map(o => (
                    <option key={o.value} value={o.value}>{o.label}</option>
                  ))}
                </select>
              </div>

              <div className="pt-2">
                <button
                  type="button"
                  disabled={moodSaving}
                  onClick={onSaveMoodSettings}
                  className="w-full rounded-xl bg-[#6854E8] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#5743D6] disabled:opacity-60"
                >
                  {moodSaving ? 'Saving…' : 'Save settings'}
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {tab === 'Performance' && (
        <div className="bg-white rounded-xl border border-gray-200 p-6 max-w-xl space-y-5">
          <div>
            <h3 className="text-base font-semibold text-gray-900">JD &amp; KPI self-assignment</h3>
            <p className="text-xs text-gray-500 mt-0.5">Choose whether higher positions and specific job positions can assign JDs and KPIs to themselves.</p>
          </div>

          {perfLoading ? (
            <p className="text-sm text-gray-500">Loading performance settings…</p>
          ) : (
            <div className="space-y-5">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <span className="text-sm font-medium text-gray-800">Allow self-assignment</span>
                  <p className="text-xs text-gray-500">Enable employees in permitted positions to assign their own JD and KPIs.</p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={perfSettings.enabled}
                  onClick={() => setPerfSettings(s => ({ ...s, enabled: !s.enabled }))}
                  className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                    perfSettings.enabled ? 'bg-[#6854E8]' : 'bg-gray-300'
                  }`}
                >
                  <span
                    className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                      perfSettings.enabled ? 'translate-x-5' : 'translate-x-0.5'
                    }`}
                  />
                </button>
              </div>

              <label className="flex items-start gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  disabled={!perfSettings.enabled}
                  checked={perfSettings.allowHigherRoles}
                  onChange={e => setPerfSettings(s => ({ ...s, allowHigherRoles: e.target.checked }))}
                  className="mt-0.5 h-4 w-4 rounded border-gray-300 text-[#6854E8] focus:ring-[#6854E8] disabled:opacity-50"
                />
                <span>
                  <span className="block text-sm font-medium text-gray-800">Automatically include higher positions &amp; department heads</span>
                  <span className="block text-xs text-gray-500">Includes CEO, CTO, CFO, COO, Director, Head of Department, VP, Partner, HR/Admin, and reporting managers.</span>
                </span>
              </label>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium text-gray-800">Enable for specific job positions</span>
                  {(perfSettings.availablePositions || []).length > 0 && (
                    <div className="flex items-center gap-3 text-xs">
                      <button
                        type="button"
                        disabled={!perfSettings.enabled}
                        onClick={() => setPerfSettings(s => ({
                          ...s,
                          positionIds: (s.availablePositions || []).map(p => p.id),
                        }))}
                        className="font-semibold text-[#6854E8] hover:underline disabled:opacity-40"
                      >
                        Select all
                      </button>
                      <button
                        type="button"
                        disabled={!perfSettings.enabled}
                        onClick={() => setPerfSettings(s => ({ ...s, positionIds: [] }))}
                        className="font-medium text-gray-500 hover:underline disabled:opacity-40"
                      >
                        Clear
                      </button>
                    </div>
                  )}
                </div>

                {(perfSettings.availablePositions || []).length === 0 ? (
                  <p className="rounded-lg border border-dashed border-gray-200 p-3 text-xs text-gray-500">
                    No active job positions configured for this company yet.
                  </p>
                ) : (
                  <div className="max-h-56 overflow-y-auto divide-y divide-gray-100 rounded-lg border border-gray-200">
                    {(perfSettings.availablePositions || []).map(pos => {
                      const checked = (perfSettings.positionIds || []).includes(pos.id)
                      return (
                        <label
                          key={pos.id}
                          className={`flex items-center justify-between gap-3 px-3.5 py-2.5 text-sm ${
                            perfSettings.enabled ? 'cursor-pointer hover:bg-gray-50' : 'opacity-50'
                          }`}
                        >
                          <span className="flex items-center gap-2.5">
                            <input
                              type="checkbox"
                              disabled={!perfSettings.enabled}
                              checked={checked}
                              onChange={() => togglePerfPosition(pos.id)}
                              className="h-4 w-4 rounded border-gray-300 text-[#6854E8] focus:ring-[#6854E8]"
                            />
                            <span className="font-medium text-gray-800">{pos.name}</span>
                          </span>
                          {pos.department && (
                            <span className="text-xs text-gray-400">{pos.department}</span>
                          )}
                        </label>
                      )
                    })}
                  </div>
                )}
              </div>

              <div className="pt-2">
                <button
                  type="button"
                  disabled={perfSaving}
                  onClick={onSavePerfSettings}
                  className="w-full rounded-xl bg-[#6854E8] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#5743D6] disabled:opacity-60"
                >
                  {perfSaving ? 'Saving…' : 'Save settings'}
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      <ConfirmModal
        open={confirmModal.open}
        onClose={() => setConfirmModal({ open: false, id: null, action: null })}
        onConfirm={onConfirmDelete}
        title={confirmModal.action === 'tag' ? 'Delete Tag' : 'Delete Penalty Account'}
        message={confirmModal.action === 'tag' ? 'Are you sure you want to delete this tag?' : 'Are you sure you want to delete this penalty account?'}
        confirmLabel="Delete"
        loading={loading}
      />
    </div>
  )
}
