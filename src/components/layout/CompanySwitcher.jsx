import { useCallback, useEffect, useMemo, useState } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { Menu, MenuButton, MenuItems, MenuItem } from '@headlessui/react'
import {
  Building2, ChevronDown, Search, Check, LayoutGrid, Loader2, X,
} from 'lucide-react'
import toast from 'react-hot-toast'
import {
  fetchAllCompaniesForScope, validateCompanyScope,
  selectPlatformCompanies, selectScopeValidating,
} from '../../features/platform/platformSlice'
import { setSelectedCompany, setEnterpriseBranchFilter } from '../../features/auth/authSlice'
import useAuth from '../../hooks/useAuth'

// Company-type → badge styling (clean White & Enterprise Blue palette)
const TYPE_META = {
  HEAD_OFFICE: { label: 'Head Office', chip: 'bg-[#EFF6FF] text-[#1D4ED8] ring-[#BFDBFE]' },
  BRANCH:      { label: 'Branch',      chip: 'bg-[#F1F5F9] text-[#334155] ring-[#CBD5E1]' },
  UNKNOWN:     { label: 'Company',     chip: 'bg-[#F8FAFC] text-[#64748B] ring-[#E2E8F0]' },
}

function initials(name = '') {
  return name.trim().charAt(0).toUpperCase() || '?'
}

export default function CompanySwitcher() {
  const dispatch = useDispatch()
  const { isPlatformAdmin, isSuperAdmin, isAccountManager, user } = useAuth()
  const companies = useSelector(selectPlatformCompanies)
  const selectedCompanyId = useSelector(s => s.auth.selectedCompanyId)
  const scopeValidating = useSelector(selectScopeValidating)
  const [search, setSearch] = useState('')
  const [selectedLogoLoadError, setSelectedLogoLoadError] = useState(false)
  const canViewAllAssignedCompanies = isPlatformAdmin() || isSuperAdmin() || isAccountManager()

  useEffect(() => {
    dispatch(fetchAllCompaniesForScope())
  }, [dispatch])

  const selectedCompany = useMemo(
    () => companies.find(c => String(c.id) === String(selectedCompanyId)),
    [companies, selectedCompanyId]
  )
  useEffect(() => { setSelectedLogoLoadError(false) }, [selectedCompany?.logoUrl])

  const { headOffices, branches } = useMemo(() => {
    const q = search.trim().toLowerCase()
    const matches = (c) => !q || (c.name?.toLowerCase().includes(q))
    const filtered = companies.filter(matches)
    return {
      headOffices: filtered.filter(c => c.type !== 'BRANCH'),
      branches:    filtered.filter(c => c.type === 'BRANCH'),
    }
  }, [companies, search])

  const hasAny = headOffices.length > 0 || branches.length > 0

  const handleSelect = useCallback(async (companyId, close) => {
    if (companyId) {
      try {
        const result = await dispatch(validateCompanyScope(companyId)).unwrap()
        if (!result.valid) {
          toast.error(`Access denied for ${result.companyName || 'this company'}`)
          close()
          return
        }
      } catch {
        toast.error('Could not validate company access. Try again.')
        close()
        return
      }
    }
    dispatch(setSelectedCompany(companyId))
    dispatch(setEnterpriseBranchFilter(null))
    close()
    setSearch('')
    toast.success(companyId
      ? `Switched to ${companies.find(c => String(c.id) === String(companyId))?.name || 'company'}`
      : 'Showing all companies')
    window.location.reload()
  }, [companies, dispatch])

  return (
    <Menu as="div" className="relative">
      {({ open }) => (
        <>
          <MenuButton
            aria-label="Switch company"
            disabled={scopeValidating}
            className="flex h-9 items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white pl-2.5 pr-2 text-[13px] font-medium text-[#334155] transition-all duration-150 hover:border-[#93C5FD] hover:bg-[#F8FAFC] disabled:cursor-not-allowed disabled:opacity-60 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]/25"
          >
            {scopeValidating
              ? <Loader2 className="h-4 w-4 animate-spin text-[#2563EB]" strokeWidth={2} />
              : (selectedCompany?.logoUrl && !selectedLogoLoadError
                  ? <img src={selectedCompany.logoUrl} alt="" className="h-4 w-4 rounded object-cover" onError={() => setSelectedLogoLoadError(true)} />
                  : <Building2 className="h-4 w-4 text-[#2563EB]" strokeWidth={1.75} />)
            }
            <span
              title={selectedCompany?.name || (canViewAllAssignedCompanies ? 'All Companies' : user?.companyName || 'Select Company')}
              className="hidden max-w-[16rem] truncate sm:block"
            >
              {selectedCompany?.name || (canViewAllAssignedCompanies ? 'All Companies' : user?.companyName || 'Select Company')}
            </span>
            <ChevronDown className={`h-3.5 w-3.5 text-[#94A3B8] transition-transform duration-150 ${open ? 'rotate-180' : ''}`} strokeWidth={2} />
          </MenuButton>

          <MenuItems
            anchor="bottom end"
            className="ui-popover-in z-40 w-72 max-w-[calc(100dvw-1rem)] origin-top-right rounded-xl border border-[#E2E8F0] bg-white shadow-lg shadow-slate-900/8 focus:outline-none [--anchor-gap:6px]"
          >
            <div className="border-b border-[#F1F5F9] p-2">
              <div className="flex items-center gap-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1.5 focus-within:border-[#2563EB] focus-within:bg-white">
                <Search className="h-3.5 w-3.5 text-[#94A3B8]" strokeWidth={1.75} />
                <input
                  value={search}
                  onChange={e => setSearch(e.target.value)}
                  placeholder="Search companies..."
                  className="min-w-0 flex-1 bg-transparent text-[13px] text-[#0F172A] outline-none placeholder:text-[#94A3B8]"
                />
                {search && (
                  <button
                    type="button"
                    onClick={() => setSearch('')}
                    className="rounded p-0.5 text-[#94A3B8] hover:text-[#475569]"
                    aria-label="Clear search"
                  >
                    <X className="h-3.5 w-3.5" strokeWidth={2} />
                  </button>
                )}
              </div>
            </div>

            <div className="max-h-80 overflow-y-auto py-1">
              {canViewAllAssignedCompanies && (
                <MenuItem>
                  {({ active, close }) => (
                    <button
                      type="button"
                      onClick={() => handleSelect(null, close)}
                      className={`flex w-full items-center gap-2.5 px-3 py-2 text-[13.5px] transition-colors duration-150 ${active ? 'bg-[#EFF6FF]' : ''} ${!selectedCompanyId ? 'font-medium text-[#1D4ED8]' : 'text-[#334155]'}`}
                    >
                      <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#EFF6FF] text-[#2563EB] ring-1 ring-[#BFDBFE]">
                        <LayoutGrid className="h-4 w-4" strokeWidth={1.75} />
                      </span>
                      <span className="flex-1 text-left">All Companies</span>
                      {!selectedCompanyId && <Check className="h-4 w-4 text-[#2563EB]" strokeWidth={2} />}
                    </button>
                  )}
                </MenuItem>
              )}

              {!hasAny && (
                <p className="px-3 py-6 text-center text-[13px] text-[#94A3B8]">
                  {companies.length === 0 ? 'No companies available' : 'No companies match your search'}
                </p>
              )}

              {headOffices.length > 0 && <Group label="Head Offices" />}
              {headOffices.map(c => (
                <CompanyRow key={`ho-${c.id}`} company={c} selected={String(selectedCompanyId) === String(c.id)} onSelect={handleSelect} />
              ))}

              {branches.length > 0 && <Group label="Branches" />}
              {branches.map(c => (
                <CompanyRow key={`br-${c.id}`} company={c} selected={String(selectedCompanyId) === String(c.id)} onSelect={handleSelect} />
              ))}
            </div>
          </MenuItems>
        </>
      )}
    </Menu>
  )
}

