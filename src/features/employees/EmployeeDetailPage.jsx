import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useParams, useNavigate, useSearchParams } from 'react-router-dom'
import { useDispatch, useSelector } from 'react-redux'
import { useForm } from 'react-hook-form'
import { toast } from 'react-hot-toast'
import {
  ArrowLeft,
  Mail,
  Phone,
  Building2,
  Landmark,
  UserCheck,
  CalendarDays,
  Pencil,
  Clock,
  Camera,
  AlertCircle,
} from 'lucide-react'
import { saveEmployeeWithPassword, showEmployeeNotice } from './employeeSave'
import api from '../../services/api'
import { API_BASE_URL } from '../../config/constants'
import Avatar from '../../components/common/Avatar'
import Badge from '../../components/common/Badge'
import Button from '../../components/common/Button'
import Modal from '../../components/common/Modal'
import Spinner from '../../components/common/Spinner'
import { formatStatus } from '../../utils/formatters'
import useAuth from '../../hooks/useAuth'
import { fetchAll as fetchAll_companies, fetchMyCompany, fetchBranches, selectAll as selectCompanies, selectBranches } from '../companies/companiesSlice'
import { fetchAll as fetchDepartments, selectAll as selectDepartments } from '../departments/departmentsSlice'
import { fetchJobPositions, selectJobPositions, fetchWorkTypes, selectWorkTypes, fetchShiftSchedules, selectShiftSchedules, fetchJobRoles, selectJobRoles } from '../base/baseExtrasSlice'
import { selectAll as selectEmployees } from './employeesSlice'
import EmployeeFormFields from './EmployeeFormFields'
import {PositionBadges} from './PositionAssignments'
import { adminResetPassword } from '../auth/authSlice'
import AboutTab from './profile-tabs/AboutTab'
import WorkInfoTab from './profile-tabs/WorkInfoTab'
import PayrollTab from './profile-tabs/PayrollTab'
import BankDetailsTab from './profile-tabs/BankDetailsTab'
import DocumentsTab from './profile-tabs/DocumentsTab'
import BonusPointsTab from './profile-tabs/BonusPointsTab'
import PermissionsTab from './profile-tabs/PermissionsTab'
import EncashmentConditionTab from './profile-tabs/EncashmentConditionTab'

const TABS = [
  { key: 'about',       label: 'About' },
  { key: 'work-info',   label: 'Work Info' },
  { key: 'payroll',     label: 'Payroll' },
  { key: 'bank',        label: 'Bank Details' },
  { key: 'documents',   label: 'Documents' },
  { key: 'bonus',       label: 'Bonus Points' },
  { key: 'permissions', label: 'Permissions', adminOnly: true },
  { key: 'encashment',  label: 'Encashment', hrOnly: true },
]

