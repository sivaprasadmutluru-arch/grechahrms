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
import {
  activeCycleMeta,
  canEditKpis,
  canUpdateKpiProgress,
  configuredProgressStatuses,
  currentProgress,
  overallKpiProgressPct,
  PerformanceTarget,
  progressHistory,
  publishedVersions,
  validKpiSchedule,
} from '../utils/performance';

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
  const [tab, setTab] = useState<'JD' | 'KPIs' | 'Review' | 'Approvals'>(target?.tab || 'KPIs');
  const [selectedCycleId, setSelectedCycleId] = useState('');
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
  const [progressPcts, setProgressPcts] = useState<Record<string, string>>({});
  const [expandedHistory, setExpandedHistory] = useState<Record<string, boolean>>({});
  const [reviewRatings, setReviewRatings] = useState<Record<string, {rating?: number; comment?: string}>>({});
  const [reviewRecommendation, setReviewRecommendation] = useState<number>(0);
  const [reviewAckComment, setReviewAckComment] = useState('');
  const [finalRating, setFinalRating] = useState<number>(0);
  const [calibrationReason, setCalibrationReason] = useState('');
  const [cycleOutcome, setCycleOutcome] = useState<'COMPLETED' | 'FAILED'>('COMPLETED');
  const [carryForwardIds, setCarryForwardIds] = useState<string[]>([]);
  const [decision, setDecision] = useState<{action: string; values?: any; title: string; reason?: boolean} | null>(null);
  const [comment, setComment] = useState('');
  const mounted = useRef(true);
  const serial = useRef(0);
  const lock = useRef(false);
  const current = useRef<any>(null);
  useEffect(() => {mounted.current = true; return () => {mounted.current = false; serial.current++;};}, []);
  useEffect(() => {
    current.current = record;
    setItems(record?.cycle?.draft?.items || publishedVersions(record?.cycle?.approved)[0]?.items || []);
    setEditingRevision(false);
    setProgressNotes({});
    setProgressPcts({});
    setExpandedHistory({});
    setJdVersion(undefined);
    setKpiVersion(undefined);
    const rev = record?.cycle?.review;
    setReviewRatings(rev?.ratings || {});
    setReviewRecommendation(Number(rev?.recommendation || 0));
    setReviewAckComment('');
    setFinalRating(Number(rev?.finalRating || rev?.recommendation || 2));
    setCalibrationReason(rev?.calibrationReason || '');
    setCycleOutcome(rev?.cycleOutcome === 'FAILED' ? 'FAILED' : 'COMPLETED');
    setCarryForwardIds(Array.isArray(rev?.carryForwardKpiIds) ? rev.carryForwardKpiIds : []);
  }, [record]);

  const load = useCallback(async (employeeId?: number, cycleId?: string) => {
    if (lock.current) return;
    const ticket = ++serial.current;
    setLoading(true); setError(''); setRecord(null); current.current = null; setDecision(null);
    try {
      const data = cycleId ? await api.performanceOverview(companyId, cycleId) : await api.performanceOverview(companyId);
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
  const progressEditable = canUpdateKpiProgress(record);
  const customWeights = record?.cycle?.draft?.custom ?? kpiVersions[0]?.custom ?? false;
  const busy = saving || loading;
  const period = record?.settings;
  const cycleMeta = activeCycleMeta(overview, selectedCycleId);
  const employeesList = Array.isArray(overview?.employees) ? overview.employees : [];
  const activeKpiEmployees = employeesList.filter((e: any) => ['APPROVED', 'ACKNOWLEDGED'].includes(e.kpiStatus)).length;
  const overdueEmployees = employeesList.filter((e: any) => e.overdue).length;
  const overallPct = kpis ? overallKpiProgressPct(record?.cycle, kpis.version, kpis.items || [], period) : 0;
  const statusOptions = configuredProgressStatuses(period, own && record?.managerEdit !== true);
  const showPct = period?.showProgressPercentage !== false;
  const ratingsEnabled = period?.enableRatings !== false;
  const reviewObj = record?.cycle?.review;
  const reviewStatus = reviewObj?.status || 'NOT_STARTED';
  const reviewItems = reviewObj?.snapshot?.items || kpiVersions[0]?.items || [];

  return <>
    <View style={s.tabs}>{(['JD', 'KPIs', 'Review', ...(overview?.editor === true ? ['Approvals'] : [])] as const).map(name =>
      <Action key={name} label={name} selected={tab === name} disabled={busy} onPress={() => setTab(name as any)} />)}</View>
    <ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled" refreshControl={<RefreshControl refreshing={loading} onRefresh={() => load(current.current?.id, current.current?.settings?.id || selectedCycleId || undefined)} />}>
      {loading && <ActivityIndicator color={colors.primary} />}
      {!!error && <View style={s.card}><Text accessibilityRole="alert" style={s.error}>{error}</Text><Action label="Retry Performance" onPress={() => load(target?.employeeId)} disabled={busy} /></View>}
      {!!cycleMeta.cur && <View style={s.cycleBar}>
        <View style={s.cycleBadge}><Text style={s.cycleBadgeText}>{cycleMeta.cur.label}</Text></View>
        {cycleMeta.cycles.length > 1 && <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.cycleChips}>
          {cycleMeta.cycles.map((c: any) => (
            <Pressable key={c.id} disabled={busy} onPress={() => {setSelectedCycleId(c.id); load(current.current?.id, c.id);}}
              style={[s.cycleChip, cycleMeta.activeId === c.id && s.cycleChipActive]}>
              <Text style={[s.cycleChipText, cycleMeta.activeId === c.id && s.cycleChipTextActive]}>{c.shortLabel || c.label}</Text>
            </Pressable>
          ))}
        </ScrollView>}
      </View>}
      {overview?.editor === true && tab !== 'Approvals' && <>
        <View style={s.summaryRow}>
          <View style={s.summaryCard}><Text style={s.summaryLabel}>Employees</Text><Text style={s.summaryValue}>{employeesList.length}</Text></View>
          <View style={s.summaryCard}><Text style={s.summaryLabel}>Active KPIs</Text><Text style={[s.summaryValue, {color: '#15803D'}]}>{activeKpiEmployees}/{employeesList.length}</Text></View>
          <View style={s.summaryCard}><Text style={s.summaryLabel}>Overdue</Text><Text style={[s.summaryValue, {color: overdueEmployees > 0 ? '#DC2626' : colors.text}]}>{overdueEmployees}</Text></View>
        </View>
        <View style={s.card}>
          <Action label={pickingEmployee ? 'Close employee selection' : 'Select employee'} disabled={busy} onPress={() => setPickingEmployee(old => !old)} />
          {pickingEmployee && <><TextInput accessibilityLabel="Search employees" value={search} onChangeText={setSearch} placeholder="Search employee, designation or department" style={s.input} />
            {employeesList.filter((e: any) => `${e.name} ${e.designation} ${e.department} ${e.manager || ''}`.toLowerCase().includes(search.toLowerCase())).map((e: any) => (
              <Pressable key={e.id} disabled={busy} onPress={() => {setPickingEmployee(false); load(e.id, selectedCycleId || undefined);}}
                style={[s.empRow, record?.id === e.id && s.empRowSelected]}>
                <View style={{flex: 1}}>
                  <Text style={s.heading}>{e.name} · {e.designation || 'Employee'}</Text>
                  <Text style={s.small}>Reports to {e.manager || 'Not assigned'} · {label(e.kpiStatus)}</Text>
                </View>
                {typeof e.overallProgressPct === 'number' && <Text style={s.pctPill}>{e.overallProgressPct}%</Text>}
              </Pressable>
            ))}</>}
        </View>
      </>}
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
            {!!kpis && showPct && <View style={s.overallBox}>
              <View style={s.overallHeader}><Text style={s.small}>Overall progress</Text><Text style={s.pctPill}>{overallPct}%</Text></View>
              <View style={s.progressTrack}><View style={[s.progressFill, {width: `${Math.min(100, Math.max(0, overallPct))}%`}]} /></View>
            </View>}
            {!!kpiVersions.length && <Text style={s.small}>Approved v{kpiVersions[0].version} stays active until a proposed revision is approved.</Text>}
            {!!kpiVersions.length && editable && !editingRevision && <Action label={record.cycle?.draft ? 'Review KPI revision' : 'Add or revise KPIs'} disabled={busy || kpis?.version !== kpiVersions[0]?.version} onPress={() => setEditingRevision(true)} />}
            {!!kpiVersions.length && record.cycle?.draft && editable && <Action label="Discard revision draft" disabled={busy} onPress={() => confirm('kpi-discard', 'Discard proposed changes? Approved KPIs and history will remain unchanged.')} />}
            {!!kpiVersions.length && <Action label="Export KPIs" disabled={busy || kpis?.version !== kpiVersions[0]?.version} onPress={exportKpis} />}
            {!!kpiVersions.length && kpis?.version !== kpiVersions[0]?.version && <Text style={s.small}>Select the latest approved KPI version to export this cycle’s workbook.</Text>}
            <View style={s.tabs}>{kpiVersions.map(v => <Action key={v.version} label={`KPI v${v.version}`} selected={kpis?.version === v.version} disabled={busy} onPress={() => setKpiVersion(v.version)} />)}</View>
            {!kpis && <Text style={s.small}>No approved KPIs for this cycle.</Text>}
            {(kpis?.items || []).map((item: any) => {
              const progress = currentProgress(record.cycle, kpis.version, item.id);
              const history = progressHistory(record.cycle, kpis.version, item.id);
              const itemPct = progress?.status === 'NOT_STARTED' ? 0 : (typeof progress?.progressPercent === 'number' ? progress.progressPercent : (progress?.status === 'COMPLETED' ? 100 : 0));
              const showHist = !!expandedHistory[item.id];
              return <View key={item.id} style={s.row}>
                <View style={s.kpiTopRow}>
                  <Text style={[s.heading, {flex: 1}]}>{item.description}</Text>
                  {!!item.carriedForwardFrom && <View style={s.cfBadge}><Text style={s.cfBadgeText}>Carried forward</Text></View>}
                </View>
                <Text selectable style={s.body}>{item.target}</Text>
                <KpiDates item={item} period={period} />
                <View style={s.statusLine}>
                  <Text style={s.badge}>{progress?.statusLabel || label(progress?.status || 'NOT_STARTED')}{showPct ? ` · ${itemPct}%` : ''}</Text>
                  {history.length > 0 && <Pressable onPress={() => setExpandedHistory(old => ({...old, [item.id]: !old[item.id]}))}>
                    <Text style={s.historyLink}>{showHist ? 'Hide history' : `History (${history.length})`}</Text>
                  </Pressable>}
                </View>
                <Text style={s.small}>{progress?.comment || 'No evidence / comments yet'}{progress?.date ? ` · ${progress.date}` : ''}{progress?.actorRole ? ` · ${progress.actorRole === 'EMPLOYEE' ? 'Employee' : 'Reporting Manager'}` : ''}</Text>
                {showHist && <View style={s.historyList}>
                  {history.map((h: any, idx: number) => (
                    <View key={idx} style={s.historyItem}>
                      <Text style={s.small}><Text style={s.historyActor}>{h.actorRole === 'EMPLOYEE' ? 'Employee' : 'Reporting Manager'}</Text>{h.actorName ? ` (${h.actorName})` : ''} · {h.date || h.at?.slice(0, 10) || ''}</Text>
                      <Text style={s.small}>{h.statusLabel || label(h.status)}{typeof h.progressPercent === 'number' ? ` · ${h.progressPercent}%` : ''}{h.comment ? ` — ${h.comment}` : ''}</Text>
                    </View>
                  ))}
                </View>}
                {!editingRevision && progressEditable && kpis.version === kpiVersions[0]?.version && <>
                  {showPct && <TextInput accessibilityLabel={`Progress percent for ${item.description}`} value={progressPcts[item.id] ?? (typeof progress?.progressPercent === 'number' ? String(progress.progressPercent) : '')}
                    onChangeText={text => setProgressPcts(old => ({...old, [item.id]: text.replace(/[^0-9]/g, '')}))} placeholder="Progress % (0-100)" keyboardType="number-pad" maxLength={3} style={s.input} />}
                  <TextInput accessibilityLabel={`Evidence for ${item.description}`} value={progressNotes[item.id] || ''} onChangeText={text => setProgressNotes(old => ({...old, [item.id]: text}))} placeholder="Evidence / comments or blockers" maxLength={3000} style={s.input} />
                  <View style={s.tabs}>{statusOptions.map(st => {
                    const parsedPct = progressPcts[item.id] !== undefined && progressPcts[item.id] !== '' ? Math.min(100, Math.max(0, Number(progressPcts[item.id]))) : undefined;
                    return <Action key={st.code} label={label(st.code)} disabled={busy} onPress={() => confirm('progress', `Update ${item.description} to ${st.label}?`, {
                      id: item.id,
                      status: st.code,
                      comment: progressNotes[item.id] || '',
                      ...(showPct && parsedPct !== undefined ? {progressPercent: parsedPct} : {}),
                    })} />;
                  })}</View>
                </>}
              </View>;
            })}
            {kpis && <><Text style={s.small}>{kpis.acknowledgement ? `Accepted by employee${kpis.acknowledgement.at ? ` on ${kpis.acknowledgement.at.slice(0, 10)}` : ''}` : 'Awaiting employee acceptance'}</Text>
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
        {tab === 'Review' && <View style={s.card}>
          <Text style={s.heading}>Performance review · {label(reviewStatus)}</Text>
          {!!period?.reviewDate && <Text style={s.small}>HR review window: {period.reviewDate}{period.reviewEndDate && period.reviewEndDate !== period.reviewDate ? ` – ${period.reviewEndDate}` : ''}</Text>}
          {!reviewItems.length && <Text style={s.small}>Approve KPIs before starting the performance review.</Text>}
          {!!reviewItems.length && !own && record.managerEdit === true && record.reviewOpen === true && <>
            <Text style={s.small}>Rate each KPI and add review evidence, then save draft or submit to HR.</Text>
            {reviewItems.map((item: any) => {
              const cur = reviewRatings[item.id] || {};
              return <View key={item.id} style={s.row}>
                <Text style={s.heading}>{item.description}</Text>
                <Text style={s.small}>{item.target}</Text>
                {ratingsEnabled && <View style={s.tabs}>
                  {[1, 2, 3].map(val => (
                    <Action key={val} label={`${val} · ${val === 1 ? 'Developing' : val === 2 ? 'Meets' : 'Exceeds'}`}
                      selected={cur.rating === val} disabled={busy}
                      onPress={() => setReviewRatings(old => ({...old, [item.id]: {...old[item.id], rating: val}}))} />
                  ))}
                </View>}
                <TextInput accessibilityLabel={`Review comment for ${item.description}`} style={s.input} multiline maxLength={3000}
                  placeholder="Review evidence / comments" value={cur.comment || ''}
                  onChangeText={text => setReviewRatings(old => ({...old, [item.id]: {...old[item.id], comment: text}}))} />
              </View>;
            })}
            {ratingsEnabled && <>
              <Text style={s.small}>Manager overall recommendation (optional)</Text>
              <View style={s.tabs}>{[1, 2, 3].map(val => (
                <Action key={val} label={`Recommend ${val}`} selected={reviewRecommendation === val} disabled={busy}
                  onPress={() => setReviewRecommendation(old => old === val ? 0 : val)} />
              ))}</View>
            </>}
            <Action label="Save review draft" disabled={busy} onPress={() => confirm('review-save', 'Save this performance review draft?', {ratings: reviewRatings, ...(reviewRecommendation > 0 ? {recommendation: reviewRecommendation} : {})})} />
            <Action label="Submit review to HR" disabled={busy} onPress={() => confirm('review-submit', 'Submit this performance review to HR for approval?', {ratings: reviewRatings, ...(reviewRecommendation > 0 ? {recommendation: reviewRecommendation} : {})})} />
          </>}
          {reviewStatus === 'SUBMITTED' && record.canRelease === true && <>
            <Text style={s.small}>Submitted by reporting manager for HR calibration & approval.</Text>
            {reviewItems.map((item: any) => {
              const r = reviewObj?.ratings?.[item.id] || {};
              const dec = reviewObj?.kpiDecisions?.[item.id];
              const cfChecked = carryForwardIds.includes(item.id);
              return <View key={item.id} style={s.row}>
                <Text style={s.heading}>{item.description}</Text>
                {ratingsEnabled && !!r.rating && <Text style={s.badge}>Manager rating: {r.rating} / 3</Text>}
                {!!r.comment && <Text style={s.body}>{r.comment}</Text>}
                {period?.reviewApprovalMode === 'INDIVIDUAL' && <View style={s.tabs}>
                  <Action label={`Approve · ${item.description.slice(0, 18)}`} selected={dec?.decision === 'APPROVED'} disabled={busy}
                    onPress={() => confirm('review-kpi-decide', `Approve "${item.description}"?`, {kpiId: item.id, decision: 'APPROVED', note: ''})} />
                  {!!period?.carryForwardUnresolvedKpis && <Action label={`Not resolved · ${item.description.slice(0, 14)}`} selected={dec?.decision === 'NOT_RESOLVED'} disabled={busy}
                    onPress={() => confirm('review-kpi-decide', `Mark "${item.description}" as not resolved and carry forward?`, {kpiId: item.id, decision: 'NOT_RESOLVED', note: ''})} />}
                </View>}
                {!!period?.carryForwardUnresolvedKpis && period?.reviewApprovalMode !== 'INDIVIDUAL' && <Action
                  label={cfChecked ? 'Carry forward to next cycle ✓' : 'Mark carry forward to next cycle'}
                  selected={cfChecked} disabled={busy}
                  onPress={() => setCarryForwardIds(old => old.includes(item.id) ? old.filter(id => id !== item.id) : [...old, item.id])} />}
              </View>;
            })}
            {ratingsEnabled && <View style={s.row}>
              <Text style={s.small}>Final HR rating (1–3)</Text>
              <View style={s.tabs}>{[1, 2, 3].map(val => <Action key={val} label={`Final ${val}`} selected={finalRating === val} disabled={busy} onPress={() => setFinalRating(val)} />)}</View>
              <TextInput accessibilityLabel="Calibration note" style={s.input} placeholder="Calibration / HR notes (required if rating changed)" value={calibrationReason} onChangeText={setCalibrationReason} />
            </View>}
            <View style={s.row}>
              <Text style={s.small}>Cycle outcome</Text>
              <View style={s.tabs}>
                <Action label="Completed" selected={cycleOutcome === 'COMPLETED'} disabled={busy} onPress={() => setCycleOutcome('COMPLETED')} />
                <Action label="Not completed" selected={cycleOutcome === 'FAILED'} disabled={busy} onPress={() => setCycleOutcome('FAILED')} />
              </View>
            </View>
            <Action label="Approve & release review" disabled={busy} onPress={() => confirm('review-release', 'Approve and release this final review to the employee?', {
              ...(ratingsEnabled ? {finalRating, reason: calibrationReason} : {}),
              cycleOutcome,
              carryForwardKpiIds: carryForwardIds,
            })} />
            <Action label="Return review to manager" disabled={busy} onPress={() => confirm('review-return', 'Return this review to the reporting manager?', undefined, true)} />
          </>}
          {reviewStatus === 'RELEASED' && <>
            <View style={s.row}>
              <Text style={s.badge}>Outcome: {reviewObj?.cycleOutcome === 'FAILED' ? 'Not completed' : 'Completed'}{ratingsEnabled && reviewObj?.finalRating ? ` · Final rating ${reviewObj.finalRating}/3` : ''}</Text>
              {!!reviewObj?.calibrationReason && <Text style={s.small}>HR note: {reviewObj.calibrationReason}</Text>}
              {Array.isArray(reviewObj?.carryForwardKpiIds) && reviewObj.carryForwardKpiIds.length > 0 && <Text style={s.small}>{reviewObj.carryForwardKpiIds.length} unresolved KPI(s) carried forward to next cycle.</Text>}
            </View>
            {reviewItems.map((item: any) => {
              const r = reviewObj?.ratings?.[item.id] || {};
              return <View key={item.id} style={s.row}>
                <Text style={s.heading}>{item.description}</Text>
                {ratingsEnabled && !!r.rating && <Text style={s.badge}>Rating: {r.rating} / 3</Text>}
                {!!r.comment && <Text style={s.body}>{r.comment}</Text>}
              </View>;
            })}
            <View style={s.row}>
              <Text style={s.small}>{reviewObj?.acknowledgement ? `Acknowledged on ${reviewObj.acknowledgement.at?.slice(0, 10) || ''}${reviewObj.acknowledgement.comment ? ` — ${reviewObj.acknowledgement.comment}` : ''}` : 'Awaiting employee acknowledgement'}</Text>
              {own && !reviewObj?.acknowledgement && <>
                <TextInput accessibilityLabel="Review acknowledgement comment" style={s.input} placeholder="Add a comment (optional)" value={reviewAckComment} onChangeText={setReviewAckComment} maxLength={3000} />
                <Action label="Acknowledge review" disabled={busy} onPress={() => confirm('review-acknowledge', 'Acknowledge this final performance review?', {comment: reviewAckComment.trim()})} />
              </>}
            </View>
          </>}
          {reviewStatus === 'NOT_STARTED' && !record.reviewOpen && !!reviewItems.length && <Text style={s.small}>Formal review has not started yet.</Text>}
          {reviewStatus === 'SUBMITTED' && record.canRelease !== true && <Text style={s.small}>Submitted to HR for review and approval.</Text>}
        </View>}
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
  cycleBar: {flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap'},
  cycleBadge: {backgroundColor: '#EDE9FE', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999},
  cycleBadgeText: {fontSize: 12, fontFamily: fonts.semibold, color: '#6854E8'},
  cycleChips: {flexDirection: 'row', gap: 6},
  cycleChip: {paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.white},
  cycleChipActive: {backgroundColor: '#6854E8', borderColor: '#6854E8'},
  cycleChipText: {fontSize: 12, fontFamily: fonts.medium, color: colors.textMid},
  cycleChipTextActive: {color: colors.white},
  summaryRow: {flexDirection: 'row', gap: 8},
  summaryCard: {flex: 1, padding: 12, borderRadius: 14, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.white, gap: 2},
  summaryLabel: {fontSize: 11, fontFamily: fonts.semibold, color: colors.muted},
  summaryValue: {fontSize: 18, fontFamily: fonts.semibold, color: '#6854E8'},
  empRow: {flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12, borderRadius: 12, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.white, marginTop: 6},
  empRowSelected: {borderColor: '#6854E8', backgroundColor: '#F5F3FF'},
  pctPill: {fontSize: 12.5, fontFamily: fonts.semibold, color: '#6854E8'},
  overallBox: {gap: 6, padding: 10, borderRadius: 12, backgroundColor: '#F8FAFC', borderWidth: 1, borderColor: colors.border},
  overallHeader: {flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center'},
  progressTrack: {height: 6, borderRadius: 999, backgroundColor: '#E2E8F0', overflow: 'hidden'},
  progressFill: {height: 6, borderRadius: 999, backgroundColor: '#6854E8'},
  kpiTopRow: {flexDirection: 'row', alignItems: 'center', gap: 8},
  cfBadge: {backgroundColor: '#FEF3C7', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999},
  cfBadgeText: {fontSize: 11, fontFamily: fonts.semibold, color: '#B45309'},
  statusLine: {flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center'},
  historyLink: {fontSize: 12, fontFamily: fonts.semibold, color: '#6854E8'},
  historyList: {gap: 6, paddingLeft: 10, borderLeftWidth: 2, borderLeftColor: '#E2E8F0', marginVertical: 4},
  historyItem: {gap: 2},
  historyActor: {fontFamily: fonts.semibold, color: colors.text},
});
