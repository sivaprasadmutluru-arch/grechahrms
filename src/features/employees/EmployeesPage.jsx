import { useEffect, useState, useMemo, useRef, useCallback, memo } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { useNavigate } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { toast } from 'react-hot-toast'
import {
  Users,
  UserCheck,
  UserMinus,
  Wifi,
  Building2,
  IdCard,
  Layers,
  Landmark,
  CalendarDays,
  Search,
  LayoutGrid,
  List,
  Plus,
  Download,
  Upload,
  Eye,
  Pencil,
  Archive,
  RotateCcw,
  Trash2,
  AlertCircle,
  UserX,
  ArrowUpRight,
} from 'lucide-react'
import { saveEmployeeWithPassword, showEmployeeNotice } from './employeeSave'
import { fetchAll, fetchAllGlobal, fetchAllAssigned, create, update, archiveEmployee, restoreEmployee, hardDelete, uploadPhoto, importEmployees, downloadImportTemplate, fetchOnlineStatus, selectAll, selectLoading, selectPagination, selectOnlineEmployeeIds } from './employeesSlice'
import { fetchLeavers, selectLeavers, selectLeaversPagination } from '../offboarding/offboardingSlice'
import BulkUpdateModal from './BulkUpdateModal'
import { fetchUserRoles, selectUserRoles } from '../roles/rolesSlice'
import { fetchAll as fetchAll_companies, fetchMyCompany, fetchBranches, selectAll as selectCompanies, selectBranches } from '../companies/companiesSlice'
import { fetchAllCompaniesForScope, selectPlatformCompanies } from '../platform/platformSlice'
import { adminResetPassword, setSelectedCompany } from '../auth/authSlice'
import { fetchAll as fetchDepartments, selectAll as selectDepartments } from '../departments/departmentsSlice'
import { fetchJobPositions, selectJobPositions, fetchWorkTypes, selectWorkTypes, fetchShiftSchedules, selectShiftSchedules, fetchJobRoles, selectJobRoles } from '../base/baseExtrasSlice'
import Button from '../../components/common/Button'
import DataTable from '../../components/common/DataTable'
import Badge from '../../components/common/Badge'
import Modal from '../../components/common/Modal'
import PageHeader from '../../components/common/PageHeader'
import Pagination from '../../components/common/Pagination'
import ConfirmModal from '../../components/common/ConfirmModal'
import Avatar from '../../components/common/Avatar'
import Spinner from '../../components/common/Spinner'
import useAuth from '../../hooks/useAuth'
import { API_BASE_URL } from '../../config/constants'
import { useActiveView } from '../../hooks/useViewPreferences'
import { formatDate } from '../../utils/formatters'
import EmployeeFormFields from './EmployeeFormFields'
import {PositionBadges} from './PositionAssignments'

const ROLE_OPTIONS_BY_LEVEL = {
  platform: [
    { value: 'ENTERPRISE_ADMIN', label: 'Enterprise Admin' },
    { value: 'BRANCH_ADMIN', label: 'Branch Admin' },
    { value: 'HR_MANAGER', label: 'HR Manager' },
    { value: 'ACCOUNTANT', label: 'Accountant' },
    { value: 'DEPARTMENT_MANAGER', label: 'Department Manager' },
    { value: 'TEAM_LEAD', label: 'Team Lead' },
    { value: 'EMPLOYEE', label: 'Employee' },
  ],
  enterprise: [
    { value: 'BRANCH_ADMIN', label: 'Branch Admin' },
    { value: 'HR_MANAGER', label: 'HR Manager' },
    { value: 'ACCOUNTANT', label: 'Accountant' },
    { value: 'DEPARTMENT_MANAGER', label: 'Department Manager' },
    { value: 'TEAM_LEAD', label: 'Team Lead' },
    { value: 'EMPLOYEE', label: 'Employee' },
  ],
  branch: [
    { value: 'DEPARTMENT_MANAGER', label: 'Department Manager' },
    { value: 'TEAM_LEAD', label: 'Team Lead' },
    { value: 'EMPLOYEE', label: 'Employee' },
  ],
}

