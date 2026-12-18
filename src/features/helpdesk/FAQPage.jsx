import { useCallback, useEffect, useMemo, useState } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { useForm } from 'react-hook-form'
import toast from 'react-hot-toast'
import { BookOpen, ChevronDown, Pencil, Plus, Trash2, Search } from 'lucide-react'
import { BUILTIN_GUIDES, isTestOnlyFaq } from './HelpCenterPage'
import {
  fetchFAQCategories, createFAQCategory, fetchFAQs, createFAQ, deleteFAQ,
  selectFAQCategories, selectFAQs, selectLoading
} from './helpdeskSlice'
import api from '../../services/api'
import PageHeader from '../../components/common/PageHeader'
import Button from '../../components/common/Button'
import DataTable from '../../components/common/DataTable'
import Modal from '../../components/common/Modal'
import Input from '../../components/common/Input'
import Select from '../../components/common/Select'
import Badge from '../../components/common/Badge'
import ConfirmModal from '../../components/common/ConfirmModal'
import useAuth from '../../hooks/useAuth'

export default function FAQPage() {
  const dispatch = useDispatch()
  const { effectiveCompanyId, user } = useAuth()
  const faqCategories = useSelector(selectFAQCategories)
  const faqs = useSelector(selectFAQs)
  const loading = useSelector(selectLoading)
  const [tab, setTab] = useState('FAQs')
  const [faqModalOpen, setFaqModalOpen] = useState(false)
  const [editFaqTarget, setEditFaqTarget] = useState(null)
  const [catModalOpen, setCatModalOpen] = useState(false)
  const [confirmModal, setConfirmModal] = useState({ open: false, id: null })
  const [canManage, setCanManage] = useState(false)
  const [saving, setSaving] = useState(false)
  const [search, setSearch] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('')
  const [openFaqId, setOpenFaqId] = useState(null)
  const faqForm = useForm()
  const catForm = useForm()

  useEffect(() => {
    setCanManage(false)
    setFaqModalOpen(false)
    setCatModalOpen(false)
    setConfirmModal({ open: false, id: null })
    const controller = new AbortController()
    api.get('/helpdesk/faq-access', { signal: controller.signal })
      .then(({ data }) => { if (!controller.signal.aborted) setCanManage(data.canManage === true) })
      .catch(() => { if (!controller.signal.aborted) setCanManage(false) })
    dispatch(fetchFAQCategories())
    dispatch(fetchFAQs())
    return () => controller.abort()
  }, [dispatch, effectiveCompanyId, user?.userId, user?.id])

  const openEditFaq = useCallback((faq) => {
    setEditFaqTarget(faq)
    faqForm.reset({
      question: faq.question,
      answer: faq.answer,
      categoryId: faq.category?.id,
    })
    setFaqModalOpen(true)
  }, [faqForm])

  const closeFaqModal = useCallback(() => {
    if (!saving) {
      setFaqModalOpen(false)
      setEditFaqTarget(null)
    }
  }, [saving])

  const closeCatModal = useCallback(() => {
    if (!saving) setCatModalOpen(false)
  }, [saving])

  const onSubmitFaq = useCallback(async (data) => {
    if (!canManage || saving) return
    const payload = {
      question: data.question,
      answer: data.answer,
      category: data.categoryId ? { id: Number(data.categoryId) } : null,
    }
    setSaving(true)
    try {
      if (editFaqTarget) {
        await api.put(`/helpdesk/faqs/${editFaqTarget.id}`, payload)
        toast.success('FAQ updated')
        setEditFaqTarget(null)
        dispatch(fetchFAQs())
      } else {
        await dispatch(createFAQ(payload)).unwrap()
        toast.success('FAQ created')
      }
      setFaqModalOpen(false)
      faqForm.reset()
    } catch (e) {
      toast.error(typeof e === 'string' ? e : e.response?.data?.message || 'Could not save FAQ')
    } finally {
      setSaving(false)
    }
  }, [canManage, dispatch, editFaqTarget, faqForm, saving])

  const onSubmitCat = useCallback(async (data) => {
    if (!canManage || saving) return
    setSaving(true)
    try {
      await dispatch(createFAQCategory(data)).unwrap()
      toast.success('Category created')
      setCatModalOpen(false)
      catForm.reset()
    } catch (e) {
      toast.error(typeof e === 'string' ? e : 'Could not save category')
    } finally {
      setSaving(false)
    }
  }, [canManage, catForm, dispatch, saving])

  const handleDeleteFaq = useCallback((id) => setConfirmModal({ open: true, id }), [])

  const onConfirmDelete = useCallback(async () => {
    if (!canManage || saving) return
    setSaving(true)
    try {
      await dispatch(deleteFAQ(confirmModal.id)).unwrap()
      toast.success('FAQ deleted')
    } catch (e) {
      toast.error(e || 'Failed to delete FAQ')
    } finally {
      setConfirmModal({ open: false, id: null })
      setSaving(false)
    }
  }, [canManage, confirmModal.id, dispatch, saving])

  const categoryOptions = useMemo(
    () => faqCategories
      .filter(c => !/^(\s*test\s*\d*)+$/i.test(String(c?.title || '').trim()))
      .map(c => ({ value: c.id, label: c.title })),
    [faqCategories]
  )

  const knowledgeBaseFaqs = useMemo(() => {
    const cleanOrg = (faqs || []).filter(f => !isTestOnlyFaq(f))
    const combined = cleanOrg.length > 0 ? [...cleanOrg, ...BUILTIN_GUIDES] : BUILTIN_GUIDES
    const q = search.trim().toLowerCase()
    return combined.filter(faq =>
      (!categoryFilter
        || String(faq.category?.id) === categoryFilter
        || String(faq.category?.title || '').toLowerCase() === categoryFilter.toLowerCase())
      && (!q || `${faq.question} ${faq.answer} ${faq.category?.title || ''}`.toLowerCase().includes(q))
    )
  }, [faqs, categoryFilter, search])

  const filteredFaqs = useMemo(() => {
    const q = search.trim().toLowerCase()
    return faqs.filter(faq =>
      (!categoryFilter || String(faq.category?.id) === categoryFilter)
      && (!q || `${faq.question} ${faq.answer}`.toLowerCase().includes(q))
    )
  }, [faqs, categoryFilter, search])

  const faqColumns = useMemo(() => [
    {
      accessorKey: 'question',
      header: 'Question',
      cell: ({ getValue }) => <span className="font-medium text-[#0F172A]">{getValue()}</span>,
    },
    {
      accessorKey: 'answer',
      header: 'Answer',
      cell: ({ getValue }) => (
        <span className="block max-w-2xl whitespace-pre-wrap break-words text-[#475569]">{getValue() || '—'}</span>
      ),
    },
    {
      id: 'category',
      header: 'Category',
      cell: ({ row }) =>
        row.original.category?.title
          ? <Badge label={row.original.category.title} variant="primary" dot={false} />
          : <span className="text-[#94A3B8]">—</span>,
    },
    ...(canManage ? [{
      id: 'actions',
      header: '',
      cell: ({ row }) => (
        <div className="flex items-center justify-end gap-1">
          <button
            type="button"
            onClick={() => openEditFaq(row.original)}
            title="Edit FAQ"
            className="grid size-8 place-items-center rounded-full text-[#475569] transition-colors hover:bg-[#EFF6FF] hover:text-[#2563EB]"
          >
            <Pencil className="h-4 w-4" strokeWidth={1.75} />
          </button>
          <button
            type="button"
            onClick={() => handleDeleteFaq(row.original.id)}
            title="Delete FAQ"
            className="grid size-8 place-items-center rounded-full text-[#475569] transition-colors hover:bg-[#FEF2F2] hover:text-[#DC2626]"
          >
            <Trash2 className="h-4 w-4" strokeWidth={1.75} />
          </button>
        </div>
      ),
    }] : []),
  ], [canManage, handleDeleteFaq, openEditFaq])

  const catColumns = useMemo(() => [
    { accessorKey: 'title', header: 'Title', cell: ({ getValue }) => <span className="font-medium text-[#0F172A]">{getValue()}</span> },
    { accessorKey: 'description', header: 'Description', cell: ({ getValue }) => getValue() || '—' },
  ], [])

  return (
    <div>
      <PageHeader
        icon={BookOpen}
        title="FAQs & Knowledge Base"
        subtitle="Answers to common questions about using Grecha. Your organisation's policies still apply."
        actions={canManage && (
          <div className="flex gap-2">
            <Button variant="secondary" onClick={() => { catForm.reset(); setCatModalOpen(true) }}>
              <Plus className="h-4 w-4" strokeWidth={2} />
              <span>Category</span>
            </Button>
            <Button onClick={() => { setEditFaqTarget(null); faqForm.reset(); setFaqModalOpen(true) }}>
              <Plus className="h-4 w-4" strokeWidth={2} />
              <span>New FAQ</span>
            </Button>
          </div>
        )}
      />

      <div className="mb-4 flex gap-1 border-b border-[#E2E8F0]">
        {['FAQs', ...(canManage ? ['Manage FAQs', 'Categories'] : [])].map(t => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            className={`-mb-px border-b-2 px-4 py-2.5 text-[13.5px] font-medium transition-colors duration-150 ${
              tab === t
                ? 'border-[#2563EB] text-[#2563EB]'
                : 'border-transparent text-[#64748B] hover:text-[#0F172A]'
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      {tab === 'FAQs' && (
        <div className="space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row">
            <div className="flex-1">
              <Input
                id="faq-search"
                icon={Search}
                aria-label="Search questions and answers"
                placeholder="Search questions and answers..."
                value={search}
                onChange={event => setSearch(event.target.value)}
              />
            </div>
            <div className="w-full sm:w-56">
              <Select
                aria-label="Filter FAQ category"
                placeholder="All categories"
                options={categoryOptions}
                value={categoryFilter}
                onChange={event => setCategoryFilter(event.target.value)}
              />
            </div>
          </div>
          <div className="divide-y divide-[#F1F5F9] rounded-xl border border-[#E2E8F0] bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
            {knowledgeBaseFaqs.length === 0 ? (
              <div className="px-5 py-10 text-center text-sm text-[#64748B]">
                No matching FAQ articles found.
              </div>
            ) : (
              knowledgeBaseFaqs.map(faq => {
                const isOpen = openFaqId === faq.id
                return (
                  <div key={faq.id} className="transition-colors hover:bg-[#F8FAFC]/70">
                    <button
                      type="button"
                      onClick={() => setOpenFaqId(prev => (prev === faq.id ? null : faq.id))}
                      aria-expanded={isOpen}
                      className="flex w-full items-start justify-between gap-3 px-5 py-4 text-left"
                    >
                      <div className="min-w-0 flex-1">
                        <span className="block text-[14px] font-medium text-[#0F172A]">{faq.question}</span>
                        {faq.category?.title && (
                          <span className="mt-1.5 inline-block rounded-full bg-[#EFF6FF] px-2.5 py-0.5 text-[11px] font-medium text-[#1D4ED8]">
                            {faq.category.title}
                          </span>
                        )}
                      </div>
                      <ChevronDown
                        className={`mt-0.5 h-4 w-4 shrink-0 text-[#94A3B8] transition-transform duration-200 ${isOpen ? 'rotate-180 text-[#2563EB]' : ''}`}
                        strokeWidth={2}
                      />
                    </button>
                    {isOpen && (
                      <div className="px-5 pb-4 pt-0.5 text-[13.5px] leading-relaxed text-[#475569] whitespace-pre-wrap">
                        {faq.answer || 'No details provided.'}
                      </div>
                    )}
                  </div>
                )
              })
            )}
          </div>
        </div>
      )}

      {tab === 'Manage FAQs' && canManage && (
        <>
          <div className="mb-4 flex flex-col gap-3 sm:flex-row">
            <div className="flex-1">
              <Input
                id="manage-faq-search"
                icon={Search}
                aria-label="Search managed FAQs"
                placeholder="Search questions and answers..."
                value={search}
                onChange={event => setSearch(event.target.value)}
              />
            </div>
            <div className="w-full sm:w-56">
              <Select
                aria-label="Filter managed FAQ category"
                placeholder="All categories"
                options={categoryOptions}
                value={categoryFilter}
                onChange={event => setCategoryFilter(event.target.value)}
              />
            </div>
          </div>
          <DataTable columns={faqColumns} data={filteredFaqs} loading={loading} />
        </>
      )}

      {tab === 'Categories' && <DataTable columns={catColumns} data={faqCategories} loading={loading} />}

      <ConfirmModal
        open={canManage && confirmModal.open}
        onClose={() => setConfirmModal({ open: false, id: null })}
        onConfirm={onConfirmDelete}
        title="Delete FAQ"
        message="Are you sure you want to delete this FAQ? This action cannot be undone."
        confirmLabel="Delete"
        loading={saving}
      />

      <Modal
        open={canManage && faqModalOpen}
        onClose={closeFaqModal}
        title={editFaqTarget ? 'Edit FAQ' : 'Add FAQ'}
        subtitle="Published FAQs are searchable in the Help Center."
        loading={saving}
        footer={
          <div className="flex justify-end gap-2.5">
            <Button type="button" variant="secondary" onClick={closeFaqModal} disabled={saving}>Cancel</Button>
            <Button type="button" onClick={faqForm.handleSubmit(onSubmitFaq)} loading={saving}>
              {editFaqTarget ? 'Update FAQ' : 'Create FAQ'}
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          <Input
            label="Question"
            required
            maxLength={255}
            error={faqForm.formState.errors.question?.message}
            {...faqForm.register('question', { required: 'Question is required' })}
          />
          <Select
            label="Category"
            placeholder="Select a category"
            options={categoryOptions}
            {...faqForm.register('categoryId')}
          />
          <div>
            <label className="mb-1.5 block text-[12.5px] font-medium text-[#334155]">
              Answer<span className="ml-0.5 text-[#DC2626]">*</span>
            </label>
            <textarea
              className="block w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-[13.5px] text-[#0F172A] transition-all duration-150 hover:border-[#94A3B8] focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/15"
              rows={4}
              maxLength={10000}
              {...faqForm.register('answer', { required: 'Answer is required' })}
            />
            {faqForm.formState.errors.answer && (
              <p className="mt-1 text-xs text-[#DC2626]">{faqForm.formState.errors.answer.message}</p>
            )}
          </div>
        </div>
      </Modal>

      <Modal
        open={canManage && catModalOpen}
        onClose={closeCatModal}
        title="Add FAQ Category"
        loading={saving}
        footer={
          <div className="flex justify-end gap-2.5">
            <Button type="button" variant="secondary" onClick={closeCatModal} disabled={saving}>Cancel</Button>
            <Button type="button" onClick={catForm.handleSubmit(onSubmitCat)} loading={saving}>Create</Button>
          </div>
        }
      >
        <div className="space-y-4">
          <Input
            label="Title"
            required
            error={catForm.formState.errors.title?.message}
            {...catForm.register('title', { required: 'Title is required' })}
          />
          <div>
            <label className="mb-1.5 block text-[12.5px] font-medium text-[#334155]">Description</label>
            <textarea
              className="block w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-[13.5px] text-[#0F172A] transition-all duration-150 hover:border-[#94A3B8] focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/15"
              rows={2}
              {...catForm.register('description')}
            />
          </div>
        </div>
      </Modal>
    </div>
  )
}
