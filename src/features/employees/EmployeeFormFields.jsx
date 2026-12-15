import { memo, useCallback, useMemo, useRef } from 'react'
import { Camera, KeyRound, User, Briefcase, MapPin, PhoneCall, CreditCard } from 'lucide-react'
import Input from '../../components/common/Input'
import Select from '../../components/common/Select'
import PositionAssignments from './PositionAssignments'

const EMPLOYEE_TYPES = [
  { value: 'FULL_TIME', label: 'Full Time' },
  { value: 'PART_TIME', label: 'Part Time' },
  { value: 'CONTRACT',  label: 'Contract' },
  { value: 'INTERN',    label: 'Intern' },
]

const GENDERS = [
  { value: 'MALE',   label: 'Male' },
  { value: 'FEMALE', label: 'Female' },
  { value: 'OTHER',  label: 'Other' },
]

const MARITAL_STATUSES = [
  { value: 'SINGLE',   label: 'Single' },
  { value: 'MARRIED',  label: 'Married' },
  { value: 'DIVORCED', label: 'Divorced' },
  { value: 'WIDOWED',  label: 'Widowed' },
]

const STATUS_OPTIONS = [
  { value: 'true',  label: 'Active' },
  { value: 'false', label: 'Inactive' },
]

const ACCESS_SCOPE_OPTIONS = [
  { value: 'SELF',        label: 'Self (own records only)' },
  { value: 'DEPARTMENT',  label: 'Department' },
  { value: 'BRANCH',      label: 'Branch' },
  { value: 'HEAD_OFFICE', label: 'Head Office' },
  { value: 'ENTERPRISE',  label: 'Enterprise (all)' },
]

const WAGE_TYPE_OPTIONS = [
  { value: 'MONTHLY', label: 'Monthly' },
  { value: 'HOURLY',  label: 'Hourly' },
  { value: 'DAILY',   label: 'Daily' },
]

export { EMPLOYEE_TYPES, GENDERS, MARITAL_STATUSES, STATUS_OPTIONS, ACCESS_SCOPE_OPTIONS }

function SectionHeader({ icon: Icon, title }) {
  return (
    <div className="flex items-center gap-2 border-b border-[#E2E8F0] pb-2 pt-2">
      <div className="flex h-6 w-6 items-center justify-center rounded-md bg-[#EFF6FF] text-[#2563EB]">
        <Icon className="h-3.5 w-3.5" strokeWidth={1.9} />
      </div>
      <h3 className="text-[12px] font-semibold uppercase tracking-[0.07em] text-[#475569]">{title}</h3>
    </div>
  )
}

