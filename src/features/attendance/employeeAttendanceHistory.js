export const dayLabels = {
  present: 'Present', irregular: 'Irregular', absent: 'Absent', on_leave: 'On leave', weekly_off: 'Week off',
  holiday: 'Holiday', exempt: 'Attendance exempt', future: 'Upcoming', pending: 'Not checked in yet', not_employed: 'Before joining', after_exit: 'After last working day',
}
export function historyRows(data) {
  const records = new Map()
  for (const record of data?.records || []) {
    if (!records.has(record.attendanceDate) || Number(record.id) > Number(records.get(record.attendanceDate).id))
      records.set(record.attendanceDate, record)
  }
  return (data?.days || []).map(day => ({ ...day, record: records.get(day.date) }))
}
export function isMissingCheckout(day, asOf = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dubai' }).format(new Date())) {
  if (['future', 'not_employed', 'after_exit'].includes(day.dayType)) return false
  return Boolean(day.record?.checkIn && !day.record?.checkOut && (day.record?.missingCheckout || day.date < asOf))
}
export function summarize(rows) {
  const summary = { present: 0, irregular: 0, absent: 0, on_leave: 0, weekly_off: 0, holiday: 0, exempt: 0, missing: 0, hours: 0 }
  for (const day of rows) {
    if (['future', 'not_employed', 'after_exit'].includes(day.dayType)) continue
    if (day.dayType in summary) summary[day.dayType]++
    const record = day.record
    if (isMissingCheckout(day)) summary.missing++
    summary.hours += Number(record?.workedHour ?? day.workedHour) || 0
  }
  return summary
}
export function sourceLabel(source, punched) {
  if (!punched) return 'No punch'
  return ({ web: 'Web', mobile: 'Mobile', manual: 'Manual entry', auto_checkout: 'Automatic checkout', biometric: 'Biometric' })[source?.toLowerCase()] || source || 'Source not recorded'
}
export function locationLabel(record, checkout = false) {
  const prefix = checkout ? 'checkOut' : 'checkIn'
  if (!record?.[prefix]) return 'No punch recorded'
  if (record[`${prefix}Address`]) return record[`${prefix}Address`]
  const lat = record[`${prefix}Latitude`], lng = record[`${prefix}Longitude`]
  if (lat != null && lng != null) return `${Number(lat).toFixed(5)}, ${Number(lng).toFixed(5)} (GPS captured; address unavailable)`
  if (checkout && record.clockOutSource === 'auto_checkout') return 'Not captured — automatic checkout'
  return 'Not captured'
}
export function duration(value) {
  if (value == null || !Number.isFinite(Number(value))) return '—'
  const minutes = Math.round(Number(value) * 60)
  return `${Math.floor(minutes / 60)}h ${minutes % 60}m`
}
