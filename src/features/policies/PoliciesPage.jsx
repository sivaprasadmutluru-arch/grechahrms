import { useEffect, useState } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { useForm } from 'react-hook-form'
import toast from 'react-hot-toast'
import { fetchAll, create, update, remove, publish, unpublish, makeOrgWide, makeBranchOnly, fetchInheritedPolicies, selectAll, selectInherited, selectLoading } from './policiesSlice'
import api from '../../services/api'
import PageHeader from '../../components/common/PageHeader'
import Button from '../../components/common/Button'
import Card from '../../components/common/Card'
import Badge from '../../components/common/Badge'
import Modal from '../../components/common/Modal'
import Input from '../../components/common/Input'
import Select from '../../components/common/Select'
import ProtectedFileActions from '../../components/common/ProtectedFileActions'
import { formatDate } from '../../utils/formatters'
import { DocumentTextIcon, GlobeAltIcon, PaperClipIcon, TrashIcon } from '@heroicons/react/24/outline'
import useAuth from '../../hooks/useAuth'
import ConfirmModal from '../../components/common/ConfirmModal'

const POLICY_CATEGORIES = ['GENERAL', 'LEAVE', 'ATTENDANCE', 'PAYROLL', 'CODE_OF_CONDUCT', 'SAFETY', 'RECRUITMENT']

