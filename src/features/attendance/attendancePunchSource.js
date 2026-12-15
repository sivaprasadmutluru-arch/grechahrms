// Auto checkout is a checkout method, not the channel used to mark attendance.
export function attendancePunchSource(record) {
  return [record.clockInSource, record.clockOutSource].find(source => source && source !== 'auto_checkout') || null
}
