export type PerformanceTarget = {companyId?: number; employeeId?: number; tab: 'JD' | 'KPIs' | 'Approvals'};

export function validKpiSchedule(items: any[], period: any, approvedItems: any[] = []) {
  const iso = (value: any) => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
    && !Number.isNaN(Date.parse(value)) && new Date(value).toISOString().slice(0,10) === value;
  return items.every(item => {
    const start = item.startDate || period?.start, end = item.deadline || period?.end;
    const prior = approvedItems.find(old => old.id === item.id);
    return iso(start) && iso(end) && start >= period.start && end <= period.end && start <= end
      && (!prior || end <= (prior.deadline || period.end) || !!item.extensionReason?.trim());
  });
}

// A draft is never a published version, including when the viewer is an administrator.
export function publishedVersions(container: any): any[] {
  return (Array.isArray(container?.versions) ? [...container.versions] : [])
    .filter(item => Number.isSafeInteger(item?.version) && item.version > 0)
    .sort((a, b) => b.version - a.version);
}

export function currentProgress(cycle: any, version: number, id: string) {
  return [...(Array.isArray(cycle?.progress) ? cycle.progress : [])].reverse()
    .find(item => item.version === version && String(item.id) === String(id));
}

export function canEditKpis(record: any) {
  return record?.editor === true && record?.own !== true && record?.currentCycle === true
    && publishedVersions(record?.jd).length > 0 && !record?.cycle?.review?.status
    && record?.cycle?.status !== 'SUBMITTED';
}

export function performanceNotificationTarget(notification: any): PerformanceTarget | null {
  const entity = String(notification.relatedEntity || notification.type || notification.category || '').replace(/[^a-z0-9]/gi, '').toUpperCase();
  if (!entity.startsWith('SMARTPERFORMANCE')) return null;
  const positive = (value: any) => /^\d+$/.test(String(value)) && Number.isSafeInteger(Number(value)) && Number(value) > 0 ? Number(value) : undefined;
  const employeeId = [notification.relatedEntityId, notification.relatedId, notification.entityId, notification.referenceId, notification.targetId].map(positive).find(Boolean);
  const companyId = [notification.companyId, notification.relatedCompanyId, notification.targetCompanyId, notification.company?.id].map(positive).find(Boolean);
  const title = String(notification.title || '').toLowerCase();
  const jd = entity.endsWith('JD') || /job description|\bjd\b/.test(title);
  const review = entity.includes('REVIEW') || (!jd && !title.includes('kpi') && title.includes('review'));
  return {companyId, employeeId, tab: jd ? 'JD' : !review && (entity.includes('APPROVAL') || title.includes('approval')) ? 'Approvals' : 'KPIs'};
}
