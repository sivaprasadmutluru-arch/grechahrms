import React, {useCallback, useEffect, useRef, useState} from 'react';
import {ActivityIndicator, Alert, Modal, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {api} from '../api/client';
import {useAuth} from '../context/AuthContext';
import {colors} from '../theme/colors';
import {fonts} from '../theme/typography';
import ScreenHeader from '../components/ScreenHeader';
import {downloadPerformanceKpis} from '../native/PerformanceExport';
import TeamDateField from '../components/TeamDateField';
import {canEditKpis, currentProgress, PerformanceTarget, publishedVersions, validKpiSchedule} from '../utils/performance';

function Action({label, onPress, disabled = false, selected = false}: {label: string; onPress: () => void; disabled?: boolean; selected?: boolean}) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled} onPress={onPress}
    style={[s.button, selected && s.selected, disabled && s.disabled]}><Text style={[s.buttonText, selected && s.selectedText]}>{label}</Text></Pressable>;
}
const label = (value: any) => String(value || 'Not started').replace(/_/g, ' ');
const jdLabels: Record<string, string> = {purpose: 'Role purpose', reportingTo: 'Reporting to', responsibilities: 'Roles & responsibilities',
  qualifications: 'Qualifications', experience: 'Experience', skills: 'Skills & competencies', tools: 'Tools & systems', workConditions: 'Work conditions', outcomes: 'Success measures'};

