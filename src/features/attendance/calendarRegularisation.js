export const NO_RECORD_REQUEST_TYPES = ['MISSING_PUNCH', 'WORK_FROM_HOME', 'OFFICIAL_DUTY']

export function calendarRegularisationAllowed(day, today) {
  return Boolean(day?.date && day.date <= today && ['absent', 'irregular'].includes(day.dayType))
}

export function regularisationTypesForDay(day, types) {
  return day?.attendanceId ? types : types.filter(type => NO_RECORD_REQUEST_TYPES.includes(type.value))
}

export function regularisationOptions(day) {
  const hasRecord = Boolean(day?.attendanceId)
  const missingIn = !day?.checkIn
  const missingOut = !day?.checkOut
  const autoCheckedOut = Boolean(day?.autoCheckedOut)
  const needsPunchFix = !hasRecord || missingIn || missingOut || autoCheckedOut

  const options = []

  if (hasRecord && !missingIn && !missingOut) {
    options.push({
      value: 'WORKING_HOURS_CORRECTION',
      label: 'Late in / Early out',
    })
  }

  if (needsPunchFix) {
    options.push({
      value: 'MISSING_PUNCH',
      label: 'Missed Punch',
    })
  }

  options.push({
    value: 'OFFICIAL_DUTY',
    label: 'Worked away from office',
  })

  return options
}