const MetricCard = memo(function MetricCard({ label, value, icon: Icon, tone }) {
  return (
    <div className="flex min-w-0 items-center justify-between gap-3 rounded-xl border border-[#E2E8F0] bg-white px-4 py-3.5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-colors hover:border-[#CBD5E1]">
      <div className="min-w-0">
        <p className="truncate text-[12px] font-medium text-[#64748B]">{label}</p>
        <p className="mt-1 text-[22px] font-semibold leading-tight tracking-tight text-[#0F172A] tabular-nums">
          {value}
        </p>
      </div>
      <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ring-1 ${tone}`}>
        <Icon className="h-5 w-5" strokeWidth={1.75} />
      </div>
    </div>
  )
})

const EmployeeCard = memo(function EmployeeCard({
  employee,
  role,
  canManage,
  canHardDelete,
  archived,
  onView,
  onEdit,
  onDelete,
  onRestore,
  onHardDelete,
  isOnline,
}) {
  const fullName = employee.fullName || `${employee.firstName || ''} ${employee.lastName || ''}`.trim() || '—'
  const avatarSrc = employee.photoPath || undefined

  return (
    <div
      className="group flex cursor-pointer flex-col rounded-xl border border-[#E2E8F0] bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-all duration-200 hover:-translate-y-0.5 hover:border-[#93C5FD] hover:shadow-[0_6px_18px_rgba(37,99,235,0.08)]"
      onClick={() => onView(employee)}
    >
      <div className="flex flex-1 flex-col p-4 sm:p-5">
        {/* Header row */}
        <div className="mb-3.5 flex items-start justify-between gap-2">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <div className="relative shrink-0">
              <Avatar name={fullName} src={avatarSrc} size="lg" className="ring-2 ring-[#F1F5F9]" />
              <span
                className={`absolute bottom-0 right-0 h-3 w-3 rounded-full border-2 border-white ${isOnline ? 'bg-[#10B981]' : 'bg-[#CBD5E1]'}`}
                title={isOnline ? 'Online' : 'Offline'}
              />
            </div>
            <div className="min-w-0">
              <p className="truncate text-[14px] font-semibold leading-tight text-[#0F172A] transition-colors group-hover:text-[#2563EB]">
                {fullName}
              </p>
              <p className="mt-0.5 truncate text-xs text-[#64748B]">{employee.email || '—'}</p>
            </div>
          </div>
          <Badge label={employee.isActive ? 'Active' : 'Archived'} variant={employee.isActive ? 'success' : 'danger'} />
        </div>

        {/* Details grid */}
        {employee.jobPositionName && <p className="mb-1 text-xs font-semibold text-slate-700">{employee.jobPositionName}</p>}
        <PositionBadges employee={employee}/>
        <div className="mb-3.5 space-y-1.5 text-xs text-[#475569]">
          {employee.badgeId && (
            <div className="flex items-center gap-2">
              <IdCard className="h-3.5 w-3.5 shrink-0 text-[#94A3B8]" strokeWidth={1.75} />
              <span className="font-mono font-medium text-[#334155]">{employee.badgeId}</span>
            </div>
          )}
          {employee.departmentName && (
            <div className="flex items-center gap-2">
              <Layers className="h-3.5 w-3.5 shrink-0 text-[#94A3B8]" strokeWidth={1.75} />
              <span className="truncate">{employee.departmentName}</span>
            </div>
          )}
          {employee.organizationName && (
            <div className="flex items-center gap-2">
              <Building2 className="h-3.5 w-3.5 shrink-0 text-[#94A3B8]" strokeWidth={1.75} />
              <span className="truncate">{employee.organizationName}</span>
            </div>
          )}
          {employee.companyName && (
            <div className="flex items-center gap-2">
              <Landmark className="h-3.5 w-3.5 shrink-0 text-[#94A3B8]" strokeWidth={1.75} />
              <span className="truncate">{employee.companyName}</span>
            </div>
          )}
          {employee.dateJoining && (
            <div className="flex items-center gap-2">
              <CalendarDays className="h-3.5 w-3.5 shrink-0 text-[#94A3B8]" strokeWidth={1.75} />
              <span>Joined {formatDate(employee.dateJoining)}</span>
            </div>
          )}
          {employee.createdAt && (
            <div className="flex items-center gap-2 text-[11.5px] text-[#64748B]">
              <CalendarDays className="h-3.5 w-3.5 shrink-0 text-[#CBD5E1]" strokeWidth={1.75} />
              <span>Created {formatDate(employee.createdAt)}</span>
            </div>
          )}
        </div>

        {/* Tags row */}
        <div className="mb-4 mt-auto flex flex-wrap gap-1.5">
          {employee.employeeType && (
            <Badge label={employee.employeeType.replace(/_/g, ' ')} variant="primary" dot={false} />
          )}
          {role && (
            <Badge label={role.replace(/_/g, ' ')} variant="default" dot={false} />
          )}
        </div>

        {/* Actions */}
        {canManage && (
          <div className="flex gap-2 border-t border-[#F1F5F9] pt-3">
            {archived ? (
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); onRestore(employee) }}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#ECFDF5] py-1.5 text-xs font-medium text-[#047857] transition-colors hover:bg-[#D1FAE5]"
              >
                <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.85} />
                <span>Restore Employee</span>
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={(e) => { e.stopPropagation(); onEdit(employee) }}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#EFF6FF] py-1.5 text-xs font-medium text-[#1D4ED8] transition-colors hover:bg-[#DBEAFE]"
                >
                  <Pencil className="h-3.5 w-3.5" strokeWidth={1.85} />
                  <span>Edit</span>
                </button>
                <button
                  type="button"
                  onClick={(e) => { e.stopPropagation(); onDelete(employee) }}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#FFFBEB] py-1.5 text-xs font-medium text-[#B45309] transition-colors hover:bg-[#FEF3C7]"
                >
                  <Archive className="h-3.5 w-3.5" strokeWidth={1.85} />
                  <span>Archive</span>
                </button>
              </>
            )}
          </div>
        )}
        {canHardDelete && (
          <div className="pt-2">
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); onHardDelete(employee) }}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-[#FECACA] bg-white py-1.5 text-xs font-medium text-[#B91C1C] transition-colors hover:bg-[#FEF2F2]"
              title="Permanently delete — cannot be undone"
            >
              <Trash2 className="h-3.5 w-3.5" strokeWidth={1.85} />
              <span>Delete Permanently</span>
            </button>
          </div>
        )}
      </div>
    </div>
  )
})

const selectCls = 'h-[38px] rounded-lg border border-[#CBD5E1] bg-white px-3 text-[13px] text-[#334155] transition-colors hover:border-[#94A3B8] focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/15'

export default function EmployeesPage() {
  const dispatch = useDispatch()
  const navigate = useNavigate()
  const { isPlatformAdmin, isSuperAdmin, isAccountManager, isEnterpriseAdmin, isBranchAdmin, isCompanyAdmin, isHRManager, user } = useAuth()
  const employees = useSelector(selectAll)
  const loading = useSelector(selectLoading)
  const pagination = useSelector(selectPagination)
  const leavers = useSelector(selectLeavers)
  const leaversPagination = useSelector(selectLeaversPagination)
  const [activeTab, setActiveTab] = useState('employees')
  const companies = useSelector(selectCompanies)
  const scopedCompanies = useSelector(selectPlatformCompanies)
  const allBranches = useSelector(selectBranches)
  const departments = useSelector(selectDepartments)
  const jobPositions = useSelector(selectJobPositions)
  const jobRoles = useSelector(selectJobRoles)
  const workTypes = useSelector(selectWorkTypes)
  const shiftSchedules = useSelector(selectShiftSchedules)
  const userRoles = useSelector(selectUserRoles)

  const roleByEmail = useMemo(() => {
    const map = {}
    userRoles.forEach(ur => { if (ur.email && ur.roleName) map[ur.email] = ur.roleName })
    return map
  }, [userRoles])

  const authSelectedCompanyId = useSelector(s => s.auth.selectedCompanyId)
  const onlineEmployeeIds = useSelector(selectOnlineEmployeeIds)

  const [modalOpen, setModalOpen] = useState(false)
  const [saveError, setSaveError] = useState('')
  const employeeSaveLock = useRef(false)
  const [editing, setEditing] = useState(null)
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [hardDeleteTarget, setHardDeleteTarget] = useState(null)
  const [actionLoading, setActionLoading] = useState(false)
  const [photoFile, setPhotoFile] = useState(null)
  const [photoPreview, setPhotoPreview] = useState(null)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [viewMode, setViewMode] = useActiveView('grid')
  const [selectedCompanyId, setSelectedCompanyId] = useState(
    authSelectedCompanyId ? Number(authSelectedCompanyId) : null
  )
  const [selectedRows, setSelectedRows] = useState([])
  const [showBulkUpdate, setShowBulkUpdate] = useState(false)
  const [pageSize, setPageSize] = useState(20)
  const [importFailures, setImportFailures] = useState(null)
  const importEmployeesRef = useRef()

  useEffect(() => {
    setSelectedCompanyId(authSelectedCompanyId ? Number(authSelectedCompanyId) : null)
  }, [authSelectedCompanyId])

  const { register, control, setValue, handleSubmit, reset, resetField, formState: { errors, isSubmitting: savingEmployee } } = useForm()

  const isPlatAdmin = isPlatformAdmin()
  const isSupAdmin = isSuperAdmin()
  const isAcctMgr = isAccountManager()
  const isEntAdmin = isEnterpriseAdmin()
  const isBrAdmin = isBranchAdmin()
  const isCompAdmin = isCompanyAdmin()
  const isHR = isHRManager()

  const canManage = isPlatAdmin || isEntAdmin || isBrAdmin
  const canImportOdoo = isPlatAdmin || isCompAdmin || isBrAdmin || isHR

  const assignableRoles = useMemo(() => (
    isPlatAdmin
      ? ROLE_OPTIONS_BY_LEVEL.platform
      : isEntAdmin
        ? ROLE_OPTIONS_BY_LEVEL.enterprise
        : ROLE_OPTIONS_BY_LEVEL.branch
  ), [isPlatAdmin, isEntAdmin])

  const subtitle = isPlatAdmin
    ? 'All employees across all organizations'
    : isEntAdmin
      ? 'All employees across your head office and branches'
      : 'Employees in your branch'

  useEffect(() => {
    if (isPlatAdmin) {
      dispatch(fetchAll_companies({ page: 0, size: 100 }))
      const initCompanyId = authSelectedCompanyId ? Number(authSelectedCompanyId) : null
      if (initCompanyId) {
        dispatch(fetchAll({ page: 0, size: pageSize, sort: 'id,desc', companyIdOverride: initCompanyId }))
      } else {
        dispatch(fetchAllGlobal({ page: 0, size: pageSize, sort: 'id,desc' }))
      }
    } else if (isSupAdmin && !authSelectedCompanyId) {
      dispatch(fetchAllAssigned({ page: 0, size: pageSize, sort: 'id,desc' }))
    } else if (isSupAdmin && authSelectedCompanyId) {
      dispatch(fetchAll({ page: 0, size: pageSize, sort: 'id,desc', companyIdOverride: Number(authSelectedCompanyId) }))
    } else {
      dispatch(fetchAll({ page: 0, size: pageSize, sort: 'id,desc' }))
    }
    dispatch(fetchUserRoles())
    if (isPlatAdmin || isSupAdmin || isAcctMgr) {
      dispatch(fetchAllCompaniesForScope())
    }
    dispatch(fetchDepartments({ page: 0, size: 100 }))
    dispatch(fetchJobPositions())
    dispatch(fetchJobRoles())
    dispatch(fetchWorkTypes())
    dispatch(fetchShiftSchedules())
    const activeCompanyId = authSelectedCompanyId ? Number(authSelectedCompanyId) : user?.companyId
    if (isEntAdmin && activeCompanyId) {
      dispatch(fetchMyCompany(activeCompanyId)).then(() => {
        dispatch(fetchBranches(activeCompanyId))
      })
    }
    if (isPlatAdmin) {
      dispatch(fetchOnlineStatus(authSelectedCompanyId ? Number(authSelectedCompanyId) : null))
    } else if (user?.companyId) {
      dispatch(fetchOnlineStatus(user.companyId))
    }
  }, [dispatch, authSelectedCompanyId]) // eslint-disable-line react-hooks/exhaustive-deps

  const loadLeavers = useCallback((page = 0, size = pageSize) => {
    dispatch(fetchLeavers({ page, size, ...(selectedCompanyId ? { companyId: selectedCompanyId } : user?.companyId ? { companyId: user.companyId } : {}) }))
  }, [dispatch, pageSize, selectedCompanyId, user?.companyId])

  const load = useCallback((page, size = pageSize) => {
    const archived = activeTab === 'archived'
    if (isPlatAdmin && !selectedCompanyId) {
      dispatch(fetchAllGlobal({ page, size, sort: 'id,desc', archived }))
    } else if (isPlatAdmin && selectedCompanyId) {
      dispatch(fetchAll({ page, size, sort: 'id,desc', archived, companyIdOverride: selectedCompanyId }))
    } else if (isSupAdmin && !selectedCompanyId) {
      dispatch(fetchAllAssigned({ page, size, sort: 'id,desc', archived }))
    } else if (isSupAdmin && selectedCompanyId) {
      dispatch(fetchAll({ page, size, sort: 'id,desc', archived, companyIdOverride: selectedCompanyId }))
    } else {
      dispatch(fetchAll({ page, size, sort: 'id,desc', archived, ...(selectedCompanyId ? { filterByCompanyId: selectedCompanyId } : {}) }))
    }
  }, [activeTab, dispatch, isPlatAdmin, isSupAdmin, pageSize, selectedCompanyId])

  useEffect(() => {
    if (activeTab === 'leavers') loadLeavers(0)
    else load(0)
  }, [activeTab, selectedCompanyId]) // eslint-disable-line react-hooks/exhaustive-deps

  const openCreate = useCallback(() => {
    setEditing(null)
    setPhotoFile(null)
    setPhotoPreview(null)
    setSaveError('')
    setModalOpen(true)
  }, [])

  const openEdit = useCallback((row) => {
    setEditing(row)
    setPhotoFile(null)
    setPhotoPreview(row.photoPath ? `${API_BASE_URL.replace('/api', '')}/media/${row.photoPath}` : null)
    setSaveError('')
    setModalOpen(true)
  }, [])

  const closeModal = useCallback(() => {
    if (!employeeSaveLock.current) {
      setModalOpen(false)
      setPhotoFile(null)
      setPhotoPreview(null)
      setSaveError('')
    }
  }, [])

  const handlePhotoChange = useCallback((file) => {
    setPhotoFile(file)
    setPhotoPreview(file ? URL.createObjectURL(file) : null)
  }, [])

  const handleViewEmployee = useCallback((e) => {
    navigate(`/employees/${e.id}${e.companyId ? `?companyId=${e.companyId}` : ''}`)
  }, [navigate])

  useEffect(() => {
    if (!modalOpen) return
    setSaveError('')
    if (editing) {
      reset({
        firstName: editing.firstName,
        lastName: editing.lastName,
        email: editing.email,
        phone: editing.phone,
        badgeId: editing.badgeId,
        gender: editing.gender,
        dateOfBirth: editing.dateOfBirth,
        dateJoining: editing.dateJoining,
        employeeType: editing.employeeType,
        companyId: editing.companyId,
        departmentId: editing.departmentId,
        nationality: editing.nationality,
        maritalStatus: editing.maritalStatus,
        permanentAddress: editing.permanentAddress,
        currentAddress: editing.currentAddress,
        country: editing.country,
        state: editing.state,
        city: editing.city,
        zip: editing.zip,
        workEmail: editing.workEmail,
        workPhone: editing.workPhone,
        qualification: editing.qualification,
        experience: editing.experience,
        children: editing.children,
        emergencyContactName: editing.emergencyContactName,
        emergencyContact: editing.emergencyContact,
        emergencyContactRelation: editing.emergencyContactRelation,
        jobPositionId: editing.jobPositionId,
        additionalPositionIds: editing.additionalPositionIds || [],
        jobRoleId: editing.jobRoleId,
        workTypeId: editing.workTypeId,
        shiftId: editing.shiftId,
        reportingManagerId: editing.reportingManagerId,
        countryOfBirth: editing.countryOfBirth,
        placeOfBirth: editing.placeOfBirth,
        isActive: String(editing.isActive ?? true),
      })
    } else {
      const canPickCompany = isPlatAdmin || isEntAdmin
      reset({ companyId: canPickCompany ? (selectedCompanyId || '') : (user?.companyId || ''), isActive: 'true' })
    }
  }, [modalOpen, editing, selectedCompanyId, user?.companyId, isPlatAdmin, isEntAdmin, reset])

  const onSubmit = useCallback(async (data) => {
    if (employeeSaveLock.current) return
    employeeSaveLock.current = true
    setSaveError('')
    const { password, ...rest } = data
    const payload = {
      ...rest,
      companyId: data.companyId ? Number(data.companyId) : (user?.companyId ? Number(user.companyId) : undefined),
      departmentId: data.departmentId ? Number(data.departmentId) : undefined,
      jobPositionId: data.jobPositionId ? Number(data.jobPositionId) : 0,
      additionalPositionIds: (data.additionalPositionIds || []).map(Number),
      jobRoleId: data.jobRoleId ? Number(data.jobRoleId) : undefined,
      workTypeId: data.workTypeId ? Number(data.workTypeId) : undefined,
      shiftId: data.shiftId ? Number(data.shiftId) : undefined,
      reportingManagerId: data.reportingManagerId ? Number(data.reportingManagerId) : undefined,
      isActive: data.isActive === 'true',
      role: data.role || undefined,
      accessScope: data.accessScope || undefined,
      dateOfBirth: data.dateOfBirth || undefined,
      dateJoining: data.dateJoining || undefined,
      gender: data.gender || undefined,
      maritalStatus: data.maritalStatus || undefined,
      employeeType: data.employeeType || undefined,
      experience: data.experience !== '' && data.experience != null ? Number(data.experience) : undefined,
      children: data.children !== '' && data.children != null ? Number(data.children) : undefined,
      basicPay: data.basicPay !== '' && data.basicPay != null ? Number(data.basicPay) : undefined,
      housingAllowance: data.housingAllowance !== '' && data.housingAllowance != null ? Number(data.housingAllowance) : undefined,
      transportAllowance: data.transportAllowance !== '' && data.transportAllowance != null ? Number(data.transportAllowance) : undefined,
      otherAllowance: data.otherAllowance !== '' && data.otherAllowance != null ? Number(data.otherAllowance) : undefined,
      totalSalary: data.totalSalary !== '' && data.totalSalary != null ? Number(data.totalSalary) : undefined,
      salaryPerHour: data.salaryPerHour !== '' && data.salaryPerHour != null ? Number(data.salaryPerHour) : undefined,
      wageType: data.wageType || undefined,
      contractEndDate: data.contractEndDate || undefined,
    }
    try {
      const saved = await saveEmployeeWithPassword({
        saveProfile: () => dispatch(editing ? update({ id: editing.id, data: payload }) : create(payload)).unwrap(),
        resetPassword: (userId, newPassword) => dispatch(adminResetPassword({ userId, newPassword })).unwrap(),
        password,
        existingEmployee: editing,
      })
      const savedId = saved?.id || editing?.id
      resetField('password')
      if (photoFile && savedId) {
        try {
          await dispatch(uploadPhoto({ id: savedId, file: photoFile })).unwrap()
        } catch {
          showEmployeeNotice(toast.error, 'Employee saved but photo upload failed')
        }
      }
      setModalOpen(false)
      setPhotoFile(null)
      setPhotoPreview(null)
      load(0)
      showEmployeeNotice(
        toast.success,
        password
          ? 'Employee saved and temporary password set. The employee must change it after signing in.'
          : editing
            ? 'Employee updated'
            : 'Employee created'
      )
    } catch (e) {
      setSaveError(typeof e === 'string' ? e : e?.message || 'Could not save employee. Please try again.')
    } finally {
      employeeSaveLock.current = false
    }
  }, [dispatch, editing, load, photoFile, resetField, user?.companyId])

  const handleDelete = useCallback(async () => {
    if (!deleteTarget || actionLoading) return
    setActionLoading(true)
    try {
      await dispatch(archiveEmployee({ id: deleteTarget.id, companyId: deleteTarget.companyId })).unwrap()
      toast.success('Employee archived')
      setDeleteTarget(null)
      load(0)
    } catch (e) {
      toast.error(e || 'Error')
    } finally {
      setActionLoading(false)
    }
  }, [actionLoading, deleteTarget, dispatch, load])

  const handleRestore = useCallback(async (employee) => {
    try {
      await dispatch(restoreEmployee({ id: employee.id, companyId: employee.companyId })).unwrap()
      toast.success('Employee restored')
      load(0)
    } catch (e) {
      toast.error(e || 'Error')
    }
  }, [dispatch, load])

  const handleHardDelete = useCallback(async () => {
    if (!hardDeleteTarget || actionLoading) return
    setActionLoading(true)
    try {
      await dispatch(hardDelete({ id: hardDeleteTarget.id, companyId: hardDeleteTarget.companyId })).unwrap()
      toast.success('Employee permanently deleted')
      setHardDeleteTarget(null)
      load(0)
    } catch (e) {
      toast.error(e || 'Error')
    } finally {
      setActionLoading(false)
    }
  }, [actionLoading, dispatch, hardDeleteTarget, load])

  const onlineSet = useMemo(() => new Set(onlineEmployeeIds), [onlineEmployeeIds])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return employees.filter(e => {
      const matchesSearch = !q ||
        `${e.fullName} ${e.email} ${e.badgeId} ${e.companyName} ${e.departmentName} ${e.organizationName || ''}`
          .toLowerCase()
          .includes(q)
      const isOnline = onlineSet.has(e.id)
      const matchesStatus = statusFilter === 'all' ||
        (statusFilter === 'online' && isOnline) ||
        (statusFilter === 'offline' && !isOnline)
      return matchesSearch && matchesStatus
    })
  }, [employees, onlineSet, search, statusFilter])

  const { activeCount, inactiveCount, onlineCount } = useMemo(() => ({
    activeCount: employees.filter(e => e.isActive).length,
    inactiveCount: employees.filter(e => !e.isActive).length,
    onlineCount: employees.filter(e => onlineSet.has(e.id)).length,
  }), [employees, onlineSet])

  const columns = useMemo(() => [
    {
      id: 'select',
      header: () => (
        <input
          type="checkbox"
          className="rounded border-[#CBD5E1] text-[#2563EB] focus:ring-[#2563EB]"
          checked={filtered.length > 0 && filtered.every(e => selectedRows.includes(e.id))}
          onChange={e => setSelectedRows(e.target.checked ? filtered.map(emp => emp.id) : [])}
        />
      ),
      cell: ({ row }) => (
        <input
          type="checkbox"
          className="rounded border-[#CBD5E1] text-[#2563EB] focus:ring-[#2563EB]"
          checked={selectedRows.includes(row.original.id)}
          onChange={e => {
            e.stopPropagation()
            setSelectedRows(prev =>
              e.target.checked ? [...prev, row.original.id] : prev.filter(id => id !== row.original.id)
            )
          }}
          onClick={e => e.stopPropagation()}
        />
      ),
    },
    {
      id: 'name',
      header: 'Employee',
      cell: ({ row }) => (
        <div className="flex items-center gap-3">
          <Avatar
            name={row.original.fullName || row.original.firstName}
            src={row.original.photoPath || undefined}
            size="sm"
          />
          <div>
            <p className="text-[13.5px] font-medium text-[#0F172A]">{row.original.fullName || '—'}</p>
            <p className="text-xs text-[#64748B]">{row.original.email || '—'}</p>
          </div>
        </div>
      ),
    },
    {
      accessorKey: 'badgeId',
      header: 'Employee ID',
      cell: ({ getValue }) => <span className="font-mono text-xs text-[#475569]">{getValue() || '—'}</span>,
    },
    ...(isPlatAdmin ? [{ accessorKey: 'organizationName', header: 'Organization', cell: ({ getValue }) => getValue() || '—' }] : []),
    { accessorKey: 'companyName', header: 'Branch / Company' },
    { accessorKey: 'departmentName', header: 'Department' },
    {
      accessorKey: 'employeeType',
      header: 'Type',
      cell: ({ getValue }) => <Badge label={getValue()?.replace(/_/g, ' ') || '—'} variant="secondary" dot={false} />,
    },
    {
      id: 'role',
      header: 'Role',
      cell: ({ row }) => {
        const role = roleByEmail[row.original.email]
        return role ? <Badge label={role.replace(/_/g, ' ')} variant="primary" dot={false} /> : <span className="text-xs text-[#94A3B8]">—</span>
      },
    },
    { accessorKey: 'dateJoining', header: 'Joined', cell: ({ getValue }) => formatDate(getValue()) },
    { accessorKey: 'createdAt', header: 'Created', cell: ({ getValue }) => <span className="text-xs text-[#64748B] tabular-nums">{formatDate(getValue())}</span> },
    {
      id: 'status',
      header: 'Status',
      cell: ({ row }) => <Badge label={row.original.isActive ? 'Active' : 'Inactive'} variant={row.original.isActive ? 'success' : 'danger'} />,
    },
    {
      id: 'online',
      header: 'Online',
      cell: ({ row }) => {
        const isOnline = onlineSet.has(row.original.id)
        return (
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#475569]">
            <span className={`h-2 w-2 rounded-full ${isOnline ? 'bg-[#10B981]' : 'bg-[#CBD5E1]'}`} />
            {isOnline ? 'Online' : 'Offline'}
          </span>
        )
      },
    },
    {
      id: 'actions',
      header: 'Actions',
      cell: ({ row }) => (
        <div className="flex items-center gap-1">
          <button
            type="button"
            title="View profile"
            aria-label="View profile"
            onClick={() => handleViewEmployee(row.original)}
            className="grid size-8 place-items-center rounded-full text-[#475569] transition-colors hover:bg-[#EFF6FF] hover:text-[#2563EB]"
          >
            <Eye className="h-4 w-4" strokeWidth={1.75} />
          </button>
          {canManage && (
            activeTab === 'archived' ? (
              <button
                type="button"
                title="Restore employee"
                aria-label="Restore employee"
                onClick={() => handleRestore(row.original)}
                className="grid size-8 place-items-center rounded-full text-[#047857] transition-colors hover:bg-[#ECFDF5]"
              >
                <RotateCcw className="h-4 w-4" strokeWidth={1.75} />
              </button>
            ) : (
              <>
                <button
                  type="button"
                  title="Edit employee"
                  aria-label="Edit employee"
                  onClick={() => openEdit(row.original)}
                  className="grid size-8 place-items-center rounded-full text-[#475569] transition-colors hover:bg-[#EFF6FF] hover:text-[#2563EB]"
                >
                  <Pencil className="h-4 w-4" strokeWidth={1.75} />
                </button>
                <button
                  type="button"
                  title="Archive employee"
                  aria-label="Archive employee"
                  onClick={() => setDeleteTarget(row.original)}
                  className="grid size-8 place-items-center rounded-full text-[#475569] transition-colors hover:bg-[#FFFBEB] hover:text-[#B45309]"
                >
                  <Archive className="h-4 w-4" strokeWidth={1.75} />
                </button>
              </>
            )
          )}
          {isPlatAdmin && (
            <button
              type="button"
              title="Permanently delete — cannot be undone"
              aria-label="Delete permanently"
              onClick={() => setHardDeleteTarget(row.original)}
              className="grid size-8 place-items-center rounded-full text-[#475569] transition-colors hover:bg-[#FEF2F2] hover:text-[#DC2626]"
            >
              <Trash2 className="h-4 w-4" strokeWidth={1.75} />
            </button>
          )}
        </div>
      ),
    },
  ], [activeTab, canManage, filtered, handleRestore, handleViewEmployee, isPlatAdmin, onlineSet, openEdit, roleByEmail, selectedRows])

  const leaverColumns = useMemo(() => [
    { id: 'name', header: 'Employee', cell: ({ row }) => row.original.employee?.fullName || `${row.original.employee?.firstName || ''} ${row.original.employee?.lastName || ''}`.trim() || '—' },
    { id: 'email', header: 'Email', cell: ({ row }) => row.original.employee?.email || '—' },
    { accessorKey: 'exitDate', header: 'Last Working Date', cell: ({ getValue }) => formatDate(getValue()) },
    { accessorKey: 'reasonOfLeaving', header: 'Reason', cell: ({ getValue }) => getValue() || '—' },
    { accessorKey: 'retentionPeriodMonths', header: 'Retention', cell: ({ getValue }) => getValue() ? `${getValue()} month${getValue() > 1 ? 's' : ''}` : '—' },
    { accessorKey: 'retentionExpiresAt', header: 'Retention Expires', cell: ({ getValue }) => getValue() ? formatDate(getValue()) : '—' },
    { accessorKey: 'employeeDeactivatedAt', header: 'Deactivated On', cell: ({ getValue }) => getValue() ? new Date(getValue()).toLocaleString() : '—' },
  ], [])

  const enterpriseRootCompanyId = selectedCompanyId || (authSelectedCompanyId ? Number(authSelectedCompanyId) : null) || user?.companyId
  const branchesForEntAdmin = useMemo(() => (
    isEntAdmin && enterpriseRootCompanyId ? (allBranches[enterpriseRootCompanyId] || []) : []
  ), [allBranches, enterpriseRootCompanyId, isEntAdmin])

  const assignableCompanies = useMemo(() => (
    (isPlatAdmin || isSupAdmin || isAcctMgr) && scopedCompanies.length ? scopedCompanies : companies
  ), [companies, isAcctMgr, isPlatAdmin, isSupAdmin, scopedCompanies])

  const companyOptions = useMemo(() => (
    isEntAdmin
      ? [
          ...assignableCompanies.map(c => ({ value: c.id, label: `${c.name} [${c.type === 'BRANCH' ? 'Branch' : 'Head Office'}]` })),
          ...branchesForEntAdmin
            .filter(branch => !assignableCompanies.some(company => Number(company.id) === Number(branch.id)))
            .map(b => ({ value: b.id, label: `${b.name} [Branch]` })),
        ]
      : assignableCompanies.map(c => ({ value: c.id, label: `${c.name} [${c.companyType || c.type || 'Company'}]` }))
  ), [assignableCompanies, branchesForEntAdmin, isEntAdmin])

  const importTargetCompanyId = selectedCompanyId || user?.companyId || null

  const departmentOptions = useMemo(() => departments.map(d => ({ value: d.id, label: d.name })), [departments])
  const jobPositionOptions = useMemo(() => jobPositions.map(p => ({ value: p.id, label: p.name })), [jobPositions])
  const jobRoleOptions = useMemo(() => jobRoles.map(r => ({ value: r.id, label: r.name })), [jobRoles])
  const workTypeOptions = useMemo(() => workTypes.map(w => ({ value: w.id, label: w.name })), [workTypes])
  const shiftOptions = useMemo(() => shiftSchedules.map(s => ({ value: s.id, label: s.name })), [shiftSchedules])
  const reportingManagerOptions = useMemo(
    () => employees.filter(e => e.id !== editing?.id).map(e => ({ value: e.id, label: e.fullName || e.firstName })),
    [employees, editing?.id]
  )

  return (
    <div className="space-y-5">
      <PageHeader
        icon={Users}
        title="Employees"
        subtitle={subtitle}
        actions={
          <>
            {canManage && (
              <>
                {selectedRows.length > 0 && (
                  <Button variant="soft" size="sm" onClick={() => setShowBulkUpdate(true)}>
                    Bulk Update ({selectedRows.length})
                  </Button>
                )}
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={!importTargetCompanyId}
                  title={!importTargetCompanyId ? 'Select an organization above first' : undefined}
                  onClick={() => dispatch(downloadImportTemplate(importTargetCompanyId))}
                >
                  <Download className="h-3.5 w-3.5" strokeWidth={1.85} />
                  <span>Template</span>
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={!importTargetCompanyId}
                  title={!importTargetCompanyId ? 'Select an organization above first' : undefined}
                  onClick={() => importEmployeesRef.current?.click()}
                >
                  <Upload className="h-3.5 w-3.5" strokeWidth={1.85} />
                  <span>Import</span>
                </Button>
                {canImportOdoo && (
                  <Button variant="secondary" size="sm" onClick={() => navigate('/employees/odoo-migration')}>
                    <span>Odoo Migration</span>
                    <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={1.85} />
                  </Button>
                )}
                <input
                  ref={importEmployeesRef}
                  type="file"
                  accept=".xlsx"
                  className="hidden"
                  onChange={async e => {
                    const f = e.target.files[0]
                    if (!f) return
                    e.target.value = ''
                    if (!importTargetCompanyId) {
                      toast.error('Select an organization before importing employees')
                      return
                    }
                    const res = await dispatch(importEmployees({ companyId: importTargetCompanyId, file: f }))
                    if (res.error) {
                      toast.error(res.payload)
                    } else {
                      const { successCount, failureCount, failures } = res.payload
                      toast.success(`Imported ${successCount} employee(s)${failureCount > 0 ? `, ${failureCount} failed` : ''}`)
                      if (failureCount > 0) setImportFailures(failures || [])
                      dispatch(fetchAll({ page: 0, size: pageSize }))
                    }
                  }}
                />
                <Button onClick={openCreate}>
                  <Plus className="h-4 w-4" strokeWidth={2.1} />
                  <span>New Employee</span>
                </Button>
              </>
            )}
            {!canManage && canImportOdoo && (
              <Button variant="secondary" size="sm" onClick={() => navigate('/employees/odoo-migration')}>
                Odoo Migration
              </Button>
            )}
          </>
        }
      />

      {/* Tabs */}
      <div className="flex flex-wrap gap-1 border-b border-[#E2E8F0]">
        {[
          { id: 'employees', label: 'Employees' },
          { id: 'archived', label: 'Archived Employees' },
          { id: 'leavers', label: 'Leavers' },
        ].map(t => (
          <button
            key={t.id}
            type="button"
            onClick={() => setActiveTab(t.id)}
            className={`-mb-px border-b-2 px-4 py-2.5 text-[13.5px] font-medium transition-colors duration-150 ${
              activeTab === t.id
                ? 'border-[#2563EB] text-[#2563EB]'
                : 'border-transparent text-[#64748B] hover:text-[#0F172A]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {activeTab === 'leavers' ? (
        <div className="space-y-4">
          <DataTable columns={leaverColumns} data={leavers} loading={loading} />
          <Pagination
            page={leaversPagination.page}
            totalPages={Math.ceil(leaversPagination.total / pageSize)}
            onPageChange={loadLeavers}
          />
        </div>
      ) : (
        <>
          {/* Clean Lucide Metric Cards */}
          <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 xl:grid-cols-5">
            <MetricCard label="Total Employees" value={pagination.total || employees.length} icon={Users} tone="bg-[#EFF6FF] text-[#2563EB] ring-[#DBEAFE]" />
            <MetricCard label="Active" value={activeCount} icon={UserCheck} tone="bg-[#ECFDF5] text-[#047857] ring-[#A7F3D0]" />
            <MetricCard label="Inactive" value={inactiveCount} icon={UserMinus} tone="bg-[#FEF2F2] text-[#B91C1C] ring-[#FECACA]" />
            <MetricCard label="Online Now" value={onlineCount} icon={Wifi} tone="bg-[#F0F9FF] text-[#0369A1] ring-[#BAE6FD]" />
            <MetricCard label="Departments" value={departments.length} icon={Building2} tone="bg-[#F1F5F9] text-[#334155] ring-[#E2E8F0]" />
          </div>

          {/* Toolbar */}
          <div className="rounded-xl border border-[#E2E8F0] bg-white p-3.5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="relative w-full min-w-0 sm:w-auto sm:flex-[1_1_14rem]">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#94A3B8]" strokeWidth={1.75} />
                <input
                  type="text"
                  placeholder="Search name, email, employee ID..."
                  value={search}
                  onChange={e => setSearch(e.target.value)}
                  className="h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white pl-9 pr-4 text-[13.5px] text-[#0F172A] placeholder:text-[#94A3B8] transition-all duration-150 hover:border-[#94A3B8] focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/15"
                />
              </div>

              <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)} className={selectCls}>
                <option value="all">All Status</option>
                <option value="online">Online</option>
                <option value="offline">Offline</option>
              </select>

              {isPlatAdmin && companies.length > 0 && (
                <select
                  value={selectedCompanyId || ''}
                  onChange={e => {
                    const id = e.target.value ? Number(e.target.value) : null
                    setSelectedCompanyId(id)
                    dispatch(setSelectedCompany(id))
                    if (id) {
                      dispatch(fetchAll({ page: 0, size: pageSize, companyIdOverride: id }))
                      dispatch(fetchOnlineStatus(id))
                    } else {
                      dispatch(fetchAllGlobal({ page: 0, size: pageSize }))
                      dispatch(fetchOnlineStatus(null))
                    }
                  }}
                  className={selectCls}
                >
                  <option value="">All organizations</option>
                  {companies.map(c => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              )}

              {isEntAdmin && (companies.length > 0 || branchesForEntAdmin.length > 0) && (
                <select
                  value={selectedCompanyId || ''}
                  onChange={e => {
                    const id = e.target.value ? Number(e.target.value) : null
                    setSelectedCompanyId(id)
                    if (isSupAdmin) {
                      dispatch(id
                        ? fetchAll({ page: 0, size: pageSize, companyIdOverride: id })
                        : fetchAllAssigned({ page: 0, size: pageSize, sort: 'id,desc' }))
                    } else {
                      dispatch(fetchAll({ page: 0, size: pageSize, ...(id ? { filterByCompanyId: id } : {}) }))
                    }
                  }}
                  className={selectCls}
                >
                  <option value="">All branches</option>
                  {companies.map(c => (
                    <option key={c.id} value={c.id}>{c.name} [Head Office]</option>
                  ))}
                  {branchesForEntAdmin.map(b => (
                    <option key={b.id} value={b.id}>{b.name} [Branch]</option>
                  ))}
                </select>
              )}

              <select
                value={pageSize}
                onChange={e => {
                  const size = Number(e.target.value)
                  setPageSize(size)
                  load(0, size)
                }}
                className={selectCls}
              >
                <option value={20}>20 / page</option>
                <option value={50}>50 / page</option>
                <option value={100}>100 / page</option>
              </select>

              <div className="ml-auto flex items-center gap-0.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-0.5">
                <button
                  type="button"
                  onClick={() => setViewMode('grid')}
                  className={`grid size-8 place-items-center rounded-md transition-all duration-150 ${
                    viewMode === 'grid' ? 'bg-white text-[#2563EB] shadow-2xs' : 'text-[#64748B] hover:text-[#0F172A]'
                  }`}
                  title="Card view"
                  aria-label="Card view"
                >
                  <LayoutGrid className="h-4 w-4" strokeWidth={1.85} />
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('list')}
                  className={`grid size-8 place-items-center rounded-md transition-all duration-150 ${
                    viewMode === 'list' ? 'bg-white text-[#2563EB] shadow-2xs' : 'text-[#64748B] hover:text-[#0F172A]'
                  }`}
                  title="List view"
                  aria-label="List view"
                >
                  <List className="h-4 w-4" strokeWidth={1.85} />
                </button>
              </div>
            </div>
          </div>

          {/* Content */}
          {loading ? (
            <div className="flex items-center justify-center py-24">
              <Spinner />
            </div>
          ) : filtered.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-xl border border-[#E2E8F0] bg-white py-20 text-center">
              <div className="mb-3.5 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#EFF6FF] text-[#2563EB] ring-1 ring-[#DBEAFE]">
                <UserX className="h-6 w-6" strokeWidth={1.75} />
              </div>
              <p className="text-[15px] font-semibold text-[#0F172A]">No employees found</p>
              <p className="mt-1 text-[13px] text-[#64748B]">Try adjusting your search or status filters.</p>
            </div>
          ) : viewMode === 'grid' ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {filtered.map((emp, idx) => (
                <EmployeeCard
                  key={`${emp.companyId ?? 'x'}-${emp.id ?? idx}-${idx}`}
                  employee={emp}
                  role={roleByEmail[emp.email]}
                  canManage={canManage}
                  canHardDelete={isPlatAdmin}
                  archived={activeTab === 'archived'}
                  isOnline={onlineSet.has(emp.id)}
                  onView={handleViewEmployee}
                  onEdit={openEdit}
                  onDelete={setDeleteTarget}
                  onRestore={handleRestore}
                  onHardDelete={setHardDeleteTarget}
                />
              ))}
            </div>
          ) : (
            <DataTable columns={columns} data={filtered} loading={false} />
          )}

          <Pagination
            page={pagination.page}
            totalPages={Math.ceil(pagination.total / pageSize)}
            onPageChange={load}
          />
        </>
      )}

      {/* Create / Edit Employee Slide-Over Drawer (auto-closes on API success) */}
      <Modal
        open={modalOpen}
        onClose={closeModal}
        variant="drawer"
        size="lg"
        loading={savingEmployee}
        title={editing ? 'Edit Employee' : 'New Employee'}
        subtitle={
          editing
            ? `Editing ${editing.fullName || editing.firstName || 'employee'}${editing.badgeId ? ` (${editing.badgeId})` : ''}`
            : 'Fill in the employee profile, employment details, and access settings.'
        }
        footer={
          <div className="flex justify-end gap-2.5">
            <Button type="button" variant="secondary" disabled={savingEmployee} onClick={closeModal}>
              Cancel
            </Button>
            <Button type="button" loading={savingEmployee} disabled={savingEmployee} onClick={handleSubmit(onSubmit)}>
              {savingEmployee ? 'Saving...' : editing ? 'Save Changes' : 'Create Employee'}
            </Button>
          </div>
        }
      >
        {saveError && (
          <div role="alert" className="mb-4 flex items-start gap-2 rounded-lg border border-[#FECACA] bg-[#FEF2F2] p-3 text-[13px] text-[#B91C1C]">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={2} />
            <span>{saveError}</span>
          </div>
        )}
        <EmployeeFormFields
          register={register}
          control={control}
          setValue={setValue}
          errors={errors}
          isEdit={!!editing}
          badgeId={editing?.badgeId}
          canSelectCompany={isPlatAdmin || isEntAdmin}
          assignableRoles={assignableRoles}
          companyOptions={companyOptions}
          departmentOptions={departmentOptions}
          jobPositionOptions={jobPositionOptions}
          jobRoleOptions={jobRoleOptions}
          workTypeOptions={workTypeOptions}
          shiftOptions={shiftOptions}
          reportingManagerOptions={reportingManagerOptions}
          photoPreview={photoPreview}
          onPhotoChange={handlePhotoChange}
        />
      </Modal>

      <ConfirmModal
        open={!!deleteTarget}
        onClose={() => !actionLoading && setDeleteTarget(null)}
        onConfirm={handleDelete}
        loading={actionLoading}
        title="Archive Employee"
        message={`Archive "${deleteTarget?.fullName}"? Their login will be disabled, but all HR records will be retained and the employee can be restored later.`}
        confirmLabel="Archive"
      />

      <ConfirmModal
        open={!!hardDeleteTarget}
        onClose={() => !actionLoading && setHardDeleteTarget(null)}
        onConfirm={handleHardDelete}
        loading={actionLoading}
        title="Delete Employee Permanently"
        message={`Permanently delete "${hardDeleteTarget?.fullName}"? This removes the employee and ALL related records (attendance, payroll, leave, documents, etc.) forever. This cannot be undone.`}
        confirmLabel="Delete Permanently"
      />

      {showBulkUpdate && (
        <BulkUpdateModal
          employeeIds={selectedRows}
          onClose={() => setShowBulkUpdate(false)}
          onSuccess={() => { setSelectedRows([]); load(pagination.page) }}
        />
      )}

      <Modal
        open={!!importFailures?.length}
        onClose={() => setImportFailures(null)}
        title="Import Failures"
        subtitle="Review the rows that could not be imported."
        footer={<div className="flex justify-end"><Button variant="secondary" onClick={() => setImportFailures(null)}>Close</Button></div>}
      >
        <div className="max-h-96 space-y-2 overflow-y-auto">
          {importFailures?.map((f, i) => (
            <div key={i} className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-2.5 text-[13px]">
              <span className="font-semibold text-[#0F172A]">Row {f.row}</span>
              {f.email && <span className="text-[#64748B]"> ({f.email})</span>}
              <p className="mt-0.5 text-[#DC2626]">{f.reason}</p>
            </div>
          ))}
        </div>
      </Modal>
    </div>
  )
}
