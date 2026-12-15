// Presentation only: permissions and review eligibility come from the server.
export function performanceNextAction(data) {
  if (data.currentCycle === false) return {actor: 'Historical record', action: 'View this cycle’s saved progress and review'}
  const cycle = data.cycle || {}
  const review = cycle.review || {}
  const active = cycle.approved?.versions?.at(-1)
  if (!active) return {actor: 'HR / reporting manager', action: 'Assign KPIs'}
  if (review.status === 'RELEASED') return review.acknowledgement
    ? {actor: 'No action required', action: 'Review acknowledged'}
    : {actor: 'Employee', action: 'Acknowledge the performance review'}
  if (review.status === 'SUBMITTED') return {actor: 'HR', action: 'Approve and share the performance review'}
  if (review.status === 'DRAFT') return {actor: 'Reporting manager', action: 'Complete and submit the performance review'}
  if (cycle.draft) return {actor: 'HR / reporting manager', action: 'Finish the KPI draft'}
  if (data.reviewOpen && !data.own) return {actor: 'Reporting manager', action: 'Rate KPIs and submit the performance review'}
  return {actor: 'Employee & reporting manager', action: 'Update progress; manager records the scheduled check-in'}
}
