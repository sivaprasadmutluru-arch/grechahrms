const key = value => String(value || '').replace(/[^a-z0-9]/gi, '').toUpperCase()
const positiveId = value => /^\d+$/.test(String(value ?? '')) && Number.isSafeInteger(Number(value)) && Number(value) > 0 ? Number(value) : null

export function performanceNotificationTarget(notification) {
  const entity = key(notification.relatedEntity || notification.type || notification.category)
  if (!entity.startsWith('SMARTPERFORMANCE')) return null
  const employeeId = [notification.relatedEntityId, notification.relatedId, notification.entityId, notification.referenceId, notification.targetId].map(positiveId).find(Boolean) || null
  const companyId = [notification.companyId, notification.relatedCompanyId, notification.targetCompanyId, notification.company?.id].map(positiveId).find(Boolean) || null
  const title = String(notification.title || '').toLowerCase()
  // Older notifications share one entity type; keep them usable without rewriting stored alerts.
  const jd = entity.endsWith('JD') || /job description|\bjd\b/.test(title)
  const review = entity.includes('REVIEW') || (!jd && !title.includes('kpi') && title.includes('review'))
  const approval = entity.includes('APPROVAL') || (!jd && !review && title.includes('approval'))
  if (approval) return { path: `/performance/approvals${employeeId ? `?employee=${employeeId}` : ''}`, companyId }
  if (!employeeId) return { path: review ? '/performance/reviews' : jd ? '/performance/library' : '/performance/kpis', companyId }
  const query = new URLSearchParams(jd ? { tab: 'jd' } : { section: 'kpis', tab: 'kpis' })
  if (review) query.set('review', '1')
  return { path: `/performance/employees/${employeeId}?${query}`, companyId }
}