export default function EmployeeDetailPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const companyIdParam = searchParams.get('companyId')
  const dispatch = useDispatch()
  const { isPlatformAdmin, isEnterpriseAdmin, isBranchAdmin, isHRManager, user } = useAuth()

  const companies      = useSelector(selectCompanies)
  const allBranches    = useSelector(selectBranches)
  const departments    = useSelector(selectDepartments)
  const jobPositions   = useSelector(selectJobPositions)
  const jobRoles       = useSelector(selectJobRoles)
  const workTypes      = useSelector(selectWorkTypes)
  const shiftSchedules = useSelector(selectShiftSchedules)
  const employees      = useSelector(selectEmployees)

  const [profile, setProfile]     = useState(null)
  const [loading, setLoading]     = useState(true)
  const [activeTab, setActiveTab] = useState('about')
  const [modalOpen, setModalOpen] = useState(false)
  const [saveError, setSaveError] = useState('')
  const employeeSaveLock = useRef(false)
  const [uploading, setUploading] = useState(false)
  const photoInputRef = useRef(null)

  const isPlatAdmin = isPlatformAdmin()
  const isEntAdmin = isEnterpriseAdmin()
  const isBrAdmin = isBranchAdmin()
  const isHR = isHRManager()
  const canManage = isPlatAdmin || isEntAdmin || isBrAdmin || isHR

  const { register, control, setValue, handleSubmit, reset, resetField, formState: { errors, isSubmitting: savingEmployee } } = useForm()

  useEffect(() => {
    setLoading(true)
    const config = companyIdParam ? { headers: { 'X-Company-Id': companyIdParam } } : {}
    api.get(`/employees/${id}`, config)
      .then(res => setProfile(res.data))
      .catch(() => toast.error('Failed to load employee profile'))
      .finally(() => setLoading(false))
  }, [id, companyIdParam])

  useEffect(() => {
    if (isPlatAdmin) dispatch(fetchAll_companies({ page: 0, size: 100 }))
    dispatch(fetchDepartments({ page: 0, size: 100 }))
    dispatch(fetchJobPositions())
    dispatch(fetchJobRoles())
    dispatch(fetchWorkTypes())
    dispatch(fetchShiftSchedules())
    if (isEntAdmin && user?.companyId) {
      dispatch(fetchMyCompany(user.companyId)).then(() => dispatch(fetchBranches(user.companyId)))
    }
  }, [dispatch, isPlatAdmin, isEntAdmin, user?.companyId])

  useEffect(() => {
    if (!modalOpen || !profile) return
    setSaveError('')
    reset({
      firstName:                profile.firstName,
      lastName:                 profile.lastName,
      email:                    profile.email,
      phone:                    profile.phone,
      badgeId:                  profile.badgeId,
      gender:                   profile.gender,
      nationality:              profile.nationality,
      dateOfBirth:              profile.dateOfBirth,
      dateJoining:              profile.dateJoining,
      employeeType:             profile.employeeType,
      maritalStatus:            profile.maritalStatus,
      permanentAddress:         profile.permanentAddress,
      currentAddress:           profile.currentAddress,
      country:                  profile.country,
      state:                    profile.state,
      city:                     profile.city,
      zip:                      profile.zip,
      countryOfBirth:           profile.countryOfBirth,
      placeOfBirth:             profile.placeOfBirth,
      workEmail:                profile.workEmail,
      workPhone:                profile.workPhone,
      qualification:            profile.qualification,
      experience:               profile.experience,
      children:                 profile.children,
      emergencyContactName:     profile.emergencyContactName,
      emergencyContact:         profile.emergencyContact,
      emergencyContactRelation: profile.emergencyContactRelation,
      companyId:                profile.companyId,
      departmentId:             profile.departmentId,
      jobPositionId:            profile.jobPositionId,
      additionalPositionIds:    profile.additionalPositionIds || [],
      jobRoleId:                profile.jobRoleId,
      workTypeId:               profile.workTypeId,
      shiftId:                  profile.shiftId,
      reportingManagerId:       profile.reportingManagerId,
      isActive:                 String(profile.isActive ?? true),
    })
  }, [modalOpen, profile, reset])

  const branchesForEntAdmin = useMemo(() => (
    isEntAdmin && user?.companyId ? (allBranches[user.companyId] || []) : []
  ), [isEntAdmin, user?.companyId, allBranches])

  const companyOptions = useMemo(() => (
    isEntAdmin
      ? [
          ...companies.map(c => ({ value: c.id, label: `${c.name} [Head Office]` })),
          ...branchesForEntAdmin.map(b => ({ value: b.id, label: `${b.name} [Branch]` })),
        ]
      : companies.map(c => ({ value: c.id, label: `${c.name} [${c.companyType || c.type || 'Company'}]` }))
  ), [isEntAdmin, companies, branchesForEntAdmin])

  const departmentOptions = useMemo(() => departments.map(d => ({ value: d.id, label: d.name })), [departments])
  const jobPositionOptions = useMemo(() => jobPositions.map(p => ({ value: p.id, label: p.name })), [jobPositions])
  const jobRoleOptions = useMemo(() => jobRoles.map(r => ({ value: r.id, label: r.name })), [jobRoles])
  const workTypeOptions = useMemo(() => workTypes.map(w => ({ value: w.id, label: w.name })), [workTypes])
  const shiftOptions = useMemo(() => shiftSchedules.map(s => ({ value: s.id, label: s.name })), [shiftSchedules])
  const reportingManagerOptions = useMemo(
    () => employees.filter(e => e.id !== profile?.id).map(e => ({ value: e.id, label: e.fullName || e.firstName })),
    [employees, profile?.id]
  )

  const visibleTabs = useMemo(() => (
    TABS.filter(tab => {
      if (tab.adminOnly && !(isPlatAdmin || isEntAdmin)) return false
      if (tab.hrOnly && !(isPlatAdmin || isEntAdmin || isBrAdmin || isHR)) return false
      return true
    })
  ), [isPlatAdmin, isEntAdmin, isBrAdmin, isHR])

  const openEditModal = useCallback(() => {
    setSaveError('')
    setModalOpen(true)
  }, [])

  const closeEditModal = useCallback(() => {
    if (!employeeSaveLock.current) {
      setModalOpen(false)
      setSaveError('')
    }
  }, [])

  const onSubmit = useCallback(async (data) => {
    if (employeeSaveLock.current || !profile) return
    employeeSaveLock.current = true
    setSaveError('')
    const { password, ...employeeData } = data
    try {
      const payload = {
        ...employeeData,
        badgeId:            data.badgeId || profile.badgeId,
        companyId:          data.companyId          ? Number(data.companyId)          : profile.companyId,
        departmentId:       data.departmentId       ? Number(data.departmentId)       : undefined,
        jobPositionId:      data.jobPositionId      ? Number(data.jobPositionId)      : 0,
        additionalPositionIds: (data.additionalPositionIds || []).map(Number),
        jobRoleId:          data.jobRoleId          ? Number(data.jobRoleId)          : undefined,
        workTypeId:         data.workTypeId         ? Number(data.workTypeId)         : undefined,
        shiftId:            data.shiftId            ? Number(data.shiftId)            : undefined,
        reportingManagerId: data.reportingManagerId ? Number(data.reportingManagerId) : undefined,
        isActive:           data.isActive === 'true',
        gender:             data.gender        || undefined,
        maritalStatus:      data.maritalStatus || undefined,
        dateOfBirth:        data.dateOfBirth   || undefined,
        dateJoining:        data.dateJoining   || undefined,
        employeeType:       data.employeeType  || undefined,
        experience:         data.experience !== '' && data.experience != null ? Number(data.experience) : undefined,
        children:           data.children   !== '' && data.children   != null ? Number(data.children)   : undefined,
      }
      const companyId = profile.companyId || companyIdParam
      const config = companyId ? { headers: { 'X-Company-Id': companyId } } : {}
      const saved = await saveEmployeeWithPassword({
        saveProfile: async () => (await api.put(`/employees/${profile.id}`, payload, config)).data,
        resetPassword: (userId, newPassword) => dispatch(adminResetPassword({ userId, newPassword })).unwrap(),
        password,
        existingEmployee: profile,
      })
      resetField('password')
      setProfile(saved)
      setModalOpen(false)
      showEmployeeNotice(
        toast.success,
        password
          ? 'Employee saved and temporary password set. The employee must change it after signing in.'
          : 'Employee updated'
      )
    } catch (e) {
      setSaveError(typeof e === 'string' ? e : e?.response?.data?.message || e?.message || 'Could not save employee. Please try again.')
    } finally {
      employeeSaveLock.current = false
    }
  }, [profile, companyIdParam, dispatch, resetField])

  const onPhotoChange = useCallback(async (e) => {
    const file = e.target.files?.[0]
    if (!file || !profile) return
    setUploading(true)
    try {
      const form = new FormData()
      form.append('file', file)
      const photoCompanyId = profile.companyId || companyIdParam
      const res = await api.post(`/employees/${profile.id}/photo`, form, {
        headers: {
          'Content-Type': 'multipart/form-data',
          ...(photoCompanyId ? { 'X-Company-Id': photoCompanyId } : {}),
        },
      })
      setProfile(prev => ({ ...prev, photoPath: res.data?.photoPath ?? res.data }))
      toast.success('Photo updated')
    } catch {
      toast.error('Failed to upload photo')
    } finally {
      setUploading(false)
      e.target.value = ''
    }
  }, [profile, companyIdParam])

  const photoUrl = useMemo(() => (
    profile?.photoPath
      ? (profile.photoPath.startsWith('http')
          ? profile.photoPath
          : `${API_BASE_URL.replace('/api', '')}/media/${profile.photoPath.replace(/^\//, '')}`)
      : null
  ), [profile?.photoPath])

  if (loading) return <div className="flex justify-center py-20"><Spinner /></div>
  if (!profile) return <p className="p-6 text-[#64748B]">Employee not found.</p>

  const fullName = profile.fullName || `${profile.firstName || ''} ${profile.lastName || ''}`.trim()

  return (
    <div className="space-y-4">
      <button
        type="button"
        onClick={() => navigate(-1)}
        className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[#64748B] transition-colors hover:text-[#2563EB]"
      >
        <ArrowLeft className="h-4 w-4" strokeWidth={1.9} />
        <span>Back to Employees</span>
      </button>

      <div className="flex flex-col gap-5 lg:flex-row">
        {/* ── Left Profile Summary Card ── */}
        <div className="flex-shrink-0 lg:w-72">
          <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] lg:sticky lg:top-6">
            <div className="flex flex-col items-center text-center">
              <div
                className={`relative mb-3.5 ${canManage ? 'group cursor-pointer' : ''}`}
                onClick={() => canManage && photoInputRef.current?.click()}
              >
                {uploading ? (
                  <div className="flex h-24 w-24 items-center justify-center rounded-full bg-[#F1F5F9]">
                    <Spinner />
                  </div>
                ) : (
                  <Avatar
                    name={fullName}
                    src={photoUrl}
                    size="xl"
                    className="!h-24 !w-24 !text-2xl ring-4 ring-[#EFF6FF]"
                  />
                )}
                {canManage && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center rounded-full bg-slate-900/45 text-white opacity-0 transition-opacity group-hover:opacity-100">
                    <Camera className="h-4 w-4" strokeWidth={2} />
                    <span className="mt-0.5 text-[11px] font-medium">Change</span>
                  </div>
                )}
              </div>
              {canManage && (
                <input
                  ref={photoInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={onPhotoChange}
                />
              )}

              <h2 className="text-[16px] font-semibold leading-tight text-[#0F172A]">{fullName}</h2>
              {profile.badgeId && (
                <p className="mt-0.5 font-mono text-xs text-[#64748B]">{profile.badgeId}</p>
              )}
              <PositionBadges employee={profile}/>
              {profile.jobPositionName && (
                <p className="mt-0.5 text-[12.5px] font-medium text-[#2563EB]">{profile.jobPositionName}</p>
              )}

              <div className="mt-2.5 flex flex-wrap justify-center gap-1.5">
                <Badge
                  label={profile.isActive ? 'Active' : 'Inactive'}
                  variant={profile.isActive ? 'success' : 'danger'}
                />
                {profile.employeeType && (
                  <Badge label={formatStatus(profile.employeeType)} variant="secondary" dot={false} />
                )}
              </div>
            </div>

            <div className="my-4 border-t border-[#F1F5F9]" />

            {/* Clean Lucide Contact & Work Info */}
            <ul className="space-y-2.5 text-[12.5px] text-[#475569]">
              {profile.workEmail && (
                <li className="flex items-start gap-2.5">
                  <Mail className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#94A3B8]" strokeWidth={1.75} />
                  <span className="break-all">{profile.workEmail}</span>
                </li>
              )}
              {profile.email && profile.email !== profile.workEmail && (
                <li className="flex items-start gap-2.5">
                  <Mail className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#94A3B8]" strokeWidth={1.75} />
                  <span className="break-all">{profile.email}</span>
                </li>
              )}
              {profile.workPhone && (
                <li className="flex items-start gap-2.5">
                  <Phone className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#94A3B8]" strokeWidth={1.75} />
                  <span>{profile.workPhone}</span>
                </li>
              )}
              {profile.phone && profile.phone !== profile.workPhone && (
                <li className="flex items-start gap-2.5">
                  <Phone className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#94A3B8]" strokeWidth={1.75} />
                  <span>{profile.phone}</span>
                </li>
              )}
              {profile.departmentName && (
                <li className="flex items-start gap-2.5">
                  <Building2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#94A3B8]" strokeWidth={1.75} />
                  <span>{profile.departmentName}</span>
                </li>
              )}
              {profile.companyName && (
                <li className="flex items-start gap-2.5">
                  <Landmark className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#94A3B8]" strokeWidth={1.75} />
                  <span>{profile.companyName}</span>
                </li>
              )}
              {profile.reportingManagerName && (
                <li className="flex items-start gap-2.5">
                  <UserCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#94A3B8]" strokeWidth={1.75} />
                  <span>Reports to: <strong className="font-medium text-[#0F172A]">{profile.reportingManagerName}</strong></span>
                </li>
              )}
              {profile.dateJoining && (
                <li className="flex items-start gap-2.5">
                  <CalendarDays className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#94A3B8]" strokeWidth={1.75} />
                  <span>Joined: {profile.dateJoining}</span>
                </li>
              )}
            </ul>

            {isPlatAdmin && (
              <Button
                variant="secondary"
                className="mt-4 w-full"
                onClick={() => navigate(`/attendance/employee-history?employeeId=${profile.id}&companyId=${profile.companyId}`)}
              >
                <Clock className="h-4 w-4" strokeWidth={1.75} />
                <span>Attendance History</span>
              </Button>
            )}
            {canManage && (
              <>
                <div className="my-4 border-t border-[#F1F5F9]" />
                <Button className="w-full" onClick={openEditModal}>
                  <Pencil className="h-4 w-4" strokeWidth={1.85} />
                  <span>Edit Profile</span>
                </Button>
              </>
            )}
          </div>
        </div>

        {/* ── Right Tabbed Workspace ── */}
        <div className="min-w-0 flex-1">
          <div className="rounded-xl border border-[#E2E8F0] bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
            <div className="flex overflow-x-auto border-b border-[#E2E8F0] px-2">
              {visibleTabs.map(tab => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setActiveTab(tab.key)}
                  className={`-mb-px whitespace-nowrap border-b-2 px-4 py-3.5 text-[13.5px] font-medium transition-colors duration-150 ${
                    activeTab === tab.key
                      ? 'border-[#2563EB] text-[#2563EB]'
                      : 'border-transparent text-[#64748B] hover:text-[#0F172A]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="p-5 sm:p-6">
              {activeTab === 'about'       && <AboutTab profile={profile} />}
              {activeTab === 'work-info'   && <WorkInfoTab employeeId={profile.id} companyId={profile.companyId || companyIdParam} />}
              {activeTab === 'payroll'     && <PayrollTab employeeId={profile.id} companyId={profile.companyId || companyIdParam} />}
              {activeTab === 'bank'        && <BankDetailsTab employeeId={profile.id} companyId={profile.companyId || companyIdParam} />}
              {activeTab === 'documents'   && <DocumentsTab employeeId={profile.id} companyId={profile.companyId || companyIdParam} />}
              {activeTab === 'bonus'       && <BonusPointsTab employeeId={profile.id} companyId={profile.companyId || companyIdParam} />}
              {activeTab === 'permissions' && <PermissionsTab employeeId={profile.id} companyId={profile.companyId || companyIdParam} />}
              {activeTab === 'encashment'  && <EncashmentConditionTab employeeId={profile.id} companyId={profile.companyId || companyIdParam} />}
            </div>
          </div>
        </div>
      </div>

      {/* ── Edit Employee Slide-Over Drawer (auto-closes on API success) ── */}
      {canManage && (
        <Modal
          open={modalOpen}
          onClose={closeEditModal}
          variant="drawer"
          size="lg"
          loading={savingEmployee}
          title="Edit Employee"
          subtitle={fullName ? `Updating record for ${fullName}${profile.badgeId ? ` (${profile.badgeId})` : ''}` : undefined}
          footer={
            <div className="flex justify-end gap-2.5">
              <Button type="button" variant="secondary" disabled={savingEmployee} onClick={closeEditModal}>
                Cancel
              </Button>
              <Button type="button" loading={savingEmployee} disabled={savingEmployee} onClick={handleSubmit(onSubmit)}>
                {savingEmployee ? 'Saving changes...' : 'Save Changes'}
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
            isEdit={true}
            badgeId={profile?.badgeId}
            canSelectCompany={isPlatAdmin || isEntAdmin}
            companyOptions={companyOptions}
            departmentOptions={departmentOptions}
            jobPositionOptions={jobPositionOptions}
            jobRoleOptions={jobRoleOptions}
            workTypeOptions={workTypeOptions}
            shiftOptions={shiftOptions}
            reportingManagerOptions={reportingManagerOptions}
            photoPreview={photoUrl}
          />
        </Modal>
      )}
    </div>
  )
}