function Group({ label }) {
  return (
    <div className="px-3 pb-1 pt-2.5 text-[10.5px] font-semibold uppercase tracking-[0.07em] text-[#94A3B8]">
      {label}
    </div>
  )
}

function CompanyRow({ company, selected, onSelect }) {
  const meta = TYPE_META[company.type] || TYPE_META.UNKNOWN
  const [logoLoadError, setLogoLoadError] = useState(false)
  return (
    <MenuItem>
      {({ active, close }) => (
        <button
          type="button"
          onClick={() => onSelect(company.id, close)}
          className={`flex w-full items-center gap-2.5 px-3 py-2 text-[13.5px] transition-colors duration-150 ${active ? 'bg-[#EFF6FF]' : ''} ${selected ? 'font-medium text-[#1D4ED8]' : 'text-[#334155]'}`}
        >
          {company.logoUrl && !logoLoadError
            ? <img src={company.logoUrl} alt="" className="h-7 w-7 flex-shrink-0 rounded-lg border border-[#E2E8F0] object-cover" onError={() => setLogoLoadError(true)} />
            : <span className="flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-lg bg-[#F1F5F9] text-xs font-semibold text-[#475569]">{initials(company.name)}</span>
          }
          <span className="min-w-0 flex-1 text-left">
            <span className="block truncate">{company.name}</span>
            <span className={`mt-0.5 inline-block rounded px-1.5 py-0.5 text-[10px] font-medium ring-1 ring-inset ${meta.chip}`}>{meta.label}</span>
          </span>
          {selected && <Check className="h-4 w-4 flex-shrink-0 text-[#2563EB]" strokeWidth={2} />}
        </button>
      )}
    </MenuItem>
  )
}
