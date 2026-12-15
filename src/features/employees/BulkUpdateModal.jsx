import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { useForm } from 'react-hook-form'
import toast from 'react-hot-toast'
import { bulkUpdateEmployees } from './employeesSlice'
import { fetchAll as fetchDepartments } from '../departments/departmentsSlice'
import { fetchShiftSchedules, fetchWorkTypes, fetchJobPositions } from '../base/baseExtrasSlice'
import Modal from '../../components/common/Modal'
import Button from '../../components/common/Button'
import Select from '../../components/common/Select'
import { beginMutation } from '../../services/mutationLoading'

export default function BulkUpdateModal({ employeeIds, onClose, onSuccess }) {
  const dispatch = useDispatch()
  const departments = useSelector(s => s.departments?.data || [])
  const shiftSchedules = useSelector(s => s.baseExtras?.shiftSchedules || [])
  const workTypes = useSelector(s => s.baseExtras?.workTypes || [])
  const jobPositions = useSelector(s => s.baseExtras?.jobPositions || [])
  const { register, handleSubmit } = useForm()
  const submissionInFlight = useRef(false)
  const [saving, setSaving] = useState(false)

  const close = useCallback(() => {
    if (!submissionInFlight.current) onClose()
  }, [onClose])

  useEffect(() => {
    dispatch(fetchDepartments())
    dispatch(fetchShiftSchedules())
    dispatch(fetchWorkTypes())
    dispatch(fetchJobPositions())
  }, [dispatch])

  const departmentOptions = useMemo(() => departments.map(d => ({ value: d.id, label: d.name })), [departments])
  const shiftOptions = useMemo(() => shiftSchedules.map(s => ({ value: s.id, label: s.name })), [shiftSchedules])
  const workTypeOptions = useMemo(() => workTypes.map(w => ({ value: w.id, label: w.name })), [workTypes])
  const jobPositionOptions = useMemo(() => jobPositions.map(p => ({ value: p.id, label: p.name })), [jobPositions])

  const onSubmit = useCallback(async (data) => {
    if (submissionInFlight.current) return
    const payload = { employeeIds }
    if (data.departmentId) payload.departmentId = Number(data.departmentId)
    if (data.shiftId) payload.shiftId = Number(data.shiftId)
    if (data.workTypeId) payload.workTypeId = Number(data.workTypeId)
    if (data.jobPositionId) payload.jobPositionId = Number(data.jobPositionId)

    submissionInFlight.current = true
    const finish = beginMutation(`Updating ${employeeIds.length} employees...`)
    setSaving(true)
    try {
      await dispatch(bulkUpdateEmployees(payload)).unwrap()
      toast.success(`Updated ${employeeIds.length} employees`)
      onSuccess?.()
      onClose()
    } catch (error) {
      toast.error(typeof error === 'string' ? error : 'Failed to bulk update employees')
    } finally {
      finish()
      submissionInFlight.current = false
      setSaving(false)
    }
  }, [dispatch, employeeIds, onClose, onSuccess])

  return (
    <Modal
      open
      title={`Bulk Update (${employeeIds.length} employees)`}
      subtitle="Only selected fields will be updated; leave others unchanged."
      onClose={close}
      loading={saving}
      footer={
        <div className="flex justify-end gap-2.5">
          <Button type="button" variant="secondary" disabled={saving} onClick={close}>Cancel</Button>
          <Button type="submit" form="bulk-update-employees-form" loading={saving} disabled={saving}>
            Update Employees
          </Button>
        </div>
      }
    >
      <form id="bulk-update-employees-form" onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        <Select label="Department" placeholder="— No change —" options={departmentOptions} {...register('departmentId')} />
        <Select label="Shift" placeholder="— No change —" options={shiftOptions} {...register('shiftId')} />
        <Select label="Work Type" placeholder="— No change —" options={workTypeOptions} {...register('workTypeId')} />
        <Select label="Job Position" placeholder="— No change —" options={jobPositionOptions} {...register('jobPositionId')} />
      </form>
    </Modal>
  )
}
