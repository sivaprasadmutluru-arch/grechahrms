export type PerformanceTarget = {companyId?: number; employeeId?: number; tab: 'JD' | 'KPIs' | 'Review' | 'Approvals'};

export type ProgressStatusOption = {
  code: string;
  label: string;
  employeeAllowed?: boolean;
  requiresComment?: boolean;
  isCompleted?: boolean;
  isAlert?: boolean;
};

const DEFAULT_PROGRESS_STATUSES: ProgressStatusOption[] = [
  {code: 'NOT_STARTED', label: 'Not started', employeeAllowed: true, requiresComment: false, isCompleted: false, isAlert: false},
  {code: 'ON_TRACK', label: 'On track', employeeAllowed: true, requiresComment: false, isCompleted: false, isAlert: false},
  {code: 'AT_RISK', label: 'At risk', employeeAllowed: true, requiresComment: true, isCompleted: false, isAlert: true},
  {code: 'COMPLETED', label: 'Completed', employeeAllowed: true, requiresComment: false, isCompleted: true, isAlert: false},
  {code: 'NOT_COMPLETED', label: 'Not completed', employeeAllowed: false, requiresComment: true, isCompleted: false, isAlert: true},
];

export function configuredProgressStatuses(settings: any, isEmployeeOnly = false): ProgressStatusOption[] {
  const list: ProgressStatusOption[] = Array.isArray(settings?.progressStatuses) && settings.progressStatuses.length
    ? settings.progressStatuses
    : DEFAULT_PROGRESS_STATUSES;
  if (!isEmployeeOnly) return list;
  const anyAllowed = list.some(s => s.employeeAllowed !== false);
  return anyAllowed ? list.filter(s => s.employeeAllowed !== false) : list;
}

export function activeCycleMeta(overview: any, selectedCycleId?: string) {
  const cycles = (Array.isArray(overview?.cycles) ? overview.cycles : []).filter((c: any) => !c.annual && c.state !== 'FUTURE');
  const activeId = selectedCycleId || overview?.activeCycleId || overview?.settings?.id || '';
  const cur = cycles.find((c: any) => c.id === activeId) || cycles.find((c: any) => c.state === 'CURRENT') || cycles[0];
  return {cycles, cur, activeId: cur?.id || activeId};
}

export function progressHistory(cycle: any, version: number, id: string): any[] {
  return (Array.isArray(cycle?.progress) ? cycle.progress : [])
    .filter((item: any) => item.version === version && String(item.id) === String(id))
    .slice()
    .reverse();
}

export function overallKpiProgressPct(cycle: any, approvedVersion: number, items: any[], settings?: any): number {
  if (!Array.isArray(items) || !items.length) return 0;
  const statuses = configuredProgressStatuses(settings, false);
  let sum = 0;
  for (const item of items) {
    const latest = currentProgress(cycle, approvedVersion, item.id);
    if (!latest) continue;
    const st = latest.status || 'NOT_STARTED';
    const cfg = statuses.find(s => s.code === st);
    const isCompleted = cfg ? !!cfg.isCompleted : st === 'COMPLETED';
    const pct = st === 'NOT_STARTED'
      ? 0
      : typeof latest.progressPercent === 'number'
        ? latest.progressPercent
        : isCompleted ? 100 : 0;
    sum += pct;
  }
  return Math.round(sum / items.length);
}

export function canUpdateKpiProgress(record: any): boolean {
  if (!record || record.currentCycle !== true || record.cycle?.review?.status === 'RELEASED') return false;
  if (record.managerEdit === true) return true;
  if (record.own === true) {
    return String(record.settings?.progressUpdateMode || 'EMPLOYEE_AND_MANAGER').toUpperCase() !== 'MANAGER_ONLY';
  }
  return false;
}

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