export default function PerformanceScreen({onBack, target}: {onBack: () => void; target?: PerformanceTarget}) {
  const {profile, user} = useAuth();
  const defaultId = String(profile?.companyId || user?.companyId || '');
  const [companyId, setCompanyId] = useState(defaultId);
  const [companies, setCompanies] = useState<any[]>(defaultId ? [{id: defaultId, name: profile?.companyName || user?.companyName || 'Current company'}] : []);
  const [picking, setPicking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [companyError, setCompanyError] = useState('');
  useEffect(() => {
    let live = true;
    api.accessibleCompanies().then(data => {
      if (!live) return;
      const list = Array.isArray(data) ? data : [];
      if (list.length) setCompanies(list);
      if (target?.companyId) {
        if (list.some(c => String(c.id) === String(target.companyId))) setCompanyId(String(target.companyId));
        else if (String(target.companyId) !== defaultId) setCompanyError('This notification belongs to a company you cannot access.');
      }
    }).catch(() => {if (live && target?.companyId && String(target.companyId) !== defaultId) setCompanyError('Unable to verify access to the notification company. Please retry.');});
    return () => {live = false;};
  }, [defaultId, target?.companyId]);
  // Company context changes remount the workspace: no previous employee or pending action survives.
  return <SafeAreaView style={s.screen}>
    <ScreenHeader
      title="Performance"
      subtitle="Job descriptions, KPIs & progress"
      onBack={onBack}
      backAccessibilityLabel="Back"
      backDisabled={busy}
      safeTop={false}
    />
    <View style={s.company}><Text style={s.small}>Selected company</Text>
      <Action label={companies.find(c => String(c.id) === companyId)?.name || 'Select company'} disabled={busy} onPress={() => setPicking(true)} /></View>
    {companyError ? <View style={s.card}><Text style={s.error}>{companyError}</Text></View> : companyId ?
      <Workspace key={companyId} companyId={companyId} onBusy={setBusy} target={!target?.companyId || String(target.companyId) === companyId ? target : undefined} />
      : <Text style={s.message}>Select a company to open Performance.</Text>}
    <Modal visible={picking} transparent animationType="slide" onRequestClose={() => setPicking(false)}>
      <View style={s.overlay}><View style={s.sheet}><Text style={s.title}>Select company</Text><ScrollView>
        {companies.map(c => <Action key={String(c.id)} label={c.name || c.companyName || String(c.id)} onPress={() => {setCompanyError(''); setCompanyId(String(c.id)); setPicking(false);}} />)}
      </ScrollView><Action label="Close company selection" onPress={() => setPicking(false)} /></View></View>
    </Modal>
  </SafeAreaView>;
}

function Workspace({companyId, target, onBusy}: {companyId: string; target?: PerformanceTarget; onBusy: (busy: boolean) => void}) {
  const [overview, setOverview] = useState<any>(null);
  const [requests, setRequests] = useState<any[]>([]);
  const [record, setRecord] = useState<any>(null);
  const [tab, setTab] = useState<'JD' | 'KPIs' | 'Approvals'>(target?.tab || 'KPIs');
  const [search, setSearch] = useState('');
  const [pickingEmployee, setPickingEmployee] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [approvalError, setApprovalError] = useState('');
  const [saving, setSaving] = useState(false);
  const [jdVersion, setJdVersion] = useState<number>();
  const [kpiVersion, setKpiVersion] = useState<number>();
  const [items, setItems] = useState<any[]>([]);
  const [editingRevision, setEditingRevision] = useState(false);
  const [progressNotes, setProgressNotes] = useState<Record<string, string>>({});
  const [decision, setDecision] = useState<{action: string; values?: any; title: string; reason?: boolean} | null>(null);
  const [comment, setComment] = useState('');
  const mounted = useRef(true);
  const serial = useRef(0);
  const lock = useRef(false);
  const current = useRef<any>(null);
  useEffect(() => {mounted.current = true; return () => {mounted.current = false; serial.current++;};}, []);
  useEffect(() => {current.current = record; setItems(record?.cycle?.draft?.items || publishedVersions(record?.cycle?.approved)[0]?.items || []); setEditingRevision(false); setProgressNotes({}); setJdVersion(undefined); setKpiVersion(undefined);}, [record]);

  const load = useCallback(async (employeeId?: number, cycleId?: string) => {
    if (lock.current) return;
    const ticket = ++serial.current;
    setLoading(true); setError(''); setRecord(null); current.current = null; setDecision(null);
    try {
      const data = await api.performanceOverview(companyId);
      if (!mounted.current || ticket !== serial.current) return;
      setOverview(data);
      if (data.editor === true) {
        try {
          const inbox = await api.performanceApprovals(companyId);
          if (!mounted.current || ticket !== serial.current) return;
          setRequests(inbox.requests || []); setApprovalError('');
        } catch (e: any) {if (mounted.current && ticket === serial.current) {setRequests([]); setApprovalError(e.message || 'Unable to load approvals.');}}
      } else {setRequests([]); setApprovalError(''); setTab(old => old === 'Approvals' ? 'KPIs' : old);}
      const id = employeeId || data.selfId;
      if (id) {
        const next = await api.performanceRecord(companyId, id, cycleId);
        if (mounted.current && ticket === serial.current) {setRecord(next); current.current = next;}
      }
    } catch (e: any) {if (mounted.current && ticket === serial.current) {setError(e.message || 'Unable to load Performance.'); setOverview(null); setRequests([]);}}
    finally {if (mounted.current && ticket === serial.current) setLoading(false);}
  }, [companyId]);
  useEffect(() => {load(target?.employeeId);}, [load, target?.employeeId]);

  async function mutate() {
    if (lock.current || !decision || !record || loading) return;
    if (decision.reason && !comment.trim()) {Alert.alert('Reason required', 'Explain the changes needed.'); return;}
    lock.current = true; setSaving(true); onBusy(true);
    const snapshot = record;
    try {
      const next = await api.performanceAction(companyId, snapshot.id, decision.action, snapshot.revision,
        {cycleId: snapshot.settings.id, ...decision.values, ...(decision.reason ? {comment: comment.trim()} : {})});
      if (!mounted.current) return;
      setRecord(next); current.current = next; setDecision(null); setComment('');
      if (overview?.editor) {
        // Never leave a successful decision displayed as a pending, actionable request.
        setRequests(old => old.filter(r => String(r.employeeId || r.id) !== String(snapshot.id)));
        try {const inbox = await api.performanceApprovals(companyId); if (mounted.current) {setRequests(inbox.requests || []); setApprovalError('');}}
        catch {if (mounted.current) {setRequests([]); setApprovalError('Saved successfully. Refresh to reload the approvals inbox.');}}
      }
    } catch (e: any) {
      if (mounted.current) {
        setDecision(null);
        Alert.alert('Performance', e.message || 'Unable to save.');
        // Never resubmit a stale decision automatically, or leave stale permission buttons enabled.
        setRecord(null); current.current = null; setRequests([]); setError('Refresh this record before trying again.');
      }
    } finally {lock.current = false; if (mounted.current) {setSaving(false); onBusy(false);}}
  }
  function confirm(action: string, title: string, values?: any, reason = false) {setComment(''); setDecision({action, title, values, reason});}
  async function exportKpis() {
    if (lock.current || !record) return;
    lock.current = true; setSaving(true); onBusy(true);
    try {
      const message = await downloadPerformanceKpis(companyId, record.id, record.settings.id, () => mounted.current);
      if (mounted.current && message) Alert.alert('Export KPIs', message);
    } catch (e: any) {if (mounted.current) Alert.alert('Export KPIs', e.message || 'Unable to export KPIs.');}
    finally {lock.current = false; if (mounted.current) {setSaving(false); onBusy(false);}}
  }
  const jdVersions = publishedVersions(record?.jd);
  const jd = jdVersions.find(v => v.version === jdVersion) || jdVersions[0];
  const kpiVersions = publishedVersions(record?.cycle?.approved);
  const kpis = kpiVersions.find(v => v.version === kpiVersion) || kpiVersions[0];
  const own = record?.own === true;
  const editable = canEditKpis(record);
  const customWeights = record?.cycle?.draft?.custom ?? kpiVersions[0]?.custom ?? false;
  const busy = saving || loading;
  const period = record?.settings;

  return <>
    <View style={s.tabs}>{(['JD', 'KPIs', ...(overview?.editor === true ? ['Approvals'] : [])] as const).map(name =>
      <Action key={name} label={name} selected={tab === name} disabled={busy} onPress={() => setTab(name as any)} />)}</View>
    <ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled" refreshControl={<RefreshControl refreshing={loading} onRefresh={() => load(current.current?.id, current.current?.settings?.id)} />}>
      {loading && <ActivityIndicator color={colors.primary} />}
      {!!error && <View style={s.card}><Text accessibilityRole="alert" style={s.error}>{error}</Text><Action label="Retry Performance" onPress={() => load(target?.employeeId)} disabled={busy} /></View>}
      {overview?.editor === true && tab !== 'Approvals' && <View style={s.card}>
        <Action label={pickingEmployee ? 'Close employee selection' : 'Select employee'} disabled={busy} onPress={() => setPickingEmployee(old => !old)} />
        {pickingEmployee && <><TextInput accessibilityLabel="Search employees" value={search} onChangeText={setSearch} placeholder="Search employee, designation or department" style={s.input} />
          {(overview.employees || []).filter((e: any) => `${e.name} ${e.designation} ${e.department}`.toLowerCase().includes(search.toLowerCase())).map((e: any) =>
            <Action key={e.id} label={`${e.name} · ${e.designation || 'Employee'}`} selected={record?.id === e.id} disabled={busy} onPress={() => {setPickingEmployee(false); load(e.id);}} />)}</>}
      </View>}
      {tab === 'Approvals' && <View style={s.card}><Text style={s.heading}>KPI approvals</Text>
        {!!approvalError && <Text style={s.error}>{approvalError}</Text>}
        {!requests.length && !loading && !approvalError && <Text style={s.small}>No pending KPI submissions for this company.</Text>}
        {requests.map(r => <View key={`${r.employeeId}-${r.cycleId}`} style={s.row}>
          <Text style={s.heading}>{r.name}</Text><Text style={s.small}>{r.period?.start} – {r.period?.end}</Text>
          <Text style={s.body}>{r.decisionHint || `Awaiting ${r.approver || 'review'}`}</Text>
          <Action label={`Review KPIs · ${r.name}`} disabled={busy} onPress={() => {setTab('KPIs'); load(r.employeeId || r.id, r.cycleId);}} />
        </View>)}
      </View>}
      {record && tab !== 'Approvals' && <>
        <View style={s.card}><Text style={s.title}>{record.name}</Text><Text style={s.body}>{record.designation} · {record.department}</Text>
          <Text style={s.small}>Reporting manager: {record.manager || 'Not assigned'}</Text>
          <Text style={s.small}>Cycle: {period?.start} – {period?.end}{record.currentCycle ? ' · Current' : ' · History'}</Text>
          <View style={s.tabs}>{(record.cycles || []).map((c: any) => <Action key={c.id} label={`${c.start} – ${c.end}`} disabled={busy} selected={period?.id === c.id} onPress={() => load(record.id, c.id)} />)}</View>
        </View>
        {tab === 'JD' && <View style={s.card}><Text style={s.heading}>Published job description</Text>
          {!jd && <Text style={s.body}>No published JD assigned yet.</Text>}
          <View style={s.tabs}>{jdVersions.map(v => <Action key={v.version} label={`JD v${v.version}`} selected={jd?.version === v.version} disabled={busy} onPress={() => setJdVersion(v.version)} />)}</View>
          {jd && <><Text style={s.small}>Published {jd.at}{jd.masterVersion ? ` · Master JD v${jd.masterVersion}` : ''}</Text>
            {jd.fields?.documentText ? <Text selectable style={s.body}>{jd.fields.documentText}</Text> : Object.entries(jd.fields || {}).filter(([key, value]) => !!value && typeof value === 'string' && key !== 'reportingManagerId').map(([key, value]) =>
              <View key={key} style={s.row}><Text style={s.heading}>{jdLabels[key] || key.replace(/([A-Z])/g, ' $1')}</Text><Text selectable style={s.body}>{String(value)}</Text></View>)}
            {jd.fields?.documentText && !!jd.fields?.reportingTo && <Text style={s.body}>Reporting to: {jd.fields.reportingTo}</Text>}
            <Text style={s.small}>{jd.acknowledgement ? 'Acknowledged' : 'Awaiting employee acknowledgement'}</Text>
            {own && jd.version === jdVersions[0]?.version && !jd.acknowledgement && <Action label="Acknowledge JD" disabled={busy} onPress={() => confirm('jd-acknowledge', `Acknowledge published JD v${jd.version}?`, {version: jd.version})} />}
          </>}
        </View>}
        {tab === 'KPIs' && <>
          <View style={s.card}><Text style={s.heading}>KPIs & performance · {label(record.cycle?.status)}</Text>
            {!!kpiVersions.length && <Text style={s.small}>Approved v{kpiVersions[0].version} stays active until a proposed revision is approved.</Text>}
            {!!kpiVersions.length && editable && !editingRevision && <Action label={record.cycle?.draft ? 'Review KPI revision' : 'Add or revise KPIs'} disabled={busy || kpis?.version !== kpiVersions[0]?.version} onPress={() => setEditingRevision(true)} />}
            {!!kpiVersions.length && record.cycle?.draft && editable && <Action label="Discard revision draft" disabled={busy} onPress={() => confirm('kpi-discard', 'Discard proposed changes? Approved KPIs and history will remain unchanged.')} />}
            {!!kpiVersions.length && <Action label="Export KPIs" disabled={busy || kpis?.version !== kpiVersions[0]?.version} onPress={exportKpis} />}
            {!!kpiVersions.length && kpis?.version !== kpiVersions[0]?.version && <Text style={s.small}>Select the latest approved KPI version to export this cycle’s workbook.</Text>}
            <View style={s.tabs}>{kpiVersions.map(v => <Action key={v.version} label={`KPI v${v.version}`} selected={kpis?.version === v.version} disabled={busy} onPress={() => setKpiVersion(v.version)} />)}</View>
            {!kpis && <Text style={s.small}>No approved KPIs for this cycle.</Text>}
            {(kpis?.items || []).map((item: any) => {
              const progress = currentProgress(record.cycle, kpis.version, item.id);
              return <View key={item.id} style={s.row}><Text style={s.heading}>{item.description}</Text><Text selectable style={s.body}>{item.target}</Text><KpiDates item={item} period={period} />
                <Text style={s.badge}>{label(progress?.status || 'NOT_UPDATED')}</Text><Text style={s.small}>{progress?.comment || 'No evidence / comments yet'}{progress?.date ? ` · ${progress.date}` : ''}</Text>
                {!editingRevision && record.managerEdit === true && record.currentCycle === true && record.cycle?.review?.status !== 'RELEASED' && kpis.version === kpiVersions[0]?.version && <>
                  <TextInput accessibilityLabel={`Evidence for ${item.description}`} value={progressNotes[item.id] || ''} onChangeText={text => setProgressNotes(old => ({...old, [item.id]: text}))} placeholder="Evidence / comments (optional)" maxLength={3000} style={s.input} />
                  <View style={s.tabs}>{['ON_TRACK', 'AT_RISK', 'OFF_TRACK'].map(status => <Action key={status} label={label(status)} disabled={busy} onPress={() => confirm('progress', `Update ${item.description} to ${label(status)}?`, {id: item.id, status, comment: progressNotes[item.id] || ''})} />)}</View>
                </>}
              </View>;
            })}
            {kpis && <><Text style={s.small}>{kpis.acknowledgement ? 'Acknowledged by employee' : 'Awaiting employee acknowledgement'}</Text>
              {own && !kpis.acknowledgement && kpis.version === kpiVersions[0]?.version && <Action label="Acknowledge KPIs" disabled={busy} onPress={() => confirm('kpi-acknowledge', `Acknowledge approved KPIs v${kpis.version}?`, {version: kpis.version})} />}</>}
          </View>
          {!own && !!record.cycle?.draft && !editable && <View style={s.card}><Text style={s.heading}>Submitted KPI plan</Text>
            {(record.cycle.draft.items || []).map((item: any) => <View key={item.id} style={s.row}><Text style={s.heading}>{item.description}</Text><Text style={s.body}>{item.target}</Text><KpiDates item={item} period={period} /></View>)}
          </View>}
          {editable && (!kpiVersions.length || editingRevision) && <View style={s.card}><Text style={s.heading}>{kpiVersions.length ? 'Proposed KPI revision' : 'KPI draft'}</Text>
            {editingRevision && <Action label="Cancel revision editing" disabled={busy} onPress={() => {setItems(record.cycle?.draft?.items || kpiVersions[0]?.items || []); setEditingRevision(false);}} />}
            {!!record.cycle?.changeComment && <Text style={s.error}>Changes requested: {record.cycle.changeComment}</Text>}
            {items.map((item, index) => <View key={item.id || index} style={s.row}>
              <TextInput accessibilityLabel={`KPI description ${index + 1}`} style={s.input} placeholder="KPI description" value={item.description} maxLength={280} onChangeText={text => setItems(old => old.map((i, n) => n === index ? {...i, description: text} : i))} />
              <TextInput accessibilityLabel={`KPI target ${index + 1}`} style={s.input} placeholder="Agreed target / measure" multiline value={item.target} maxLength={3000} onChangeText={text => setItems(old => old.map((i, n) => n === index ? {...i, target: text} : i))} />
              <TeamDateField label={`KPI ${index + 1} start date`} value={item.startDate || period.start} minDate={period.start} maxDate={item.deadline || period.end} onChange={date => setItems(old => old.map((i,n) => n === index ? {...i,startDate:date} : i))} />
              <TeamDateField label={`KPI ${index + 1} deadline`} value={item.deadline || period.end} minDate={item.startDate || period.start} maxDate={period.end} onChange={date => setItems(old => old.map((i,n) => n === index ? {...i,deadline:date} : i))} />
              {kpiVersions[0]?.items?.some((prior: any) => prior.id === item.id && (item.deadline || period.end) > (prior.deadline || period.end)) && <><Text style={s.small}>This extension requires a reason and approval. The current deadline remains active until approval.</Text><TextInput accessibilityLabel={`KPI ${index + 1} extension reason`} style={s.input} multiline maxLength={3000} placeholder="Reason for extending the deadline (required)" value={item.extensionReason || ''} onChangeText={text => setItems(old => old.map((i,n) => n === index ? {...i,extensionReason:text} : i))} /></>}
              {customWeights && <><Text style={s.small}>Weight (%) · all weights must total 100%</Text><TextInput accessibilityLabel={`KPI weight ${index + 1}`} style={s.input} keyboardType="decimal-pad" value={String(item.weight ?? '')} onChangeText={text => setItems(old => old.map((i, n) => n === index ? {...i, weight: Number(text)} : i))} /></>}
              {item.confirmationRequired && <Action label={`Confirm suggested measure ${index + 1}`} disabled={busy} onPress={() => setItems(old => old.map((i, n) => n === index ? {...i, confirmationRequired: false} : i))} />}
              <Action label={`Remove KPI ${index + 1}`} disabled={busy} onPress={() => setItems(old => old.filter((_, n) => n !== index))} />
            </View>)}
            <Action label="Add KPI" disabled={busy || items.length >= 30} onPress={() => setItems(old => [...old, {id: `mobile-${Date.now()}-${old.length}`, description: '', target: ''}])} />
            <Action label="Save KPI draft" disabled={busy || !items.length} onPress={() => confirm('kpi-save', 'Save this KPI draft?', {custom: !!customWeights, items})} />
            <Action label="Submit KPIs for approval" disabled={busy || !record.managerId || !items.length || !validKpiSchedule(items,period,kpiVersions[0]?.items) || items.some(i => !i.description?.trim() || !i.target?.trim() || i.confirmationRequired) || (!!customWeights && Math.abs(items.reduce((sum, i) => sum + (Number(i.weight) || 0), 0) - 100) > 0.00001)} onPress={() => confirm('kpi-submit', 'Submit this KPI plan for approval?', {custom: !!customWeights, items})} />
            {!record.managerId && <Text style={s.small}>Assign a reporting manager on the employee profile before submitting.</Text>}
          </View>}
          {!own && record.currentCycle === true && record.cycle?.status === 'SUBMITTED' && record.canDecide === true && <View style={s.card}><Text style={s.heading}>Approval decision</Text>
            <Action label="Approve KPIs" disabled={busy} onPress={() => confirm('kpi-approve', 'Approve this submitted KPI plan?')} />
            <Action label="Request KPI changes" disabled={busy} onPress={() => confirm('kpi-request-changes', 'Request changes to this KPI plan?', undefined, true)} />
          </View>}
          {!!record.cycle?.approvalEvents?.length && <View style={s.card}><Text style={s.heading}>Approval history</Text>
            {record.cycle.approvalEvents.map((e: any, i: number) => <View style={s.row} key={i}><Text style={s.body}>{label(e.action)} · {e.actorName || e.role || 'Reviewer'}</Text><Text style={s.small}>{e.at}{e.comment ? `\n${e.comment}` : ''}</Text></View>)}
          </View>}
        </>}
      </>}
      {!record && !loading && !error && tab !== 'Approvals' && <Text style={s.message}>Select an employee to view their published JD and KPIs.</Text>}
    </ScrollView>
    <Modal visible={!!decision} transparent animationType="fade" onRequestClose={() => {if (!saving) setDecision(null);}}>
      <View style={s.overlay}><View style={s.sheet}><Text style={s.heading}>{decision?.title}</Text>
        {decision?.reason && <TextInput accessibilityLabel="Reason for KPI changes" value={comment} onChangeText={setComment} editable={!saving} maxLength={3000} multiline placeholder="Describe the changes required" style={s.input} />}
        {saving && <ActivityIndicator color={colors.primary} />}
        <Action label="Confirm Performance action" disabled={saving} onPress={mutate} />
        <Action label="Cancel Performance action" disabled={saving} onPress={() => setDecision(null)} />
      </View></View>
    </Modal>
  </>;
}

function KpiDates({item, period}: {item: any; period: any}) {
  return <><Text style={s.small}>Start: {item.startDate || period?.start || 'Cycle start'} · Deadline: {item.deadline || period?.end || 'Cycle end'}</Text>
    {!!item.originalDeadline && item.originalDeadline !== item.deadline && <Text style={s.small}>Original deadline: {item.originalDeadline}</Text>}
    {!!item.previousDeadline && <Text style={s.small}>Extended from {item.previousDeadline} · Reason: {item.extensionReason}</Text>}</>;
}

const s = StyleSheet.create({
  screen: {flex: 1, backgroundColor: colors.background},
  company: {paddingHorizontal: 16, paddingTop: 12},
  title: {fontSize: 19, fontFamily: fonts.semibold, color: colors.text, letterSpacing: -0.2},
  heading: {fontSize: 15.5, fontFamily: fonts.semibold, color: colors.text},
  body: {fontSize: 14, lineHeight: 21, fontFamily: fonts.regular, color: colors.textMid, marginVertical: 4},
  small: {fontSize: 12.5, lineHeight: 18, fontFamily: fonts.regular, color: colors.muted},
  badge: {color: colors.primaryDark, fontSize: 12.5, fontFamily: fonts.semibold, marginVertical: 5},
  tabs: {flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: 16, paddingVertical: 10},
  content: {padding: 16, paddingTop: 4, paddingBottom: 40, gap: 12},
  card: {padding: 16, borderRadius: 16, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.white, gap: 8},
  row: {borderTopWidth: 1, borderColor: colors.border, paddingTop: 12, marginTop: 4, gap: 6},
  button: {minHeight: 42, justifyContent: 'center', paddingHorizontal: 14, paddingVertical: 9, borderRadius: 11, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.white, marginVertical: 3},
  buttonText: {fontSize: 13.5, fontFamily: fonts.semibold, color: colors.primaryDark},
  selected: {backgroundColor: colors.primary, borderColor: colors.primary},
  selectedText: {color: colors.white},
  disabled: {opacity: 0.45},
  input: {minHeight: 46, borderRadius: 12, borderWidth: 1, borderColor: colors.borderDark, padding: 12, fontSize: 14, fontFamily: fonts.regular, color: colors.text, backgroundColor: colors.white},
  error: {color: colors.danger, fontSize: 13.5, fontFamily: fonts.medium, lineHeight: 20},
  message: {padding: 20, fontSize: 13.5, fontFamily: fonts.regular, color: colors.muted},
  overlay: {flex: 1, backgroundColor: 'rgba(15,23,42,0.45)', justifyContent: 'center', padding: 20},
  sheet: {backgroundColor: colors.white, borderRadius: 20, padding: 20, maxHeight: '85%', gap: 12},
});
