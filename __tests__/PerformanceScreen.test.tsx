import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import {Alert} from 'react-native';
import PerformanceScreen from '../src/screens/PerformanceScreen';
import {api} from '../src/api/client';
import {validKpiSchedule} from '../src/utils/performance';
import TeamDateField from '../src/components/TeamDateField';

jest.mock('react-native-safe-area-context', () => ({SafeAreaView: 'SafeAreaView'}));
jest.mock('../src/native/PerformanceExport', () => ({downloadPerformanceKpis: jest.fn()}));
let mockAuth = {user: {companyId: 64}, profile: {companyId: 64, companyName: 'Test company'}};
jest.mock('../src/context/AuthContext', () => ({useAuth: () => mockAuth}));
let renderer: ReactTestRenderer.ReactTestRenderer;
const period = {id: '2026-Q4', start: '2026-10-01', end: '2026-12-31'};
const own = {id: 1, name: 'Amina', own: true, editor: false, revision: 7, settings: period, cycles: [period], currentCycle: true,
  jd: {versions: [{version: 1, fields: {purpose: 'Published purpose'}}]},
  cycle: {status: 'APPROVED', approved: {versions: [{version: 1, items: [{id: 'k1', description: 'Service quality', target: 'Respond within 24 hours'}]}]}}};
const manager = {...own, own: false, editor: true, managerEdit: true, canDecide: true, managerId: 5, cycle: {status: 'SUBMITTED', draft: {items: [{id: 'k1', description: 'Service quality', target: 'Respond within 24 hours'}]}}};
it('validates cycle dates and requires reasons for deadline extensions', () => {
  const prior=[{id:'k1',deadline:'2026-11-15'}];
  expect(validKpiSchedule([{id:'k1',startDate:'2026-11-01',deadline:'2026-12-01'}],period,prior)).toBe(false);
  expect(validKpiSchedule([{id:'k1',startDate:'2026-11-01',deadline:'2026-12-01',extensionReason:'Client postponed delivery'}],period,prior)).toBe(true);
  expect(validKpiSchedule([{startDate:'2026-12-02',deadline:'2026-12-01'}],period)).toBe(false);
  expect(validKpiSchedule([{startDate:'2026-02-30',deadline:'2026-12-01'}],period)).toBe(false);
  expect(validKpiSchedule([{deadline:'2027-01-01'}],period)).toBe(false);
});
function textTree(node: any): string {return node == null ? '' : typeof node === 'string' || typeof node === 'number' ? String(node) : Array.isArray(node) ? node.map(textTree).join(' ') : textTree(node.children);}
const nodes = (label: string) => renderer.root.findAllByProps({accessibilityLabel: label}).filter(n => n.props.accessibilityRole === 'button');
async function press(label: string) {await ReactTestRenderer.act(async () => {const button = nodes(label)[0]; if (!button.props.disabled) button.props.onPress();});}
async function mount(target?: any) {await ReactTestRenderer.act(async () => {renderer = ReactTestRenderer.create(<PerformanceScreen onBack={() => {}} target={target} />);});}
beforeEach(() => {
  mockAuth = {user: {companyId: 64}, profile: {companyId: 64, companyName: 'Test company'}};
  jest.spyOn(api, 'accessibleCompanies').mockResolvedValue([{id: 64, name: 'Test company'}, {id: 66, name: 'Another company'}]);
  jest.spyOn(api, 'performanceOverview').mockResolvedValue({selfId: 1, editor: false, employees: [own]});
  jest.spyOn(api, 'performanceRecord').mockResolvedValue(own);
  jest.spyOn(api, 'performanceApprovals').mockResolvedValue({requests: [{employeeId: 1, name: 'Amina', cycleId: period.id, canApprove: true}]});
  jest.spyOn(Alert, 'alert').mockImplementation(() => {});
});
afterEach(async () => {if (renderer) await ReactTestRenderer.act(async () => renderer.unmount()); jest.restoreAllMocks();});