export default function PoliciesPage() {
  const dispatch = useDispatch()
  const { user, isPlatformAdmin, isEnterpriseAdmin, isBranchAdmin } = useAuth()
  const data = useSelector(selectAll)
  const inherited = useSelector(selectInherited)
  const loading = useSelector(selectLoading)
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState(null)
  const [confirmModal, setConfirmModal] = useState({ open: false, policy: null })
  const [policyFiles, setPolicyFiles] = useState({})
  const [selectedFile, setSelectedFile] = useState(null)
  const [saving, setSaving] = useState(false)
  const { register, handleSubmit, reset } = useForm()

  const canManageOrgWide = isPlatformAdmin() || isEnterpriseAdmin()
  const isBranchUser = isBranchAdmin() && !isEnterpriseAdmin() && !isPlatformAdmin()

  useEffect(() => {
    dispatch(fetchAll({ page: 0, size: 50 }))
    if (isBranchUser) {
      dispatch(fetchInheritedPolicies())
    }
  }, [dispatch, isBranchUser])

  const loadFilesForPolicies = async (list) => {
    if (!Array.isArray(list) || !list.length) return
    const entries = await Promise.all(
      list.map(async p => {
        try {
          const res = await api.get(`/hr-policies/${p.id}/files`)
          return [p.id, Array.isArray(res.data) ? res.data : []]
        } catch {
          return [p.id, []]
        }
      })
    )
    setPolicyFiles(prev => ({ ...prev, ...Object.fromEntries(entries) }))
  }

  useEffect(() => {
    loadFilesForPolicies([...(data || []), ...(inherited || [])])
  }, [data, inherited])

  const openCreate = () => { setEditing(null); setSelectedFile(null); reset({ category: 'GENERAL' }); setModalOpen(true) }
  const openEdit = (p) => { setEditing(p); setSelectedFile(null); reset(p); setModalOpen(true) }

  const onSubmit = async (formData) => {
    setSaving(true)
    try {
      const payload = { ...formData }
      delete payload.file
      let savedPolicy
      if (editing) {
        savedPolicy = await dispatch(update({ id: editing.id, data: payload })).unwrap()
        toast.success('Policy updated')
      } else {
        savedPolicy = await dispatch(create({ ...payload, companyId: user?.companyId })).unwrap()
        toast.success('Policy created')
      }
      if (selectedFile && savedPolicy?.id) {
        const fd = new FormData()
        fd.append('file', selectedFile)
        const uploadRes = await api.post('/files/document', fd)
        await api.post(`/hr-policies/${savedPolicy.id}/files`, {
          filePath: uploadRes.data.path,
          fileName: selectedFile.name,
        })
        toast.success('HR Manual document attached')
      }
      setSelectedFile(null)
      setModalOpen(false)
      dispatch(fetchAll({ page: 0, size: 50 }))
    } catch (e) { toast.error(typeof e === 'string' ? e : 'Error saving policy') }
    finally { setSaving(false) }
  }

  const handleDeleteFile = async (policyId, fileId) => {
    try {
      await api.delete(`/hr-policies/files/${fileId}`)
      setPolicyFiles(prev => ({ ...prev, [policyId]: (prev[policyId] || []).filter(f => f.id !== fileId) }))
      toast.success('Document removed')
    } catch { toast.error('Failed to remove document') }
  }

  const togglePublish = async (policy) => {
    try {
      if (policy.published) { await dispatch(unpublish(policy.id)).unwrap(); toast.success('Unpublished') }
      else { await dispatch(publish(policy.id)).unwrap(); toast.success('Published') }
      dispatch(fetchAll({ page: 0, size: 50 }))
    } catch { toast.error('Failed') }
  }

  const handleMakeOrgWide = async (policy) => {
    try {
      await dispatch(makeOrgWide({ id: policy.id, companyId: policy.company?.id })).unwrap()
      toast.success('Policy is now organization-wide')
      dispatch(fetchAll({ page: 0, size: 50 }))
    } catch (e) { toast.error(e || 'Failed') }
  }

  const handleDelete = (policy) => setConfirmModal({ open: true, policy })
  const onConfirmDelete = async () => {
    try { await dispatch(remove(confirmModal.policy.id)).unwrap(); toast.success('Policy deleted') }
    catch (e) { toast.error(e || 'Failed to delete policy') }
    finally { setConfirmModal({ open: false, policy: null }) }
  }

  const handleMakeBranchOnly = async (policy) => {
    try {
      await dispatch(makeBranchOnly({ id: policy.id, companyId: policy.company?.id })).unwrap()
      toast.success('Policy restricted to branch')
      dispatch(fetchAll({ page: 0, size: 50 }))
    } catch (e) { toast.error(e || 'Failed') }
  }

  return (
    <div>
      <PageHeader title="HR Policies" subtitle="Company policies and guidelines" actions={<Button onClick={openCreate}>+ New Policy</Button>} />

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
        {data.map(policy => (
          <Card key={policy.id}>
            <div className="flex items-start justify-between mb-3">
              <div className="flex items-center gap-2">
                <div className="w-10 h-10 rounded-xl bg-violet-100 flex items-center justify-center">
                  <DocumentTextIcon className="h-5 w-5 text-violet-600" />
                </div>
                {policy.isOrganizationWide && (
                  <span title="Organization-wide policy">
                    <GlobeAltIcon className="h-4 w-4 text-indigo-500" />
                  </span>
                )}
              </div>
              <Badge label={policy.published ? 'Published' : 'Draft'} variant={policy.published ? 'success' : 'default'} />
            </div>
            <h3 className="font-semibold text-gray-900 mb-1">{policy.title}</h3>
            <p className="text-xs text-gray-500 mb-1">{policy.category}</p>
            <p className="text-sm text-gray-500 mb-3 line-clamp-2">{policy.content || policy.description || 'No content'}</p>
            {(policyFiles[policy.id] || []).length > 0 && (
              <div className="mb-3 space-y-1.5 rounded-lg bg-gray-50 border border-gray-100 p-2.5">
                {policyFiles[policy.id].map(f => (
                  <div key={f.id} className="flex items-center justify-between gap-2 text-xs">
                    <span className="flex items-center gap-1.5 truncate text-gray-700 font-medium">
                      <PaperClipIcon className="h-3.5 w-3.5 shrink-0 text-indigo-500" />
                      <span className="truncate">{f.fileName || 'HR Manual Document'}</span>
                    </span>
                    <ProtectedFileActions filePath={f.filePath} companyId={policy.company?.id} />
                  </div>
                ))}
              </div>
            )}
            <div className="flex items-center justify-between">
              <span className="text-xs text-gray-400">{formatDate(policy.updatedAt || policy.createdAt)}</span>
              <div className="flex gap-2 flex-wrap">
                <Button size="sm" variant="secondary" onClick={() => openEdit(policy)}>Edit</Button>
                <Button size="sm" variant={policy.published ? 'ghost' : 'primary'} onClick={() => togglePublish(policy)}>
                  {policy.published ? 'Unpublish' : 'Publish'}
                </Button>
                <Button size="sm" variant="danger" onClick={() => handleDelete(policy)}>Delete</Button>
                {canManageOrgWide && (
                  policy.isOrganizationWide
                    ? <Button size="sm" variant="ghost" onClick={() => handleMakeBranchOnly(policy)}>Branch Only</Button>
                    : <Button size="sm" variant="ghost" onClick={() => handleMakeOrgWide(policy)}>Org-Wide</Button>
                )}
              </div>
            </div>
          </Card>
        ))}
        {data.length === 0 && !loading && (
          <div className="col-span-3 text-center py-16 text-gray-400">No policies yet. Create your first policy.</div>
        )}
      </div>

      {/* Inherited Policies section — shown to Branch users */}
      {isBranchUser && inherited.length > 0 && (
        <div className="mt-10">
          <h2 className="text-base font-semibold text-gray-700 mb-4 flex items-center gap-2">
            <GlobeAltIcon className="h-5 w-5 text-indigo-500" />
            Inherited from Head Office
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
            {inherited.map(policy => (
              <Card key={policy.id} className="border-indigo-100 bg-indigo-50/30">
                <div className="flex items-start justify-between mb-3">
                  <div className="w-10 h-10 rounded-xl bg-indigo-100 flex items-center justify-center">
                    <DocumentTextIcon className="h-5 w-5 text-indigo-600" />
                  </div>
                  <Badge label="Org-Wide" variant="info" />
                </div>
                <h3 className="font-semibold text-gray-900 mb-1">{policy.title}</h3>
                <p className="text-xs text-gray-500 mb-1">{policy.category}</p>
                <p className="text-sm text-gray-500 mb-3 line-clamp-2">{policy.content || 'No content'}</p>
                {(policyFiles[policy.id] || []).length > 0 && (
                  <div className="mb-3 space-y-1.5 rounded-lg bg-white/80 border border-indigo-100 p-2.5">
                    {policyFiles[policy.id].map(f => (
                      <div key={f.id} className="flex items-center justify-between gap-2 text-xs">
                        <span className="flex items-center gap-1.5 truncate text-gray-700 font-medium">
                          <PaperClipIcon className="h-3.5 w-3.5 shrink-0 text-indigo-500" />
                          <span className="truncate">{f.fileName || 'HR Manual Document'}</span>
                        </span>
                        <ProtectedFileActions filePath={f.filePath} companyId={policy.company?.id} />
                      </div>
                    ))}
                  </div>
                )}
                <span className="text-xs text-gray-400">{formatDate(policy.updatedAt || policy.createdAt)}</span>
              </Card>
            ))}
          </div>
        </div>
      )}

      <ConfirmModal
        open={confirmModal.open}
        onClose={() => setConfirmModal({ open: false, policy: null })}
        onConfirm={onConfirmDelete}
        title="Delete Policy"
        message={`Are you sure you want to delete "${confirmModal.policy?.title}"? This cannot be undone.`}
        confirmLabel="Delete"
        loading={loading}
      />
      <Modal open={modalOpen} onClose={() => !saving && setModalOpen(false)} title={editing ? 'Edit Policy' : 'New Policy'} size="lg"
        footer={<div className="flex justify-end gap-2"><Button variant="secondary" disabled={saving} onClick={() => setModalOpen(false)}>Cancel</Button><Button loading={saving} onClick={handleSubmit(onSubmit)}>{editing ? 'Update' : 'Create'}</Button></div>}>
        <div className="space-y-4">
          <Input label="Policy Title" {...register('title')} />
          <Select label="Category" options={POLICY_CATEGORIES} {...register('category')} />
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Content</label>
            <textarea className="block w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500" rows={5} {...register('content')} />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">HR Manual / Policy Document (PDF, DOCX, Image)</label>
            <input
              type="file"
              accept=".pdf,.doc,.docx,.png,.jpg,.jpeg"
              onChange={e => setSelectedFile(e.target.files?.[0] || null)}
              className="block w-full text-sm text-gray-500 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-medium file:bg-indigo-50 file:text-indigo-700 hover:file:bg-indigo-100"
            />
            {editing && (policyFiles[editing.id] || []).length > 0 && (
              <div className="mt-2 space-y-1.5">
                {policyFiles[editing.id].map(f => (
                  <div key={f.id} className="flex items-center justify-between rounded-lg border border-gray-200 bg-gray-50 px-3 py-1.5 text-xs">
                    <span className="truncate font-medium text-gray-700">{f.fileName || 'Attached Document'}</span>
                    <div className="flex items-center gap-3">
                      <ProtectedFileActions filePath={f.filePath} companyId={editing.company?.id} />
                      <button type="button" onClick={() => handleDeleteFile(editing.id, f.id)} className="text-red-500 hover:text-red-700" title="Remove document">
                        <TrashIcon className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
          {canManageOrgWide && (
            <label className="flex items-center gap-2 text-sm text-gray-700 cursor-pointer">
              <input type="checkbox" {...register('isOrganizationWide')} className="rounded border-gray-300 text-indigo-600 focus:ring-indigo-500" />
              Make organization-wide (visible to all branches)
            </label>
          )}
        </div>
      </Modal>
    </div>
  )
}