function EmployeeFormFields({
  register,
  control,
  setValue,
  errors,
  isEdit,
  canSelectCompany,
  assignableRoles = [],
  companyOptions = [],
  departmentOptions = [],
  jobPositionOptions = [],
  jobRoleOptions = [],
  workTypeOptions = [],
  shiftOptions = [],
  reportingManagerOptions = [],
  photoPreview = null,
  onPhotoChange,
}) {
  const photoInputRef = useRef()

  const triggerPhotoPicker = useCallback(() => {
    photoInputRef.current?.click()
  }, [])

  const handleFileChange = useCallback((e) => {
    onPhotoChange?.(e.target.files?.[0] || null)
  }, [onPhotoChange])

  const genderSelectOptions = useMemo(() => [{ value: '', label: 'Select...' }, ...GENDERS], [])
  const maritalSelectOptions = useMemo(() => [{ value: '', label: 'None' }, ...MARITAL_STATUSES], [])
  const empTypeSelectOptions = useMemo(() => [{ value: '', label: 'Select...' }, ...EMPLOYEE_TYPES], [])
  const roleSelectOptions = useMemo(() => [{ value: '', label: 'None' }, ...assignableRoles], [assignableRoles])
  const accessScopeSelectOptions = useMemo(() => [{ value: '', label: 'None' }, ...ACCESS_SCOPE_OPTIONS], [])
  const deptSelectOptions = useMemo(() => [{ value: '', label: 'None' }, ...departmentOptions], [departmentOptions])
  const posSelectOptions = useMemo(() => [{ value: '', label: 'None' }, ...jobPositionOptions], [jobPositionOptions])
  const jobRoleSelectOptions = useMemo(() => [{ value: '', label: 'None' }, ...jobRoleOptions], [jobRoleOptions])
  const workTypeSelectOptions = useMemo(() => [{ value: '', label: 'None' }, ...workTypeOptions], [workTypeOptions])
  const shiftSelectOptions = useMemo(() => [{ value: '', label: 'None' }, ...shiftOptions], [shiftOptions])
  const managerSelectOptions = useMemo(() => [{ value: '', label: 'None' }, ...reportingManagerOptions], [reportingManagerOptions])

  return (
    <div className="space-y-5">
      {/* Photo picker */}
      <div className="flex items-center gap-4 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5">
        <button
          type="button"
          className="group relative flex h-16 w-16 flex-shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-full border-2 border-dashed border-[#CBD5E1] bg-white transition-colors hover:border-[#2563EB]"
          onClick={triggerPhotoPicker}
          aria-label="Upload employee photo"
        >
          {photoPreview ? (
            <img src={photoPreview} alt="Preview" className="h-full w-full object-cover" />
          ) : (
            <User className="h-6 w-6 text-[#94A3B8] transition-colors group-hover:text-[#2563EB]" strokeWidth={1.75} />
          )}
          <span className="absolute inset-0 flex items-center justify-center bg-slate-900/40 text-white opacity-0 transition-opacity group-hover:opacity-100">
            <Camera className="h-4 w-4" strokeWidth={2} />
          </span>
        </button>
        <div>
          <button
            type="button"
            onClick={triggerPhotoPicker}
            className="text-[13.5px] font-semibold text-[#2563EB] transition-colors hover:text-[#1D4ED8]"
          >
            {photoPreview ? 'Change profile photo' : 'Upload profile photo'}
          </button>
          <p className="mt-0.5 text-xs text-[#64748B]">JPG or PNG, up to 5MB</p>
        </div>
        <input
          ref={photoInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={handleFileChange}
        />
      </div>

      {/* Identity & Personal */}
      <div className="space-y-3.5">
        <SectionHeader icon={User} title="Identity & Personal Details" />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Input
            label="Employee ID"
            placeholder="Auto-generated if left blank"
            {...register('badgeId')}
          />
          <Select label="Status" options={STATUS_OPTIONS} {...register('isActive')} />
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Input
            label="First Name"
            required
            error={errors.firstName?.message}
            {...register('firstName', { required: 'First name is required' })}
          />
          <Input label="Last Name" {...register('lastName')} />
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Input label="Email" type="email" {...register('email')} />
          <Input label="Phone" {...register('phone')} />
        </div>

        {isEdit && (
          <div className="space-y-3 rounded-xl border border-[#FDE68A] bg-[#FFFBEB]/80 p-3.5">
            <div className="flex items-start gap-2.5">
              <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#FEF3C7] text-[#B45309]">
                <KeyRound className="h-3.5 w-3.5" strokeWidth={2} />
              </div>
              <div>
                <p className="text-[13px] font-semibold text-[#92400E]">Reset login password</p>
                <p className="mt-0.5 text-xs text-[#B45309]">
                  Optional. The employee will be prompted to change this temporary password after signing in.
                </p>
              </div>
            </div>
            <Input
              label="New login password"
              type="password"
              autoComplete="new-password"
              placeholder="Minimum 8 characters"
              error={errors.password?.message}
              {...register('password', { minLength: { value: 8, message: 'Use at least 8 characters' } })}
            />
          </div>
        )}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Select label="Gender" options={genderSelectOptions} {...register('gender')} />
          <Select label="Marital Status" options={maritalSelectOptions} {...register('maritalStatus')} />
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Input label="Date of Birth" type="date" {...register('dateOfBirth')} />
          <Input label="Nationality" {...register('nationality')} />
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Input label="Country of Birth" {...register('countryOfBirth')} />
          <Input label="Place of Birth" {...register('placeOfBirth')} />
        </div>
      </div>

      {/* Employment & Org */}
      <div className="space-y-3.5">
        <SectionHeader icon={Briefcase} title="Employment & Organisation" />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Input label="Date of Joining" type="date" {...register('dateJoining')} />
          <Select label="Employee Type" options={empTypeSelectOptions} {...register('employeeType')} />
        </div>

        {!isEdit && (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Select label="Role" options={roleSelectOptions} {...register('role')} />
            <Select label="Access Scope" options={accessScopeSelectOptions} {...register('accessScope')} />
          </div>
        )}

        {canSelectCompany && (
          <Select
            label="Branch / Company"
            required
            options={companyOptions}
            placeholder="Select organization / branch..."
            error={errors.companyId?.message}
            {...register('companyId', { required: 'Branch / Company is required' })}
            onChange={event => {
              register('companyId').onChange(event)
              setValue('jobPositionId', '')
              setValue('additionalPositionIds', [])
            }}
          />
        )}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Select label="Department" options={deptSelectOptions} {...register('departmentId')} />
        </div>
        <PositionAssignments control={control} register={register} options={jobPositionOptions} />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Select label="Work Type" options={workTypeSelectOptions} {...register('workTypeId')} />
          <Select label="Shift" options={shiftSelectOptions} {...register('shiftId')} />
        </div>
        <Select label="Reporting Manager" options={managerSelectOptions} {...register('reportingManagerId')} />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Input label="Qualification" {...register('qualification')} />
          <Input label="Experience (yrs)" type="number" {...register('experience')} />
          <Input label="Children" type="number" {...register('children')} />
        </div>
      </div>

      {/* Create-only Salary & Contract */}
      {!isEdit && (
        <div className="space-y-3.5">
          <SectionHeader icon={CreditCard} title="Salary & Contract" />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Select label="Wage Type" options={WAGE_TYPE_OPTIONS} {...register('wageType')} />
            <Input label="Contract End Date" type="date" {...register('contractEndDate')} />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input label="Basic Pay" type="number" placeholder="e.g. 5000" {...register('basicPay')} />
            <Input label="Housing Allowance" type="number" placeholder="e.g. 1000" {...register('housingAllowance')} />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input label="Transport Allowance" type="number" placeholder="e.g. 500" {...register('transportAllowance')} />
            <Input label="Other Allowance" type="number" placeholder="e.g. 200" {...register('otherAllowance')} />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input label="Total Salary" type="number" placeholder="Sum of all components" {...register('totalSalary')} />
            <Input label="Salary Per Hour" type="number" placeholder="e.g. 25" {...register('salaryPerHour')} />
          </div>
        </div>
      )}

      {/* Work Contact & Address */}
      <div className="space-y-3.5">
        <SectionHeader icon={MapPin} title="Work Contact & Address" />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Input label="Work Email" type="email" {...register('workEmail')} />
          <Input label="Work Phone" {...register('workPhone')} />
        </div>
        <Input label="Permanent Address" {...register('permanentAddress')} />
        <Input label="Current Address" {...register('currentAddress')} />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
          <Input label="Country" {...register('country')} />
          <Input label="State" {...register('state')} />
          <Input label="City" {...register('city')} />
          <Input label="ZIP Code" {...register('zip')} />
        </div>
      </div>

      {/* Emergency Contact */}
      <div className="space-y-3.5">
        <SectionHeader icon={PhoneCall} title="Emergency Contact" />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Input label="Contact Name" {...register('emergencyContactName')} />
          <Input label="Contact Number" {...register('emergencyContact')} />
        </div>
        <Input label="Relationship" {...register('emergencyContactRelation')} />
      </div>
    </div>
  )
}

export default memo(EmployeeFormFields)