it('shows employee published JD/KPIs, never CAR tasks or management actions', async () => {
  await mount();
  expect(textTree(renderer.toJSON())).toContain('Service quality');
  expect(nodes('Approvals')).toHaveLength(0); expect(nodes('Approve KPIs')).toHaveLength(0);
  expect(nodes('Add KPI')).toHaveLength(0); expect(nodes('Acknowledge KPIs').length).toBeGreaterThan(0);
  await press('JD'); expect(textTree(renderer.toJSON())).toContain('Published purpose');
  expect(nodes('Acknowledge JD').length).toBeGreaterThan(0);
  expect(textTree(renderer.toJSON())).not.toContain('CAR Tasks');
});
it('acknowledges the exact published version after confirmation', async () => {
  const update = jest.spyOn(api, 'performanceAction').mockResolvedValue({...own, revision: 8});
  await mount(); await press('Acknowledge KPIs'); expect(update).not.toHaveBeenCalled();
  await press('Confirm Performance action');
  expect(update).toHaveBeenCalledWith('64', 1, 'kpi-acknowledge', 7, {cycleId: period.id, version: 1});
});
it('opens a separate approvals tab and requires a fresh record before approving', async () => {
  jest.mocked(api.performanceOverview).mockResolvedValue({selfId: 1, editor: true, employees: [manager]});
  jest.mocked(api.performanceRecord).mockResolvedValue(manager);
  const update = jest.spyOn(api, 'performanceAction').mockResolvedValue({...manager, canDecide: false, revision: 8});
  await mount(); await press('Approvals');
  expect(textTree(renderer.toJSON())).toContain('KPI approvals');
  await press('Review KPIs · Amina');
  expect(api.performanceRecord).toHaveBeenLastCalledWith('64', 1, period.id);
  await press('Approve KPIs'); expect(update).not.toHaveBeenCalled(); await press('Confirm Performance action');
  expect(update).toHaveBeenCalledWith('64', 1, 'kpi-approve', 7, {cycleId: period.id});
});
it('requires a changes reason and prevents stale decision reuse', async () => {
  jest.mocked(api.performanceOverview).mockResolvedValue({selfId: 1, editor: true, employees: [manager]});
  jest.mocked(api.performanceRecord).mockResolvedValue(manager);
  const update = jest.spyOn(api, 'performanceAction').mockRejectedValue(Object.assign(new Error('Record changed'), {status: 409}));
  await mount(); await press('Request KPI changes'); await press('Confirm Performance action'); expect(update).not.toHaveBeenCalled();
  await ReactTestRenderer.act(async () => renderer.root.findAllByProps({accessibilityLabel: 'Reason for KPI changes'})[0].props.onChangeText('Please confirm targets'));
  await press('Confirm Performance action');
  expect(update).toHaveBeenCalledTimes(1); expect(nodes('Approve KPIs')).toHaveLength(0);
  expect(textTree(renderer.toJSON())).toContain('Refresh this record');
});
it('uses server capability flags, not the inbox canApprove hint', async () => {
  jest.mocked(api.performanceOverview).mockResolvedValue({selfId: 1, editor: true, employees: [manager]});
  jest.mocked(api.performanceRecord).mockResolvedValue({...manager, canDecide: false});
  await mount(); await press('Approvals'); await press('Review KPIs · Amina');
  expect(nodes('Approve KPIs')).toHaveLength(0); expect(nodes('Request KPI changes')).toHaveLength(0);
});
it('discards late responses when selecting another company', async () => {
  let resolveOld!: (data: any) => void;
  jest.mocked(api.performanceRecord).mockImplementation(company => String(company) === '64' ? new Promise(resolve => {resolveOld = resolve;}) : Promise.resolve({...own, name: 'New company employee'}));
  await mount(); await press('Test company'); await press('Another company');
  await ReactTestRenderer.act(async () => resolveOld({...own, name: 'Stale employee'}));
  const text = textTree(renderer.toJSON()); expect(text).toContain('New company employee'); expect(text).not.toContain('Stale employee');
  expect(api.performanceOverview).toHaveBeenLastCalledWith('66');
});
it('does not render another company notification using the current company context', async () => {
  await mount({companyId: 99, employeeId: 900, tab: 'JD'});
  expect(textTree(renderer.toJSON())).toContain('cannot access');
  expect(api.performanceRecord).not.toHaveBeenCalledWith('64', 900, undefined);
});
it('does not expose editing or progress actions for historical cycles', async () => {
  jest.mocked(api.performanceRecord).mockResolvedValue({...manager, currentCycle: false, canDecide: false, cycle: own.cycle});
  await mount(); expect(nodes('Add KPI')).toHaveLength(0); expect(nodes('ON TRACK')).toHaveLength(0);
});
it('disables duplicate actions while saving', async () => {
  let finish!: (data: any) => void;
  const update = jest.spyOn(api, 'performanceAction').mockImplementation(() => new Promise(resolve => {finish = resolve;}));
  await mount(); await press('Acknowledge KPIs'); await press('Confirm Performance action'); await press('Confirm Performance action');
  expect(update).toHaveBeenCalledTimes(1); expect(nodes('Back')[0].props.disabled).toBe(true);
  await ReactTestRenderer.act(async () => finish({...own, revision: 8}));
});
it('saves and submits KPI drafts with confirmed targets using the existing revision', async () => {
  const draft = {...manager, canDecide: false, cycle: {status: 'DRAFT', draft: {items: [{id: 'k1', description: 'Quality', target: '95%', confirmationRequired: true}]}}};
  jest.mocked(api.performanceRecord).mockResolvedValue(draft);
  const update = jest.spyOn(api, 'performanceAction').mockResolvedValue({...draft, revision: 8});
  await mount(); expect(nodes('Submit KPIs for approval')[0].props.disabled).toBe(true);
  await press('Confirm suggested measure 1'); await press('Submit KPIs for approval'); await press('Confirm Performance action');
  expect(update).toHaveBeenCalledWith('64', 1, 'kpi-submit', 7, {cycleId: period.id, custom: false, items: [{id: 'k1', description: 'Quality', target: '95%', confirmationRequired: false}]});
});
it('saves manager progress through the same web action with evidence', async () => {
  jest.mocked(api.performanceRecord).mockResolvedValue({...manager, canDecide: false, cycle: own.cycle});
  const update = jest.spyOn(api, 'performanceAction').mockResolvedValue({...manager, revision: 8});
  await mount();
  await ReactTestRenderer.act(async () => renderer.root.findAllByProps({accessibilityLabel: 'Evidence for Service quality'})[0].props.onChangeText('Service report checked'));
  await press('ON TRACK'); await press('Confirm Performance action');
  expect(update).toHaveBeenCalledWith('64', 1, 'progress', 7, {cycleId: period.id, id: 'k1', status: 'ON_TRACK', comment: 'Service report checked'});
});
it('labels historical versions and never exports a different version from the one displayed', async () => {
  jest.mocked(api.performanceRecord).mockResolvedValue({...own, cycle: {approved: {versions: [
    ...own.cycle.approved.versions, {version: 2, items: [{id: 'k2', description: 'Updated quality', target: '99%'}]},
  ]}}});
  await mount(); expect(textTree(renderer.toJSON())).toContain('Updated quality');
  await press('KPI v1'); expect(textTree(renderer.toJSON())).toContain('Service quality');
  expect(nodes('Export KPIs')[0].props.disabled).toBe(true);
  expect(nodes('Acknowledge KPIs')).toHaveLength(0);
});
it('lets HR propose additions after approval without overwriting the active plan', async () => {
  const approved={...manager, managerEdit:false, canDecide:false, cycle:own.cycle};
  jest.mocked(api.performanceRecord).mockResolvedValue(approved);
  const update=jest.spyOn(api,'performanceAction').mockResolvedValue({...approved, revision:8, cycle:{...own.cycle,status:'DRAFT',draft:{items:own.cycle.approved.versions[0].items,baseVersion:1}}});
  await mount(); expect(nodes('Add or revise KPIs').length).toBeGreaterThan(0);expect(nodes('Add KPI')).toHaveLength(0);
  await press('Add or revise KPIs');await press('Add KPI');
  await ReactTestRenderer.act(async()=>{
    renderer.root.findAllByProps({accessibilityLabel:'KPI description 2'})[0].props.onChangeText('Additional outcome');
  });
  await ReactTestRenderer.act(async()=>renderer.root.findAllByProps({accessibilityLabel:'KPI target 2'})[0].props.onChangeText('Measured weekly'));
  await press('Save KPI draft');await press('Confirm Performance action');
  expect(update).toHaveBeenCalledWith('64',1,'kpi-save',7,expect.objectContaining({cycleId:period.id,items:expect.arrayContaining([expect.objectContaining({description:'Additional outcome'})])}));
  expect(textTree(renderer.toJSON())).toContain('Service quality');expect(nodes('Review KPI revision').length).toBeGreaterThan(0);
});
it('does not offer revisions after formal review has started', async()=>{
  jest.mocked(api.performanceRecord).mockResolvedValue({...manager,canDecide:false,cycle:{...own.cycle,review:{status:'DRAFT'}}});
  await mount();expect(nodes('Add or revise KPIs')).toHaveLength(0);
});
it('shows dates and requires a reason before submitting a deadline extension', async()=>{
  const plan={...own.cycle.approved.versions[0],items:[{...own.cycle.approved.versions[0].items[0],startDate:'2026-11-01',deadline:'2026-11-20'}]};
  jest.mocked(api.performanceRecord).mockResolvedValue({...manager,canDecide:false,cycle:{status:'APPROVED',approved:{versions:[plan]}}});
  const update=jest.spyOn(api,'performanceAction').mockResolvedValue({...manager,revision:8});
  await mount();expect(textTree(renderer.toJSON())).toMatch(/Deadline:\s+2026-11-20/);
  await press('Add or revise KPIs');
  await ReactTestRenderer.act(async()=>renderer.root.findAllByType(TeamDateField).find(node=>node.props.label==='KPI 1 deadline')!.props.onChange('2026-12-10'));
  expect(nodes('Submit KPIs for approval')[0].props.disabled).toBe(true);
  await ReactTestRenderer.act(async()=>renderer.root.findAllByProps({accessibilityLabel:'KPI 1 extension reason'})[0].props.onChangeText('Client postponed delivery'));
  expect(nodes('Submit KPIs for approval')[0].props.disabled).toBe(false);
  expect(textTree(renderer.toJSON())).toMatch(/Deadline:\s+2026-11-20/);
  await press('Submit KPIs for approval');await press('Confirm Performance action');
  expect(update).toHaveBeenCalledWith('64',1,'kpi-submit',7,expect.objectContaining({items:[expect.objectContaining({deadline:'2026-12-10',extensionReason:'Client postponed delivery'})]}));
});
it('shows only started/current cycles and excludes future unstarted cycles', async () => {
  jest.mocked(api.performanceOverview).mockResolvedValue({
    selfId: 1, editor: false, activeCycleId: '2026-Q4',
    cycles: [
      {id: '2026-Q4', shortLabel: 'Q1', label: 'Q1 2026 (Oct–Dec)', state: 'CURRENT', annual: false},
      {id: '2027-01-01', shortLabel: 'Q2', label: 'Q2 2027 (Jan–Mar)', state: 'FUTURE', annual: false},
      {id: 'ANNUAL_2026', shortLabel: 'Annual', label: 'Annual 2026', state: 'FUTURE', annual: true},
    ],
    employees: [own],
  });
  await mount();
  const txt = textTree(renderer.toJSON());
  expect(txt).toContain('Q1 2026 (Oct–Dec)');
  expect(txt).not.toContain('Q2 2027 (Jan–Mar)');
});
it('allows employee to update KPI progress percent and blocker when enabled, and blocks when MANAGER_ONLY', async () => {
  const empEditable = {...own, settings: {...period, progressUpdateMode: 'EMPLOYEE_AND_MANAGER', showProgressPercentage: true}};
  jest.mocked(api.performanceRecord).mockResolvedValue(empEditable);
  const update = jest.spyOn(api, 'performanceAction').mockResolvedValue({...empEditable, revision: 8});
  await mount();
  await ReactTestRenderer.act(async () => renderer.root.findAllByProps({accessibilityLabel: 'Progress percent for Service quality'})[0].props.onChangeText('75'));
  await ReactTestRenderer.act(async () => renderer.root.findAllByProps({accessibilityLabel: 'Evidence for Service quality'})[0].props.onChangeText('Blocked on API'));
  await press('AT RISK'); await press('Confirm Performance action');
  expect(update).toHaveBeenCalledWith('64', 1, 'progress', 7, {cycleId: period.id, id: 'k1', status: 'AT_RISK', comment: 'Blocked on API', progressPercent: 75});

  jest.mocked(api.performanceRecord).mockResolvedValue({...own, settings: {...period, progressUpdateMode: 'MANAGER_ONLY'}});
  await mount();
  expect(nodes('ON TRACK')).toHaveLength(0);
});
it('supports manager review submission and employee review acknowledgement in Review tab', async () => {
  const revRecord = {...manager, canDecide: false, reviewOpen: true, cycle: own.cycle};
  jest.mocked(api.performanceOverview).mockResolvedValue({selfId: 1, editor: true, employees: [revRecord]});
  jest.mocked(api.performanceRecord).mockResolvedValue(revRecord);
  const update = jest.spyOn(api, 'performanceAction').mockResolvedValue({...revRecord, revision: 8});
  await mount(); await press('Review');
  await press('3 · Exceeds');
  await ReactTestRenderer.act(async () => renderer.root.findAllByProps({accessibilityLabel: 'Review comment for Service quality'})[0].props.onChangeText('Great delivery'));
  await press('Submit review to HR'); await press('Confirm Performance action');
  expect(update).toHaveBeenCalledWith('64', 1, 'review-submit', 7, {cycleId: period.id, ratings: {k1: {rating: 3, comment: 'Great delivery'}}});

  const releasedOwn = {...own, cycle: {...own.cycle, review: {status: 'RELEASED', finalRating: 3, cycleOutcome: 'COMPLETED', ratings: {k1: {rating: 3, comment: 'Great delivery'}}}}};
  jest.mocked(api.performanceOverview).mockResolvedValue({selfId: 1, editor: false, employees: [releasedOwn]});
  jest.mocked(api.performanceRecord).mockResolvedValue(releasedOwn);
  await mount(); await press('Review');
  await ReactTestRenderer.act(async () => renderer.root.findAllByProps({accessibilityLabel: 'Review acknowledgement comment'})[0].props.onChangeText('Thank you'));
  await press('Acknowledge review'); await press('Confirm Performance action');
  expect(update).toHaveBeenLastCalledWith('64', 1, 'review-acknowledge', 7, {cycleId: period.id, comment: 'Thank you'});
});
