import { useCallback, useEffect, useMemo } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { Menu, MenuButton, MenuItems, MenuItem } from '@headlessui/react'
import { Building2, ChevronDown, Check, LayoutGrid } from 'lucide-react'
import toast from 'react-hot-toast'
import {
  fetchMyCompany, fetchBranches,
  selectAll as selectCompanies, selectBranches,
} from '../../features/companies/companiesSlice'
import { setEnterpriseBranchFilter } from '../../features/auth/authSlice'
import useAuth from '../../hooks/useAuth'

function initials(name = '') {
  return name.trim().charAt(0).toUpperCase() || '?'
}

export default function BranchSwitcher() {
  const dispatch = useDispatch()
  const { user } = useAuth()
  const companies = useSelector(selectCompanies)
  const allBranches = useSelector(selectBranches)
  const enterpriseBranchFilter = useSelector(s => s.auth.enterpriseBranchFilter)

  useEffect(() => {
    if (user?.companyId) {
      dispatch(fetchMyCompany(user.companyId)).then(() => {
        dispatch(fetchBranches(user.companyId))
      })
    }
  }, [dispatch, user?.companyId])

  const headOffice = companies[0] || null
  const branches = user?.companyId ? (allBranches[user.companyId] || []) : []

  const branchOptions = useMemo(() => [
    ...(headOffice ? [{ id: headOffice.id, name: headOffice.name, type: 'HEAD_OFFICE' }] : []),
    ...branches.map(b => ({ id: b.id, name: b.name, type: 'BRANCH' })),
  ], [headOffice, branches])

  const handleSelect = useCallback((id, close) => {
    const chosen = branchOptions.find(o => String(o.id) === String(id))
    dispatch(setEnterpriseBranchFilter(id))
    close()
    toast.success(id ? `Switched to ${chosen?.name || 'branch'}` : 'Showing all branches')
    window.location.reload()
  }, [branchOptions, dispatch])

  const handleAll = useCallback((close) => {
    dispatch(setEnterpriseBranchFilter(null))
    close()
    toast.success('Showing all branches')
    window.location.reload()
  }, [dispatch])

  if (branchOptions.length === 0) return null

  const selected = branchOptions.find(o => String(o.id) === String(enterpriseBranchFilter))
  const displayName = selected?.name || 'All Branches'

  return (
    <Menu as="div" className="relative">
      {({ open }) => (
        <>
          <MenuButton
            aria-label="Switch branch"
            className="flex h-9 items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white pl-2.5 pr-2 text-[13px] font-medium text-[#334155] transition-all duration-150 hover:border-[#93C5FD] hover:bg-[#F8FAFC] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]/25"
          >
            <Building2 className="h-4 w-4 text-[#2563EB]" strokeWidth={1.75} />
            <span className="hidden max-w-[9rem] truncate sm:block">{displayName}</span>
            <ChevronDown className={`h-3.5 w-3.5 text-[#94A3B8] transition-transform duration-150 ${open ? 'rotate-180' : ''}`} strokeWidth={2} />
          </MenuButton>

          <MenuItems
            anchor="bottom end"
            className="ui-popover-in z-40 w-64 max-w-[calc(100dvw-1rem)] origin-top-right rounded-xl border border-[#E2E8F0] bg-white shadow-lg shadow-slate-900/8 focus:outline-none [--anchor-gap:6px]"
          >
            <div className="max-h-80 overflow-y-auto py-1">
              <MenuItem>
                {({ active, close }) => (
                  <button
                    type="button"
                    onClick={() => handleAll(close)}
                    className={`flex w-full items-center gap-2.5 px-3 py-2 text-[13.5px] transition-colors duration-150 ${active ? 'bg-[#EFF6FF]' : ''} ${!enterpriseBranchFilter ? 'font-medium text-[#1D4ED8]' : 'text-[#334155]'}`}
                  >
                    <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#EFF6FF] text-[#2563EB] ring-1 ring-[#BFDBFE]">
                      <LayoutGrid className="h-4 w-4" strokeWidth={1.75} />
                    </span>
                    <span className="flex-1 text-left">All Branches</span>
                    {!enterpriseBranchFilter && <Check className="h-4 w-4 text-[#2563EB]" strokeWidth={2} />}
                  </button>
                )}
              </MenuItem>

              {branchOptions.map(o => {
                const isSel = String(enterpriseBranchFilter) === String(o.id)
                const isHO = o.type === 'HEAD_OFFICE'
                return (
                  <MenuItem key={o.id}>
                    {({ active, close }) => (
                      <button
                        type="button"
                        onClick={() => handleSelect(o.id, close)}
                        className={`flex w-full items-center gap-2.5 px-3 py-2 text-[13.5px] transition-colors duration-150 ${active ? 'bg-[#EFF6FF]' : ''} ${isSel ? 'font-medium text-[#1D4ED8]' : 'text-[#334155]'}`}
                      >
                        <span className="flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-lg bg-[#F1F5F9] text-xs font-semibold text-[#475569]">{initials(o.name)}</span>
                        <span className="min-w-0 flex-1 text-left">
                          <span className="block truncate">{o.name}</span>
                          <span className={`mt-0.5 inline-block rounded px-1.5 py-0.5 text-[10px] font-medium ring-1 ring-inset ${isHO ? 'bg-[#EFF6FF] text-[#1D4ED8] ring-[#BFDBFE]' : 'bg-[#F1F5F9] text-[#334155] ring-[#CBD5E1]'}`}>
                            {isHO ? 'Head Office' : 'Branch'}
                          </span>
                        </span>
                        {isSel && <Check className="h-4 w-4 flex-shrink-0 text-[#2563EB]" strokeWidth={2} />}
                      </button>
                    )}
                  </MenuItem>
                )
              })}
            </div>
          </MenuItems>
        </>
      )}
    </Menu>
  )
}
