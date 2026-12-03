import {canEditKpis, currentProgress, performanceNotificationTarget, publishedVersions} from '../src/utils/performance';
import {api, setApiSession} from '../src/api/client';

afterEach(() => {jest.restoreAllMocks(); setApiSession({});});
it('only shows published versions, latest first, without changing server data', () => {
  const jd = {draft: {version: 9}, versions: [{version: 1}, {version: 2}]};
  expect(publishedVersions(jd).map(v => v.version)).toEqual([2, 1]);
  expect(jd.versions[0].version).toBe(1);
  expect(publishedVersions({draft: {version: 1}})).toEqual([]);
});
it('never mixes KPI progress across approved versions', () => {
  expect(currentProgress({progress: [{id: 'a', version: 1, comment: 'old'}, {id: 'a', version: 2, comment: 'new'}]}, 1, 'a')?.comment).toBe('old');
});
it('requires explicit server permissions and a current editable cycle', () => {
  const record = {editor: true, own: false, currentCycle: true, jd: {versions: [{version: 1}]}};
  expect(canEditKpis(record)).toBe(true);
  expect(canEditKpis({...record, own: true})).toBe(false);
  expect(canEditKpis({...record, editor: false, hr: true})).toBe(false);
  expect(canEditKpis({...record, currentCycle: false})).toBe(false);
  expect(canEditKpis({...record, cycle: {status: 'SUBMITTED'}})).toBe(false);
  expect(canEditKpis({...record, cycle: {approved: {versions: [{version: 1}]}}})).toBe(true);
  expect(canEditKpis({...record, cycle: {review: {status: 'DRAFT'}}})).toBe(false);
});
it('routes performance notifications with their company and employee context', () => {
  expect(performanceNotificationTarget({relatedEntity: 'SMART_PERFORMANCE', relatedEntityId: 15, companyId: 4, title: 'KPIs ready for approval'})).toEqual({employeeId: 15, companyId: 4, tab: 'Approvals'});
  expect(performanceNotificationTarget({relatedEntity: 'SMART_PERFORMANCE_JD', relatedEntityId: 15})).toEqual({employeeId: 15, companyId: undefined, tab: 'JD'});
  expect(performanceNotificationTarget({relatedEntity: 'LEAVE'})).toBeNull();
});
it('sends both company headers, bearer, cycle and revision to the same web APIs', async () => {
  setApiSession({token: 'test-only', companyId: 1});
  const fetchMock = jest.spyOn(globalThis, 'fetch').mockResolvedValue({ok: true, text: async () => '{}'} as Response);
  await api.performanceRecord(64, 12, 'cycle-a');
  expect(fetchMock).toHaveBeenLastCalledWith(expect.stringContaining('/smart-performance/employees/12?cycleId=cycle-a'), expect.objectContaining({headers: expect.objectContaining({'X-Company-Id': '64', 'X-Filter-Company-Id': '64', Authorization: 'Bearer test-only'})}));
  await api.performanceAction(64, 12, 'kpi-approve', 7, {cycleId: 'cycle-a'});
  expect(fetchMock).toHaveBeenLastCalledWith(expect.stringContaining('/smart-performance/employees/12/kpi-approve'), expect.objectContaining({method: 'POST', body: JSON.stringify({revision: 7, values: {cycleId: 'cycle-a'}})}));
  expect(() => api.performanceOverview('')).toThrow('Select a company');
});
it('preserves HTTP conflict status so clients cannot silently overwrite changes', async () => {
  jest.spyOn(globalThis, 'fetch').mockResolvedValue({ok: false, status: 409, text: async () => JSON.stringify({message: 'Record changed'})} as Response);
  await expect(api.performanceAction(64, 12, 'kpi-approve', 1, {})).rejects.toMatchObject({status: 409, message: 'Record changed'});
});
