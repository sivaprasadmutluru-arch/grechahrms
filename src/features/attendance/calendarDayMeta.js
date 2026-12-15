/**
 * Shared traffic-light calendar colour tokens, sub-labels, and legend metadata.
 * Four colours only: Green (Present), Amber (Irregular), Red (Absent), Grey (Day off).
 */
export const CALENDAR_DAY_TYPE = {
  present:    { label: 'Present',  circle: 'bg-[#10B981] text-white',     dot: 'bg-[#10B981]' },
  irregular:  { label: 'Irregular', circle: 'bg-[#F59E0B] text-white',    dot: 'bg-[#F59E0B]' },
  absent:     { label: 'Absent',   circle: 'bg-[#EF4444] text-white',     dot: 'bg-[#EF4444]' },
  weekly_off: { label: 'Day off',  circle: 'bg-[#E2E8F0] text-[#475569]', dot: 'bg-[#94A3B8]' },
  on_leave:   { label: 'Leave',    circle: 'bg-[#E2E8F0] text-[#475569]', dot: 'bg-[#94A3B8]' },
  holiday:    { label: 'Public holiday', circle: 'bg-[#E2E8F0] text-[#475569]', dot: 'bg-[#94A3B8]' },
  exempt:     { label: 'Day off',  circle: 'bg-[#E2E8F0] text-[#475569]', dot: 'bg-[#94A3B8]' },
  future:     { label: '',         circle: 'bg-transparent text-[#CBD5E1]', dot: '' },
}

export const CALENDAR_LEGEND_ITEMS = [
  { key: 'present',   label: 'Present',   dot: 'bg-[#10B981]' },
  { key: 'irregular', label: 'Irregular', dot: 'bg-[#F59E0B]' },
  { key: 'absent',    label: 'Absent',    dot: 'bg-[#EF4444]' },
  { key: 'off',       label: 'Off',       dot: 'bg-[#94A3B8]' },
]

export function getCalendarSubLabel(dayType, data) {
  if (dayType === 'future') return ''
  if (data?.halfDayLeave) return '½L'
  if (dayType === 'on_leave') return 'L'
  if (dayType === 'holiday') return 'PH'
  return ''
}

export function isRegularisedPresent(dayType, data) {
  return dayType === 'present' && data?.status === 'regularised'
}
