export const publishedJd = role => role?.document?.versions?.at(-1)
export const performanceReviewLabels = {
 SCHEDULED: 'Review scheduled', READY: 'Ready for review', NOT_READY: 'Targets not agreed', KPI_CHANGES_PENDING: 'Target changes pending',
 UNSCHEDULED: 'Review date not set', NOT_RELEASED: 'Not shared yet', DRAFT: 'Manager review in progress', SUBMITTED: 'Awaiting HR approval', RELEASED: 'Review approved'
}
export function performanceReviewState(employee, settings, today) {
 const status = employee.reviewStatus || 'NOT_STARTED'
 if (status !== 'NOT_STARTED' && status !== 'NOT_RELEASED') return status
 if (!['APPROVED','ACKNOWLEDGED'].includes(employee.kpiStatus)) return 'NOT_READY'
 if (employee.kpiChangesPending) return 'KPI_CHANGES_PENDING'
 const date = employee.reviewDue || settings?.reviewDate
 if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return 'UNSCHEDULED'
 if (date > today) return 'SCHEDULED'
 return status === 'NOT_RELEASED' ? 'NOT_RELEASED' : 'READY'
}
export const kpiTargetLabels = {NOT_ASSIGNED:'Not set',DRAFT:'Draft',SUBMITTED:'Active KPIs',CHANGES_REQUESTED:'Draft',APPROVED:'Active KPIs',ACKNOWLEDGED:'Active KPIs'}
export function validKpiSchedule(items, period, approvedItems = []) {
 const iso = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
  && !Number.isNaN(Date.parse(value)) && new Date(value).toISOString().slice(0,10) === value
 return items.every(item => {
  const start = item.startDate || period?.start, end = item.deadline || period?.end
  const prior = approvedItems.find(old => old.id === item.id)
  return iso(start) && iso(end) && start >= period.start && end <= period.end && start <= end
   && (!prior || end <= (prior.deadline || period.end) || Boolean(item.extensionReason?.trim()))
 })
}
// "HR" is also the default view for real managers, not proof of HR permission.
export function performanceMasterRoles(roles = [], hr = false, view = 'HR', allowedRoleIds = []) {
 const allowed = new Set(allowedRoleIds)
 return roles.filter(role => view === 'HR' || allowed.has(role.id) && publishedJd(role))
  .map(role => hr === true && view === 'HR' ? role : {...role, document: {versions: role.document?.versions || []}})
}
// Preview only narrows the signed-in account's server-authorised records.
export function performancePeople(rows = [], view = 'HR', selfId) {
 if(view === 'HR') return rows
 if(view === 'Employee') return rows.filter(row => row.own || (selfId != null && String(row.employeeId ?? row.id) === String(selfId)))
 if(view === 'Manager') return rows.filter(row => row.managerEdit && !row.own)
 return []
}
export function jobDescriptionTabs() {
 return [['JD Library', '/performance/library']]
}
export function kpiTabs() {
 return [['KPIs', '/performance/kpis'], ['Reviews', '/performance/reviews']]
}
export function performanceTabs(view, editor, hr) {
 return kpiTabs(editor || hr)
}
export const hasPublishedJd = employee => ['PUBLISHED', 'ACKNOWLEDGED'].includes(employee.jdStatus)
export const needsPerformanceAttention = employee => employee.overdue
 || !hasPublishedJd(employee) && (employee.jdHasDraft || employee.jdStatus === 'DRAFT')
export function nextPerformanceAction(employee, today) {
  if (!hasPublishedJd(employee) && (employee.jdHasDraft || employee.jdStatus === 'DRAFT')) return {label:'Continue creating JD',tab:'jd',tone:'amber'}
  if (!hasPublishedJd(employee)) return {label:'Assign a job description',tab:'jd',tone:'indigo'}
  if (['NOT_ASSIGNED','DRAFT','CHANGES_REQUESTED'].includes(employee.kpiStatus)) return {label:employee.kpiStatus==='CHANGES_REQUESTED'?'Revise KPI plan':'Complete KPI plan',tab:'kpis',tone:'indigo'}
  if (employee.kpiStatus === 'SUBMITTED') return {label:'View KPIs',tab:'kpis',tone:'indigo'}
  if (employee.overdue) return {label:'Update overdue progress',tab:'kpis',tone:'rose'}
  if (employee.reviewDue && employee.reviewDue <= today && employee.reviewStatus !== 'RELEASED') return {label:'Complete performance review',tab:'kpis',tone:'amber'}
  if (employee.reviewStatus === 'RELEASED') return {label:'View final review',tab:'kpis',tone:'emerald'}
  if (employee.jdHasDraft) return {label:'Review saved JD changes',tab:'jd',tone:'slate'}
  return {label:'View performance plan',tab:'kpis',tone:'emerald'}
}
export function versionDifference(current, previous) {
  return Object.keys({...previous,...current}).filter(key=>(typeof current?.[key]==='string'||typeof previous?.[key]==='string')&&String(current?.[key]||'')!==String(previous?.[key]||''))
}
export const performanceLink = (path, viewAs='HR', values={}) => {
 const params=new URLSearchParams(values)
 if(viewAs!=='HR')params.set('viewAs',viewAs)
 return path+(params.size?'?'+params.toString():'')
}
