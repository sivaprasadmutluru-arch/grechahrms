// Display the assigned schedule, not the internal variant used for today's hours.
// Preserve older API compatibility through the employee's work-information fallback.
export function shiftSummaryName(status, assignedFallback) {
  return [status?.assignedShiftName, assignedFallback, status?.shiftName]
    .find(value => typeof value === 'string' && value.trim())?.trim() || ''
}
