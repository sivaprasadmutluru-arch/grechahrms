import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'
import { Dialog, DialogPanel, DialogTitle } from '@headlessui/react'
import { Search, User, LayoutGrid, X } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { useSelector } from 'react-redux'
import useAuth from '../../hooks/useAuth'
import api from '../../services/api'
import { getVisibleNavSections } from './Sidebar'
import { selectPlatformCompanies } from '../../features/platform/platformSlice'
import { employeeSearchResults, normalizeSearch, recentPages, searchPages } from '../../utils/globalSearch'

const closedModules = { payslips: false, loans: false, reimbursements: false }
const employeeDetailRoles = ['PLATFORM_SUPER_ADMIN', 'SUPER_ADMIN', 'ENTERPRISE_ADMIN', 'BRANCH_ADMIN', 'HR_MANAGER']

export default function GlobalSearch() {
  const auth = useAuth()
  const navigate = useNavigate()
  const baseId = useId()
  const input = useRef(null)
  const companyId = auth.effectiveCompanyId
  const scopeKey = `${auth.user?.id || auth.user?.userId}:${companyId || ''}:${auth.roles.join(',')}`
  const companies = useSelector(selectPlatformCompanies)
  const localCompanies = useSelector(s => s.companies?.data || [])
  const companyName = useMemo(() => (
    [...companies, ...localCompanies].find(c => String(c.id) === String(companyId))?.name
    || (String(companyId) === String(auth.user?.companyId) ? auth.user?.companyName : '')
    || 'Selected organisation'
  ), [companies, localCompanies, companyId, auth.user?.companyId, auth.user?.companyName])

  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const [visibility, setVisibility] = useState(null)
  const [people, setPeople] = useState(null)
  const [category, setCategory] = useState('all')
  const [history, setHistory] = useState([])

  const historyKey = `grecha.search.pages.v1:${scopeKey}`
  const term = normalizeSearch(query)
  const requestKey = `${scopeKey}:${term}`
  const headers = useMemo(
    () => (companyId ? { 'X-Company-Id': String(companyId), 'X-Filter-Company-Id': String(companyId) } : {}),
    [companyId]
  )
  const sections = useMemo(
    () => getVisibleNavSections(auth, visibility?.key === scopeKey ? visibility.value : closedModules),
    [auth, visibility, scopeKey]
  )
  const recent = useMemo(() => recentPages(sections, history), [sections, history])
  const matchedPages = useMemo(() => searchPages(sections, term), [sections, term])
  const pages = useMemo(() => (
    category === 'employees'
      ? []
      : term
        ? matchedPages
        : [...recent, ...matchedPages.filter(page => !recent.some(row => row.to === page.to))].slice(0, 7)
  ), [category, term, matchedPages, recent])

  const canSearchPeople = useMemo(() => (
    auth.roles.some(role => employeeDetailRoles.includes(role))
    && sections.some(section => section.items.some(item => item.to === '/employees' || item.children?.some(child => child.to === '/employees')))
  ), [auth.roles, sections])

  const currentPeople = people?.key === requestKey ? people : null
  const employees = useMemo(
    () => (category !== 'pages' && canSearchPeople ? employeeSearchResults(currentPeople?.rows, companyId) : []),
    [category, canSearchPeople, currentPeople?.rows, companyId]
  )
  const results = useMemo(() => [...pages, ...employees], [pages, employees])
  const selected = Math.min(active, Math.max(0, results.length - 1))
  const searching = open && category !== 'pages' && canSearchPeople && companyId && term.length >= 2 && term.length <= 80 && (!currentPeople || currentPeople.loading)

  useEffect(() => {
    function shortcut(event) {
      if ((event.ctrlKey || event.metaKey) && !event.altKey && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setOpen(value => !value)
      }
    }
    window.addEventListener('keydown', shortcut)
    return () => window.removeEventListener('keydown', shortcut)
  }, [])

  useEffect(() => {
    setOpen(false)
    setQuery('')
    setPeople(null)
    setVisibility(null)
    setCategory('all')
  }, [scopeKey])

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(historyKey) || '[]')
      setHistory(Array.isArray(saved) ? saved.filter(route => typeof route === 'string').slice(0, 5) : [])
    } catch {
      setHistory([])
    }
  }, [historyKey])

  useEffect(() => {
    document.getElementById(`${baseId}-${selected}`)?.scrollIntoView({ block: 'nearest' })
  }, [baseId, selected, query, category])

  useEffect(() => {
    if (!open || !companyId) { setVisibility(null); return }
    const abort = new AbortController()
    let live = true
    api.get('/settings/module-visibility', { params: { companyId }, headers, signal: abort.signal })
      .then(({ data }) => { if (live) setVisibility({ key: scopeKey, value: data }) })
      .catch(() => { if (live) setVisibility({ key: scopeKey, value: closedModules }) })
    return () => { live = false; abort.abort() }
  }, [open, scopeKey, companyId, headers])

  useEffect(() => {
    if (!open || category === 'pages' || !canSearchPeople || !companyId || term.length < 2 || term.length > 80) return
    const abort = new AbortController()
    let live = true
    const timer = setTimeout(() => {
      setPeople({ key: requestKey, loading: true, rows: [] })
      api.get('/employees/search', { params: { companyId, q: term }, headers, signal: abort.signal })
        .then(({ data }) => { if (live) setPeople({ key: requestKey, rows: data, loading: false }) })
        .catch(error => {
          if (live) {
            setPeople({
              key: requestKey,
              rows: [],
              loading: false,
              error: error.response?.status === 403
                ? 'You do not have permission to search employees in this organisation.'
                : 'Employee search is unavailable. Please try again.',
            })
          }
        })
    }, 250)
    return () => { live = false; clearTimeout(timer); abort.abort() }
  }, [open, requestKey, canSearchPeople, category, companyId, term, headers])

  const close = useCallback(() => {
    setOpen(false)
    setQuery('')
    setPeople(null)
    setActive(0)
  }, [])

  const choose = useCallback((result) => {
    if (result.type === 'page') {
      const next = [result.to, ...history.filter(route => route !== result.to)].slice(0, 5)
      setHistory(next)
      try { localStorage.setItem(historyKey, JSON.stringify(next)) } catch { /* Storage can be disabled. */ }
    }
    close()
    navigate(result.to)
  }, [history, historyKey, close, navigate])

  const clearHistory = useCallback(() => {
    setHistory([])
    try { localStorage.removeItem(historyKey) } catch { /* Optional local history. */ }
  }, [historyKey])

  const filter = useCallback((value) => {
    setCategory(value)
    setActive(0)
    input.current?.focus()
  }, [])

  const keys = useCallback((event) => {
    if (event.key === 'ArrowDown') { event.preventDefault(); setActive(value => (value + 1) % Math.max(1, results.length)) }
    if (event.key === 'ArrowUp') { event.preventDefault(); setActive(value => (value - 1 + results.length) % Math.max(1, results.length)) }
    if (event.key === 'Enter' && results[selected]) { event.preventDefault(); choose(results[selected]) }
  }, [results, selected, choose])

  const renderOption = (result, index) => {
    const Icon = result.type === 'employee' ? User : LayoutGrid
    const isSelected = selected === index
    return (
      <button
        type="button"
        role="option"
        aria-selected={isSelected}
        id={`${baseId}-${index}`}
        tabIndex={-1}
        key={`${result.type}:${result.id}`}
        onMouseMove={() => setActive(index)}
        onClick={() => choose(result)}
        className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left transition-colors duration-150 ${
          isSelected ? 'bg-[#EFF6FF] text-[#1E3A8A]' : 'text-[#0F172A] hover:bg-[#F8FAFC]'
        }`}
      >
        <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${isSelected ? 'bg-[#DBEAFE] text-[#2563EB]' : 'bg-[#F1F5F9] text-[#64748B]'}`}>
          <Icon className="h-4 w-4" strokeWidth={1.75} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[13.5px] font-medium">{result.label}</span>
          <span className="block truncate text-xs text-[#64748B]">{result.description}</span>
        </span>
      </button>
    )
  }

  return (
    <>
      <button
        type="button"
        aria-label="Global search"
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
        title="Search pages and employees (Ctrl+K)"
        className="flex h-9 shrink-0 items-center gap-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 text-[13px] text-[#64748B] transition-all duration-150 hover:border-[#93C5FD] hover:bg-white hover:text-[#334155] xl:w-60"
      >
        <Search className="h-4 w-4 shrink-0 text-[#94A3B8]" strokeWidth={1.75} />
        <span className="hidden xl:inline">Search...</span>
        <kbd className="ml-auto hidden rounded border border-[#E2E8F0] bg-white px-1.5 py-0.5 text-[10px] font-medium text-[#64748B] xl:inline">
          Ctrl K
        </kbd>
      </button>

      <Dialog open={open} onClose={close} initialFocus={input} className="relative z-[80]">
        <div className="ui-backdrop-in fixed inset-0 bg-slate-900/45 backdrop-blur-[2px]" aria-hidden="true" />
        <div className="fixed inset-0 overflow-y-auto p-3 pt-[8vh] sm:p-6 sm:pt-[12vh]">
          <DialogPanel className="ui-modal-in mx-auto w-full max-w-2xl overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-2xl shadow-slate-900/15">
            <DialogTitle className="sr-only">Search pages and employees</DialogTitle>
            <div className="flex items-center gap-3 border-b border-[#E2E8F0] px-4 py-3.5">
              <Search className="h-4 w-4 shrink-0 text-[#2563EB]" strokeWidth={2} />
              <input
                ref={input}
                autoComplete="off"
                type="text"
                inputMode="search"
                role="combobox"
                aria-label="Search pages and employees"
                aria-expanded="true"
                aria-controls={`${baseId}-results`}
                aria-autocomplete="list"
                aria-activedescendant={results.length ? `${baseId}-${selected}` : undefined}
                maxLength={80}
                value={query}
                onKeyDown={keys}
                onChange={event => { setQuery(event.target.value); setActive(0) }}
                placeholder={category === 'employees' ? 'Search employee name or employee code...' : 'Search pages, employee names or codes...'}
                className="min-w-0 flex-1 border-0 bg-transparent text-[15px] text-[#0F172A] outline-none placeholder:text-[#94A3B8]"
              />
              {!!query && (
                <button
                  type="button"
                  aria-label="Clear search"
                  onClick={() => { setQuery(''); setActive(0); input.current?.focus() }}
                  className="rounded-md px-2 py-1 text-xs font-medium text-[#2563EB] transition-colors hover:bg-[#EFF6FF]"
                >
                  Clear
                </button>
              )}
              <button
                type="button"
                aria-label="Close search"
                onClick={close}
                className="rounded-lg p-1.5 text-[#64748B] transition-colors hover:bg-[#F1F5F9] hover:text-[#0F172A]"
              >
                <X className="h-4 w-4" strokeWidth={2} />
              </button>
            </div>

            <p className="border-b border-[#F1F5F9] bg-[#F8FAFC] px-4 py-2 text-xs text-[#64748B]">
              {companyId ? companyName : 'Select an organisation to search employees'} · Results follow your access permissions
            </p>

            <div className="flex items-center gap-2 border-b border-[#F1F5F9] px-4 py-2.5" role="group" aria-label="Search category">
              {[['all', 'All'], ['pages', 'Pages'], ...(canSearchPeople ? [['employees', 'Employees']] : [])].map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={category === value}
                  onClick={() => filter(value)}
                  className={`rounded-full px-3 py-1 text-xs font-medium transition-colors duration-150 ${
                    category === value
                      ? 'bg-[#2563EB] text-white'
                      : 'bg-[#F1F5F9] text-[#475569] hover:bg-[#E2E8F0]'
                  }`}
                >
                  {label}
                </button>
              ))}
              {!term && !!recent.length && category !== 'employees' && (
                <button
                  type="button"
                  onClick={clearHistory}
                  className="ml-auto text-xs font-medium text-[#64748B] transition-colors hover:text-[#2563EB]"
                >
                  Clear recent
                </button>
              )}
            </div>

            <div id={`${baseId}-results`} role="listbox" aria-label="Search results" className="max-h-[55vh] overflow-y-auto p-2">
              {!!pages.length && (
                <>
                  <p role="presentation" className="px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.07em] text-[#94A3B8]">
                    {!term ? 'Recent & suggested pages' : 'Pages'}
                  </p>
                  {pages.map(renderOption)}
                </>
              )}
              {!!employees.length && (
                <>
                  <p role="presentation" className="px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.07em] text-[#94A3B8]">
                    Employees
                  </p>
                  {employees.map((row, index) => renderOption(row, pages.length + index))}
                </>
              )}
            </div>

            <div role="status" aria-live="polite" className="px-5 pb-3 text-[13px] text-[#64748B]">
              {searching
                ? 'Searching employees...'
                : (category !== 'pages' && currentPeople?.error)
                  || (!results.length && term
                    ? 'No matches. Try a page name, employee name or employee code.'
                    : canSearchPeople && companyId && category !== 'pages' && term.length < 2
                      ? 'Type at least 2 characters to search employees.'
                      : '')}
            </div>

            <p className="border-t border-[#F1F5F9] bg-[#F8FAFC] px-5 py-2.5 text-xs text-[#94A3B8]">
              ↑ ↓ to select · Enter to open · Esc to close
            </p>
          </DialogPanel>
        </div>
      </Dialog>
    </>
  )
}
