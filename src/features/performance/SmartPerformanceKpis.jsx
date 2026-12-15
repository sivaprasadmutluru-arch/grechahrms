import { useEffect, useRef, useState } from 'react'
import Button from '../../components/common/Button'
import Modal from '../../components/common/Modal'
import api from '../../services/api'
import { DraftTools } from './SmartPerformanceLibrary'
import { apiError, base, control, dayText, Download, Empty, ExpandableTextarea, Field, latest, panel, Status } from './SmartPerformanceUi'
import { validKpiSchedule, kpiTargetLabels, performanceReviewLabels } from './performance-workspace'
import { performanceNextAction } from './performanceGuidance'

const DEFAULT_PROGRESS_STATUSES = [
  { code: 'NOT_STARTED', label: 'Not started', tone: 'slate', enabled: true, employeeAllowed: true, requiresComment: false, isCompleted: false, isAlert: false },
  { code: 'ON_TRACK', label: 'On track', tone: 'emerald', enabled: true, employeeAllowed: true, requiresComment: false, isCompleted: false, isAlert: false },
  { code: 'AT_RISK', label: 'At risk', tone: 'amber', enabled: true, employeeAllowed: true, requiresComment: false, isCompleted: false, isAlert: true },
  { code: 'COMPLETED', label: 'Completed', tone: 'emerald', enabled: true, employeeAllowed: true, requiresComment: false, isCompleted: true, isAlert: false },
  { code: 'NOT_COMPLETED', label: 'Not completed', tone: 'rose', enabled: true, employeeAllowed: true, requiresComment: false, isCompleted: false, isAlert: true },
]
const LEGACY_PROGRESS_CODES = new Set(['ON_TRACK', 'COMPLETED', 'AT_RISK', 'BLOCKED', 'OFF_TRACK'])
const STATUS_ORDER = ['NOT_STARTED', 'ON_TRACK', 'AT_RISK', 'COMPLETED', 'NOT_COMPLETED']
function resolveConfiguredStatuses(rawList) {
  if (!Array.isArray(rawList) || !rawList.length) return DEFAULT_PROGRESS_STATUSES
  const rawCodes = new Set(rawList.map(s => s?.code))
  if (rawList.length === LEGACY_PROGRESS_CODES.size && [...LEGACY_PROGRESS_CODES].every(c => rawCodes.has(c))) {
    return DEFAULT_PROGRESS_STATUSES
  }
  const hasNotStarted = rawList.some(s => s?.code === 'NOT_STARTED')
  const merged = hasNotStarted ? [...rawList] : [DEFAULT_PROGRESS_STATUSES[0], ...rawList]
  return merged.sort((a, b) => {
    const ai = STATUS_ORDER.indexOf(a?.code)
    const bi = STATUS_ORDER.indexOf(b?.code)
    if (ai === -1 && bi === -1) return 0
    if (ai === -1) return 1
    if (bi === -1) return -1
    return ai - bi
  })
}
const blank = () => ({ key: crypto.randomUUID(), description: '', target: '', weight: '', confirmationRequired: false })
const displayScore = value => value == null ? '—' : Number(value).toFixed(2)

export default function PerformanceKpis({ data, act, busy, initialEditing = false, initialMode = 'progress' }) {
  const cycle = data.cycle || {}
  const approved = latest(cycle.approved)
  const review = cycle.review
  const [mode, setMode] = useState(initialMode)
  const [editing, setEditing] = useState(false)
  const [history, setHistory] = useState(null)
  const [ackOpen, setAckOpen] = useState(false)
  const [ack, setAck] = useState('')
  const [approvalHistoryOpen, setApprovalHistoryOpen] = useState(false)
  const [discardOpen, setDiscardOpen] = useState(false)
  const hasKpis = (approved?.items?.length || cycle.draft?.items?.length || 0) > 0
  const approvalEvents = cycle.approvalEvents?.length ? cycle.approvalEvents
    : (cycle.approved?.versions || []).map(version => ({ ...version, action: 'VERSION_PUBLISHED' }))
  const submitted = cycle.status === 'SUBMITTED'
  const current = data.currentCycle
  const canPropose = current && data.editor && !data.own && latest(data.jd) && !submitted && !review?.status
  const showPercentage = data.settings?.showProgressPercentage !== false
  const configuredStatuses = resolveConfiguredStatuses(data.settings?.progressStatuses)
  const statusMap = Object.fromEntries(configuredStatuses.map(s => [s.code, s]))
  const canEditKpis = canPropose && !approved
  const canAmend = canPropose && Boolean(approved)
  const showReview = Boolean(review?.status || (approved && data.managerEdit && data.reviewOpen && !cycle.draft))
  const inReview = mode === 'review' && showReview
  const nextAction = performanceNextAction(data)

  useEffect(() => { if (initialEditing && (canEditKpis || canAmend)) setEditing(true) }, [initialEditing, canEditKpis, canAmend])
  useEffect(() => {
    setMode(initialMode)
  }, [initialMode])

  return (
    <section className={`${panel} kpi-plan-panel`}>
      <div className="kpi-section-heading flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 p-4 sm:p-5">
        <div>
          <div className="flex flex-wrap items-center gap-2"><h3 className="font-semibold text-gray-900">KPIs &amp; Performance</h3><Status value={approved?.acknowledgement ? 'ACKNOWLEDGED' : cycle.status} label={kpiTargetLabels[approved?.acknowledgement ? 'ACKNOWLEDGED' : cycle.status]} /></div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {hasKpis && <Download path={`/employees/${data.id}/kpis.xlsx?cycleId=${encodeURIComponent(data.settings.id)}`} filename={`employee-${data.id}-kpis.xlsx`}>Export KPIs (Excel)</Download>}
          {(approved || approvalEvents.length > 0) && <Button type="button" variant="secondary" onClick={() => setApprovalHistoryOpen(true)}>History</Button>}
          {!editing && canEditKpis && <Button type="button" variant="secondary" onClick={() => setEditing(true)}>{cycle.draft ? 'Continue KPI draft' : 'Create KPIs'}</Button>}
          {!editing && canAmend && !inReview && <Button type="button" variant="secondary" onClick={() => setEditing(true)}>{cycle.draft ? 'Continue KPI draft' : 'Edit KPIs'}</Button>}
          {!editing && data.managerEdit && data.reviewOpen && !cycle.draft && !review?.status && mode !== 'review' && (
            <Button type="button" disabled={busy} onClick={() => setMode('review')}>Start review</Button>
          )}
        </div>
      </div>

      <dl className="grid gap-4 border-b border-gray-100 bg-slate-50/60 p-4 text-sm sm:grid-cols-3 sm:p-5">
        <div><dt className="text-xs font-medium text-slate-500">Next progress update</dt><dd className="mt-1 font-semibold text-slate-900">{approved && review?.status !== 'RELEASED' ? (data.nextUpdate ? dayText(data.nextUpdate) : 'No pending check-in') : '—'}</dd><dd className="mt-1 text-xs text-slate-500">Reporting manager check-in</dd></div>
        <div><dt className="text-xs font-medium text-slate-500">Review opens on</dt><dd className="mt-1 font-semibold text-slate-900">{dayText(data.settings.reviewDate)}</dd><dd className="mt-1 text-xs text-slate-500">Manager rating → HR approval → employee acknowledgement</dd></div>
        <div><dt className="text-xs font-medium text-slate-500">Who needs to act next</dt><dd className="mt-1 font-semibold text-slate-900">{nextAction.actor}</dd><dd className="mt-1 text-xs text-slate-600">{nextAction.action}</dd></div>
      </dl>

      <Modal panelClassName="performance-kpi-dialog" open={approvalHistoryOpen} onClose={() => setApprovalHistoryOpen(false)} title="KPI history">
        <p className="mb-4 text-sm text-gray-600">{data.name} · {dayText(data.settings.start)} – {dayText(data.settings.end)}{approved ? ` · KPI version ${approved.version}` : ''}</p>
        {approvalEvents.length ? <ol className="space-y-3">{[...approvalEvents].reverse().map((entry, index) => <li key={`${entry.at}-${index}`} className="rounded-lg border border-gray-100 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2"><Status value={entry.action} label={entry.action === 'VERSION_PUBLISHED' || entry.action === 'APPROVED' ? 'KPIs assigned' : undefined} /><span className="text-xs text-gray-500">{dayText(entry.at)}</span></div>
          <p className="mt-2 text-sm text-gray-700">{entry.actorName || entry.userName || (entry.actor ? `User #${entry.actor}` : 'Recorded event')}{entry.role ? ` · ${entry.role === 'HR' ? 'HR' : 'Reporting manager'}` : ''}{entry.version ? ` · Version ${entry.version}` : ''}</p>
          {entry.comment && <p className="mt-2 whitespace-pre-wrap text-sm text-gray-600">{entry.comment}</p>}
        </li>)}</ol> : <Empty>No KPI history events yet.</Empty>}
      </Modal>

      {editing && (canEditKpis || canAmend) ? (
        <KpiEditor initial={cycle.draft || approved} approved={approved} settings={data.settings} employeeId={data.id} roleId={data.roleId} designation={data.designation} amending={Boolean(approved)} busy={busy} canSubmit={true}
          cancel={() => setEditing(false)}
          save={async (values, submit) => {
            const action = submit ? 'kpi-submit' : 'kpi-save'
            if (await act(action, values, submit ? (approved ? 'KPIs updated and visible to the employee.' : 'KPIs assigned and visible to the employee.') : 'KPI draft saved.')) setEditing(false)
          }} />
      ) : !approved ? (
        <>
          {cycle.draft && data.editor ? (
            <KpiTable items={cycle.draft.items} custom={cycle.draft.custom} columns={[]} />
          ) : <Empty>{data.editor ? 'Create KPIs for this employee to make them live immediately.' : 'Your assigned KPIs will appear here once created.'}</Empty>}
        </>
      ) : (
        <>
          {showReview && <div className="flex flex-wrap gap-1 border-b border-gray-100 px-4 pt-3">
            {[['progress', 'Progress & comments'], ['review', 'Performance review']].map(([id, label]) => (
              <button key={id} type="button" aria-pressed={mode === id} onClick={() => setMode(id)}
                className={`rounded-t-lg px-3 py-2 text-sm font-medium ${mode === id ? 'bg-indigo-50 text-indigo-800' : 'text-gray-600 hover:text-indigo-700'}`}>{label}</button>
            ))}
          </div>}
          {inReview ? (
            <ReviewTable key={data.revision} data={data} approved={approved} act={act} busy={busy}
              onAcknowledge={() => { setAck(''); setAckOpen(true) }} />
          ) : (
            <>
              {approved?.items?.length > 0 && (() => {
                const summaries = approved.items.map(item => {
                  const log = (cycle.progress || []).filter(e => e.id === item.id && e.version === approved.version).at(-1)
                  const st = log?.status || 'NOT_STARTED'
                  const cfg = statusMap[st]
                  const isCompleted = cfg ? Boolean(cfg.isCompleted) : st === 'COMPLETED'
                  const pct = st === 'NOT_STARTED'
                    ? 0
                    : (typeof log?.progressPercent === 'number' ? log.progressPercent : (isCompleted ? 100 : 0))
                  return { st, pct, isCompleted, cfg }
                })
                const avgPct = Math.round(summaries.reduce((s, r) => s + r.pct, 0) / summaries.length)
                const completedCnt = summaries.filter(r => r.isCompleted).length
                const countsByCode = {}
                summaries.forEach(r => {
                  countsByCode[r.st] = (countsByCode[r.st] || 0) + 1
                })
                const orderedCodes = [
                  ...configuredStatuses.map(s => s.code),
                  ...Object.keys(countsByCode).filter(code => !configuredStatuses.some(s => s.code === code)),
                ]
                const statusPills = orderedCodes
                  .filter((code, idx, arr) => arr.indexOf(code) === idx && countsByCode[code] > 0)
                  .map(code => {
                    const cfg = statusMap[code]
                    const label = cfg?.label || (code === 'NOT_STARTED' ? 'Not started' : code === 'NOT_COMPLETED' ? 'Not completed' : code)
                    return {
                      code,
                      count: countsByCode[code],
                      label,
                      tone: cfg?.tone,
                    }
                  })
                return (
                  <div className="mx-4 mb-3 rounded-xl border border-[#E2E8F0] bg-white px-4 py-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-sm font-bold text-[#0F172A]">Overall progress</span>
                      <span className="text-xs font-medium text-[#64748B]">
                        {summaries.length} KPI{summaries.length === 1 ? '' : 's'} · {showPercentage ? 'average completion' : `${completedCnt} completed`}
                      </span>
                    </div>
                    {showPercentage && (
                      <div className="mt-2.5 flex items-center gap-3">
                        <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-[#E2E8F0]">
                          <div className="h-full rounded-full bg-[#6854E8] transition-all duration-300" style={{ width: `${avgPct}%` }} />
                        </div>
                        <span className="text-base font-bold text-[#6854E8] tabular-nums">{avgPct}%</span>
                      </div>
                    )}
                    {statusPills.length > 0 && (
                      <div className="mt-2.5 flex flex-wrap items-center gap-2">
                        <span className="text-xs font-medium text-[#64748B]">Status:</span>
                        {statusPills.map(pill => (
                          <Status
                            key={pill.code}
                            value={pill.code}
                            label={pill.code === 'COMPLETED' ? `✓ ${pill.count} ${pill.label}` : `${pill.count} ${pill.label}`}
                            tone={pill.tone}
                          />
                        ))}
                      </div>
                    )}
                  </div>
                )
              })()}
              <KpiTable items={approved.items} custom={approved.custom} columns={['Progress','Updates / Blockers']}
                rows={item => {
                  const logs = (cycle.progress || []).filter(entry => entry.id === item.id)
                  const currentLog = logs.filter(entry => entry.version === approved.version).at(-1)
                  const isEmployeeUpdater = Boolean(data.own && !data.managerEdit)
                  const canUpdateProgress = current && review?.status !== 'RELEASED' && (data.managerEdit || data.own)
                  return <ProgressCells key={item.id} item={item} latest={currentLog} editable={canUpdateProgress} isEmployee={isEmployeeUpdater}
                    showPercentage={showPercentage} configuredStatuses={configuredStatuses} statusMap={statusMap}
                    onSave={values => act('progress', { id: item.id, ...values }, isEmployeeUpdater ? 'Progress update sent to your reporting manager.' : 'Progress updated.')}
                    histories={logs} openHistory={() => setHistory({ item, logs })} busy={busy} />
                }} />
            </>
          )}
          {cycle.approved?.versions?.length > 1 && <details className="border-t border-gray-100 p-4 text-sm sm:px-5">
            <summary className="cursor-pointer font-medium">KPI version history</summary>
            {[...cycle.approved.versions].slice(0, -1).reverse().map(old => (
              <details key={old.version} className="mt-2 overflow-hidden rounded-xl border border-gray-200">
                <summary className="cursor-pointer p-3">Version {old.version} · {dayText(old.at)}</summary>
                <KpiTable items={old.items} custom={old.custom} columns={['Progress history']} rows={item => {
                  const logs = (cycle.progress || []).filter(entry => entry.id === item.id && entry.version === old.version)
                  return <KpiCell label="Progress history">{logs.length ? (
                    <button type="button" className="text-sm font-medium text-indigo-700 hover:underline"
                      onClick={() => setHistory({ item, logs })}>View updates</button>
                  ) : '—'}</KpiCell>
                }} />
              </details>
            ))}
          </details>}
        </>
      )}

      {approved && !editing && !inReview && <div className="kpi-acknowledgement flex flex-wrap items-center justify-between gap-3 border-t border-[#F1F5F9] bg-[#F8FAFC] px-5 py-3.5 text-xs font-medium text-[#334155]">
        <p>{approved.acknowledgement ? `Accepted by employee on ${dayText(approved.acknowledgement.at)}.` : data.own ? 'Review your KPIs and click Accept KPIs to confirm.' : 'Awaiting employee acceptance'}</p>
        {data.own && !approved.acknowledgement && <Button type="button" disabled={busy} onClick={() => act('kpi-acknowledge', { version: approved.version }, 'KPIs accepted.')}>Accept KPIs</Button>}
      </div>}
      <Modal open={discardOpen} onClose={() => {if(!busy)setDiscardOpen(false)}} title="Discard KPI revision" footer={<div className="flex justify-end gap-2"><Button variant="secondary" disabled={busy} onClick={() => setDiscardOpen(false)}>Keep draft</Button><Button disabled={busy} onClick={async()=>{if(await act('kpi-discard',{},'Draft changes discarded.'))setDiscardOpen(false)}}>Discard revision</Button></div>}><p>Discard only the draft changes? Active KPIs and history will remain unchanged.</p></Modal>

      <Modal panelClassName="performance-kpi-dialog" open={Boolean(history)} onClose={() => setHistory(null)} title="Progress history">
        <h4 className="mb-3 font-semibold text-gray-900">{history?.item.description}</h4>
        <ol className="space-y-2">
          {[...(history?.logs || [])].reverse().map((entry, index) => {
            const byEmployee = entry.actorRole === 'EMPLOYEE'
            return (
              <li key={`${entry.at}-${index}`} className="rounded-lg bg-gray-50 p-3 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <Status
                      value={entry.status}
                      label={entry.statusLabel || statusMap[entry.status]?.label}
                      tone={statusMap[entry.status]?.tone}
                    />
                    {showPercentage && typeof entry.progressPercent === 'number' && (
                      <span className="inline-flex rounded-full bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-blue-700 tabular-nums">
                        {entry.progressPercent}%
                      </span>
                    )}
                    <span className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold ${byEmployee ? 'bg-indigo-100 text-indigo-800' : 'bg-slate-200 text-slate-700'}`}>
                      {byEmployee ? 'Employee' : 'Manager'}{entry.actorName ? ` · ${entry.actorName}` : ''}
                    </span>
                  </div>
                  <span className="text-xs text-gray-600">{dayText(entry.at)} · KPI v{entry.version}</span>
                </div>
                {entry.comment && <p className="mt-2 whitespace-pre-wrap wrap-anywhere text-gray-700">{entry.comment}</p>}
              </li>
            )
          })}
        </ol>
      </Modal>

      <Modal panelClassName="performance-kpi-dialog" open={ackOpen} onClose={() => setAckOpen(false)} title="Acknowledge review discussion"
        footer={<div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="secondary" onClick={() => setAckOpen(false)}>Cancel</Button>
          <Button type="button" disabled={busy} onClick={async () => {
            if (await act('review-acknowledge', { comment: ack }, 'Review discussion acknowledged.')) setAckOpen(false)
          }}>Acknowledge discussion</Button>
        </div>}>
        <p className="mb-3 text-sm text-gray-600">This confirms that the review discussion took place. It does not mean you agree with the rating.</p>
        <ExpandableTextarea label="Comment (optional)" value={ack} maxLength={3000} rows={4} onChange={setAck} />
      </Modal>
    </section>
  )
}

function KpiEditor({ initial, approved, settings, employeeId, roleId, designation, busy, amending, canSubmit, cancel, save }) {
  const [custom, setCustom] = useState(Boolean(initial?.custom))
  const [items, setItems] = useState(() => initial?.items?.length
    ? initial.items.map(item => ({ ...blank(), ...item, ...(initial === approved ? {extensionReason: ''} : {}), key: item.id }))
    : [blank()])
  const [templates, setTemplates] = useState([])
  const [templateBusy, setTemplateBusy] = useState(false)
  const [templateMsg, setTemplateMsg] = useState('')
  const [templateErr, setTemplateErr] = useState('')

  useEffect(() => {
    let active = true
    api.get(`${base}/kpi-templates`)
      .then(res => { if (active) setTemplates(res.data?.templates || []) })
      .catch(() => {})
    return () => { active = false }
  }, [])

  const roleTemplate = roleId ? templates.find(t => t.roleId === roleId) : null
  const otherTemplates = templates.filter(t => t.roleId !== roleId)

  function applyTemplate(tpl) {
    if (!tpl?.items?.length) return
    setCustom(Boolean(tpl.custom))
    setItems(tpl.items.map(t => ({
      ...blank(),
      description: t.description || '',
      target: t.target || '',
      weight: tpl.custom ? (t.weight ?? '') : '',
      startDate: settings.start,
      deadline: settings.end,
      confirmationRequired: false,
    })))
    setTemplateErr('')
    setTemplateMsg(`Loaded ${tpl.items.length} KPI(s) from the ${tpl.roleName} template.`)
  }

  async function saveAsTemplate() {
    if (!roleId) return
    setTemplateBusy(true)
    setTemplateErr('')
    setTemplateMsg('')
    try {
      const payload = {
        revision: roleTemplate ? roleTemplate.revision : -1,
        custom,
        items: items.map(it => ({
          description: it.description.trim(),
          target: it.target.trim(),
          ...(custom ? { weight: Number(it.weight) } : {}),
        })),
      }
      const { data: saved } = await api.put(`${base}/kpi-templates/${encodeURIComponent(roleId)}`, payload)
      setTemplates(prev => [...prev.filter(t => t.roleId !== roleId), saved])
      setTemplateMsg(saved.message || `Saved reusable KPI template for ${designation || 'this position'}.`)
    } catch (err) {
      setTemplateErr(apiError(err, 'Could not save KPI template. Ensure all KPIs have a description and target.'))
    } finally {
      setTemplateBusy(false)
    }
  }

  const previousDeadline = item => approved?.items?.find(old => old.id === item.id)?.deadline || settings.end
  const extending = item => Boolean(approved?.items?.some(old => old.id === item.id)) && (item.deadline || settings.end) > previousDeadline(item)
  const complete = items.length > 0 && items.every(item => item.description.trim() && item.target.trim() && !item.confirmationRequired)
    && validKpiSchedule(items, settings, approved?.items)
  const positive = !custom || items.every(item => Number(item.weight) > 0)
  const total = items.reduce((sum, item) => sum + (Number(item.weight) || 0), 0)
  const valid = complete && positive && (!custom || Math.abs(total - 100) < 1e-9)
  const canSaveTemplate = Boolean(roleId) && items.length > 0 && items.every(item => item.description.trim() && item.target.trim()) && positive && (!custom || Math.abs(total - 100) < 1e-9)
  function setItem(key, property, value) {
    setItems(current => current.map(item => item.key === key ? { ...item, [property]: value } : item))
  }
  function send(submit) {
    return save({ custom, items: items.map(({ key, weight, ...item }) =>
      ({ ...item, ...(custom ? { weight: Number(weight) } : {}) })) }, submit)
  }
  return (
    <div className="kpi-plan-editor space-y-4 p-4 sm:p-5">
      {(roleTemplate || otherTemplates.length > 0 || roleId) && (
        <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-slate-200 bg-slate-50/80 px-3.5 py-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">Reusable templates</span>
            {roleTemplate && (
              <Button type="button" size="sm" variant="secondary" disabled={busy || templateBusy} onClick={() => applyTemplate(roleTemplate)}>
                Load {roleTemplate.roleName} template ({roleTemplate.items.length})
              </Button>
            )}
            {otherTemplates.length > 0 && (
              <select
                aria-label="Load KPI template from another position"
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700"
                value=""
                onChange={e => {
                  const picked = templates.find(t => t.roleId === e.target.value)
                  if (picked) applyTemplate(picked)
                }}
              >
                <option value="">Load from another role…</option>
                {otherTemplates.map(t => (
                  <option key={t.roleId} value={t.roleId}>{t.roleName} ({t.items.length} KPIs)</option>
                ))}
              </select>
            )}
          </div>
          {roleId && (
            <Button type="button" size="sm" variant="secondary" disabled={busy || templateBusy || !canSaveTemplate} onClick={saveAsTemplate}>
              {templateBusy ? 'Saving…' : roleTemplate ? `Update ${designation || 'role'} template` : `Save as ${designation || 'role'} template`}
            </Button>
          )}
        </div>
      )}
      {templateMsg && <p role="status" className="text-xs font-medium text-emerald-700">{templateMsg}</p>}
      {templateErr && <p role="alert" className="text-xs font-medium text-rose-700">{templateErr}</p>}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <label className="flex items-center gap-2 text-sm text-gray-700">
          <input type="checkbox" className="size-4 accent-indigo-600" checked={custom} onChange={e => {
            const useCustom = e.target.checked
            setCustom(useCustom)
            if (useCustom && items.every(item => !item.weight)) {
              const cents = Math.floor(10000 / items.length)
              setItems(current => current.map((item, index) => ({ ...item, weight: (cents + (index < (10000 % current.length) ? 1 : 0)) / 100 })))
            }
          }} /> Custom weights {custom && <span className={Math.abs(total - 100) < 1e-9 ? 'font-semibold text-emerald-700' : 'font-semibold text-amber-800'}>{total.toFixed(2)}%</span>}
        </label>
        <DraftTools employeeId={employeeId} type="kpi" onGenerate={data => {
          setCustom(false)
          setItems(data.items.map(item => ({ ...blank(), ...item })))
        }} />
      </div>
      <div className="kpi-editor-rows divide-y divide-gray-100 rounded-xl border border-gray-200">
        {items.map((item, index) => (
          <div key={item.key} className="kpi-editor-row grid gap-3 p-4 md:grid-cols-2">
            <Field label={`KPI ${index + 1} description`}><input className={control} maxLength={280} placeholder="Example: Improve first-response time" value={item.description} onChange={e => setItem(item.key, 'description', e.target.value)} /></Field>
            <ExpandableTextarea label="Agreed target / measure" maxLength={3000} rows={4}
              placeholder="Define the target, measurement method, and review period."
              hint="Make the target measurable and clear to the employee and manager."
              value={item.target} onChange={value => setItem(item.key, 'target', value)} />
            <div className="grid gap-3 sm:grid-cols-2 md:col-span-full">
              <Field label="Start date *"><input aria-label={`KPI ${index + 1} start date`} className={control} type="date" min={settings.start} max={item.deadline || settings.end} value={item.startDate || settings.start} onChange={e => setItem(item.key, 'startDate', e.target.value)} /></Field>
              <Field label="Completion deadline *"><input aria-label={`KPI ${index + 1} deadline`} className={control} type="date" min={item.startDate || settings.start} max={settings.end} value={item.deadline || settings.end} onChange={e => setItem(item.key, 'deadline', e.target.value)} /></Field>
              {extending(item) && <div className="sm:col-span-2"><p className="mb-2 text-sm text-amber-900">Deadline extension: {dayText(previousDeadline(item))} → {dayText(item.deadline)}. Takes effect immediately when saved.</p><ExpandableTextarea label="Extension reason (required)" rows={2} maxLength={3000} value={item.extensionReason || ''} onChange={value => setItem(item.key, 'extensionReason', value)} /></div>}
            </div>
            {custom && <Field label="Weight %"><input className={control} type="number" min="0.01" max="100" step="0.01" value={item.weight} onChange={e => setItem(item.key, 'weight', e.target.value)} /></Field>}
            <Button type="button" variant="ghost" size="sm" className="self-end" aria-label={`Remove KPI ${index + 1}`} onClick={() => setItems(current => current.filter(row => row.key !== item.key))}>Remove</Button>
            {item.confirmationRequired && <label className="col-span-full flex gap-2 text-sm text-amber-900">
              <input type="checkbox" className="mt-1" checked={false} onChange={() => setItem(item.key, 'confirmationRequired', false)} />
              I’ve confirmed the suggested measure, target, period and available evidence.
            </label>}
          </div>
        ))}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button type="button" size="sm" variant="secondary" disabled={items.length >= 30} onClick={() => setItems(current => [...current, blank()])}>Add KPI</Button>
        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="ghost" onClick={cancel}>Cancel</Button>
          <Button type="button" variant="secondary" disabled={busy || !positive} onClick={() => send(false)}>Save draft</Button>
          <Button type="button" disabled={busy || !valid || !canSubmit} onClick={() => send(true)}>{amending ? 'Save & Update KPIs' : 'Save & Assign KPIs'}</Button>
        </div>
      </div>
    </div>
  )
}

function KpiTable({ items = [], custom, columns = [], rows }) {
  const hasActionCol = Boolean(rows && columns.length > 0)
  return (
    <div className="divide-y divide-[#E2E8F0]">
      {items.map((item, idx) => (
        <div
          key={item.id || idx}
          className={`grid gap-5 p-4 sm:p-5 ${hasActionCol ? 'lg:grid-cols-12' : ''}`}
        >
          {/* Left: Clean KPI Description + Target/Measure + Dates */}
          <div className={`min-w-0 space-y-2 ${hasActionCol ? 'lg:col-span-5' : ''}`}>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex rounded-md bg-[#EFF6FF] px-2 py-0.5 text-[11px] font-bold text-[#1D4ED8]">
                KPI {idx + 1}
              </span>
              {custom && item.weight != null && (
                <span className="inline-flex rounded-md bg-[#F1F5F9] px-2 py-0.5 text-[11px] font-semibold text-[#475569]">
                  Weight: {item.weight}%
                </span>
              )}
              <span className="text-[11px] font-medium text-[#64748B]">
                {item.startDate ? dayText(item.startDate) : 'Cycle start'} → {item.deadline ? dayText(item.deadline) : 'Cycle end'}
              </span>
            </div>
            <h4 className="text-sm font-bold leading-snug text-[#0F172A]">{item.description}</h4>
            <div className="rounded-xl border border-[#F1F5F9] bg-[#F8FAFC] px-3.5 py-2.5">
              <p className="text-[10.5px] font-bold uppercase tracking-wider text-[#64748B]">Target / Measure</p>
              <p className="mt-1 whitespace-pre-wrap text-xs leading-relaxed text-[#334155]">{item.target}</p>
            </div>
            {item.originalDeadline && item.originalDeadline !== item.deadline && (
              <p className="text-[11px] text-amber-800">
                Original deadline: {dayText(item.originalDeadline)}
                {item.extensionReason ? ` · Reason: ${item.extensionReason}` : ''}
              </p>
            )}
          </div>

          {/* Right: Spacious Progress / Rating / Review Area */}
          {hasActionCol && (
            <div className="min-w-0 lg:col-span-7">
              {rows(item)}
            </div>
          )}
        </div>
      ))}
    </div>
  )
}

function KpiCell({ label, children }) {
  return (
    <div className="min-w-0">
      {label && <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-[#64748B]">{label}</p>}
      {children}
    </div>
  )
}

function ProgressCells({ item, latest, editable, isEmployee = false, showPercentage = true, configuredStatuses = DEFAULT_PROGRESS_STATUSES, statusMap = {}, onSave, histories, openHistory, busy }) {
  const [status, setStatus] = useState('')
  const [percent, setPercent] = useState(null)
  const [note, setNote] = useState('')
  const enabledStatuses = configuredStatuses.filter(s => s.enabled !== false)
  const anyEmployeeAllowed = enabledStatuses.some(s => s.employeeAllowed !== false)
  const choices = isEmployee && anyEmployeeAllowed
    ? enabledStatuses.filter(s => s.employeeAllowed !== false)
    : enabledStatuses
  const selectedStatus = status || (choices.some(c => c.code === latest?.status) ? latest.status : '')
  const selectedCfg = statusMap[selectedStatus]
  const latestCfg = latest?.status ? statusMap[latest.status] : null
  const latestIsCompleted = latestCfg ? Boolean(latestCfg.isCompleted) : latest?.status === 'COMPLETED'
  const savedPct = latest?.status === 'NOT_STARTED'
    ? 0
    : (typeof latest?.progressPercent === 'number' ? latest.progressPercent : (latestIsCompleted ? 100 : 0))
  const isNotStarted = selectedStatus === 'NOT_STARTED'
  const isCompletedStatus = Boolean(selectedCfg?.isCompleted) || selectedStatus === 'COMPLETED'
  const isRange1To99 = selectedStatus === 'ON_TRACK' || selectedStatus === 'AT_RISK'
  const rawPct = percent !== null ? percent : savedPct
  const currentPct = isNotStarted
    ? 0
    : isCompletedStatus
      ? 100
      : isRange1To99
        ? Math.min(99, Math.max(1, rawPct))
        : rawPct
  const noteRequired = isEmployee && Boolean(selectedCfg ? selectedCfg.requiresComment : selectedStatus === 'BLOCKED')
  const blockerNeedsNote = noteRequired && !note.trim()
  const latestByEmployee = latest?.actorRole === 'EMPLOYEE'

  return (
    <div className="space-y-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC]/60 p-4">
      {/* Current saved status header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          {latest ? (
            <>
              <Status
                value={latest.status}
                label={latest.statusLabel || latestCfg?.label}
                tone={latestCfg?.tone}
              />
              {showPercentage && (
                <span className="inline-flex rounded-full bg-[#6854E8]/10 px-2.5 py-0.5 text-xs font-bold text-[#6854E8] tabular-nums">
                  {savedPct}%
                </span>
              )}
              <span className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold ${latestByEmployee ? 'bg-indigo-100 text-indigo-800' : 'bg-slate-200/70 text-slate-700'}`}>
                {latestByEmployee ? 'Employee' : 'Manager'}{latest.actorName ? ` · ${latest.actorName}` : ''}
              </span>
            </>
          ) : (
            <>
              <Status value="NOT_STARTED" />
              {showPercentage && (
                <span className="inline-flex rounded-full bg-[#6854E8]/10 px-2.5 py-0.5 text-xs font-bold text-[#6854E8] tabular-nums">
                  0%
                </span>
              )}
            </>
          )}
        </div>
        <div className="flex items-center gap-3 text-xs text-[#64748B]">
          {latest && <span>{dayText(latest.at)}</span>}
          {histories.length > 0 && (
            <button type="button" className="font-semibold text-[#6854E8] hover:underline" onClick={openHistory}>
              History ({histories.length})
            </button>
          )}
        </div>
      </div>

      {showPercentage && (
        <div className="h-2 w-full overflow-hidden rounded-full bg-[#E2E8F0]">
          <div className="h-full rounded-full bg-[#6854E8] transition-all duration-300" style={{ width: `${savedPct}%` }} />
        </div>
      )}

      {latest?.comment && (
        <div className="rounded-lg border border-[#E2E8F0] bg-white px-3.5 py-2.5 text-xs leading-relaxed text-[#334155]">
          <p className="mb-0.5 text-[11px] font-semibold text-[#64748B]">Latest comment</p>
          <p className="whitespace-pre-wrap wrap-anywhere">{latest.comment}</p>
        </div>
      )}

      {editable && (
        <div className="space-y-3 border-t border-[#E2E8F0] pt-3">
          <div className={`grid gap-3 ${showPercentage ? 'sm:grid-cols-2' : ''}`}>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-[#475569]">Progress status</label>
              <select
                aria-label={`Progress for ${item.description}`}
                className="w-full rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-sm font-medium text-[#0F172A] focus:border-[#6854E8] focus:outline-none focus:ring-2 focus:ring-[#6854E8]/20"
                value={selectedStatus}
                onChange={event => {
                  const next = event.target.value
                  setStatus(next)
                  if (!showPercentage) return
                  if (next === 'NOT_STARTED') {
                    setPercent(0)
                  } else if (statusMap[next]?.isCompleted || next === 'COMPLETED') {
                    setPercent(100)
                  } else if (next === 'ON_TRACK' || next === 'AT_RISK') {
                    const basePct = percent !== null ? percent : savedPct
                    setPercent(Math.min(99, Math.max(1, basePct)))
                  }
                }}
              >
                <option value="" disabled>Select status…</option>
                {choices.map(opt => <option value={opt.code} key={opt.code}>{opt.label}</option>)}
              </select>
            </div>
            {showPercentage && (
              <div className="flex flex-col justify-center rounded-xl border border-[#CBD5E1] bg-white px-3 py-2">
                <div className="flex items-center justify-between text-xs font-semibold text-[#475569]">
                  <span>Completion</span>
                  <span className="font-bold text-[#6854E8] tabular-nums">{currentPct}%</span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="100"
                  step="1"
                  disabled={isNotStarted}
                  aria-label={`Completion percentage for ${item.description}`}
                  value={currentPct}
                  onChange={e => {
                    const val = Number(e.target.value)
                    if (selectedStatus === 'NOT_STARTED') return
                    if (val === 100 && selectedStatus !== 'NOT_COMPLETED') {
                      if (choices.some(c => c.code === 'COMPLETED')) {
                        setStatus('COMPLETED')
                      }
                      setPercent(100)
                      return
                    }
                    if (isCompletedStatus && val < 100) {
                      if (choices.some(c => c.code === 'ON_TRACK')) {
                        setStatus('ON_TRACK')
                      }
                      setPercent(Math.max(1, val))
                      return
                    }
                    if (selectedStatus === 'ON_TRACK' || selectedStatus === 'AT_RISK') {
                      setPercent(Math.max(1, val))
                      return
                    }
                    setPercent(val)
                  }}
                  className="mt-1.5 h-2 w-full cursor-pointer accent-[#6854E8] disabled:cursor-not-allowed disabled:opacity-50"
                />
              </div>
            )}
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-semibold text-[#475569]">
              Progress comments / supporting evidence
            </label>
            <textarea
              aria-label={`Update for ${item.description}`}
              className="w-full rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-sm leading-relaxed text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#6854E8] focus:outline-none focus:ring-2 focus:ring-[#6854E8]/20"
              placeholder={noteRequired
                ? `Add a short note explaining "${selectedCfg?.label || selectedStatus}" (required)…`
                : 'Enter progress comments, review notes, or supporting evidence…'}
              rows={3}
              maxLength={3000}
              value={note}
              onChange={event => setNote(event.target.value)}
            />
            {blockerNeedsNote && <p className="mt-1 text-xs font-medium text-rose-700">Please add a short note for this status.</p>}
          </div>

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              disabled={busy || !selectedStatus || blockerNeedsNote}
              className="inline-flex items-center justify-center rounded-xl bg-[#6854E8] px-4 py-2 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-[#5743D6] focus:outline-none focus:ring-2 focus:ring-[#6854E8]/40 disabled:cursor-not-allowed disabled:opacity-50"
              onClick={async () => {
                const payload = {
                  status: selectedStatus,
                  comment: note,
                  ...(showPercentage ? { progressPercent: currentPct } : {}),
                }
                if (await onSave(payload)) {
                  setStatus('')
                  setPercent(null)
                  setNote('')
                }
              }}
            >
              Save update
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

function ReviewTable({ data, approved, act, busy, onAcknowledge }) {
  const review = data.cycle.review || {}
  const snapshot = review.snapshot || approved
  const editable = data.managerEdit && data.reviewOpen && (!review.status || review.status === 'DRAFT')
  const scale = review.scale || data.settings.scale
  const [ratings, setRatings] = useState(review.ratings || {})
  const [recommendation, setRecommendation] = useState(review.recommendation || '')
  const [finalRating, setFinalRating] = useState(review.recommendation || '')
  const [reason, setReason] = useState('')
  const entries = (snapshot.items || []).filter(item => ratings[item.id]?.rating)
  const sum = entries.reduce((total, item) => total + ratings[item.id].rating * (snapshot.custom ? item.weight : 1), 0)
  const weight = entries.reduce((total, item) => total + (snapshot.custom ? Number(item.weight) : 1), 0)
  const preview = editable && weight ? sum / weight : review.score
  const complete = entries.length === snapshot.items.length
  const optionLabel = value => scale.find(item => item.value === value)?.label
  const released = review.status === 'RELEASED'
  function update(id, field, value) {
    setRatings(current => ({ ...current, [id]: { ...current[id], [field]: value } }))
  }
  function save(submit) {
    return act(submit ? 'review-submit' : 'review-save', {
      ratings,
      recommendation: recommendation ? Number(recommendation) : null,
    }, submit ? 'Review submitted to HR.' : 'Review draft saved.')
  }

  return (
    <>
      <div className="m-4 flex flex-wrap items-start justify-between gap-3 rounded-xl bg-indigo-50 p-4">
        <div>
          <p className="text-xs font-semibold text-indigo-800">{editable && !complete ? 'Provisional manager score' : 'Computed manager score'}</p>
          <p className="mt-1 text-xl font-semibold text-gray-900">{displayScore(preview)}</p>
        </div>
        {released && <div>
          <p className="text-xs font-semibold text-indigo-800">Final overall rating</p>
          <p className="mt-1 text-lg font-semibold text-gray-900">{review.finalRating} · {optionLabel(review.finalRating)}</p>
        </div>}
        {review.status && <Status value={review.status} label={performanceReviewLabels[review.status]} />}
      </div>
      <KpiTable items={snapshot.items} custom={snapshot.custom} columns={['Manager rating (1–3)', 'Evidence / Comments']}
        rows={item => (
          <div className="space-y-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC]/60 p-4">
            <KpiCell label="Manager rating (1–3)">
              {editable ? <select aria-label={`Rating for ${item.description}`} className="w-full rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-sm font-medium text-[#0F172A] focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/15" value={ratings[item.id]?.rating || ''}
                onChange={e => update(item.id, 'rating', e.target.value ? Number(e.target.value) : null)}>
                <option value="">Select rating…</option>
                {scale.map(rating => <option key={rating.value} value={rating.value}>{rating.value} · {rating.label}</option>)}
              </select> : <span className="text-sm font-semibold text-[#0F172A]">{ratings[item.id]?.rating ? `${ratings[item.id].rating} · ${optionLabel(ratings[item.id].rating)}` : '—'}</span>}
            </KpiCell>
            <KpiCell label="Evidence / review comments">
              {editable ? <ExpandableTextarea label="Review comment" className="text-left" rows={4} maxLength={3000} placeholder="Write review evidence, achievements, or coaching feedback…"
                value={ratings[item.id]?.comment || ''} onChange={value => update(item.id, 'comment', value)} />
                : <p className="whitespace-pre-wrap text-sm leading-relaxed text-[#334155]">{ratings[item.id]?.comment || '—'}</p>}
            </KpiCell>
          </div>
        )} />
      <div className="space-y-4 border-t border-gray-100 p-4 sm:p-5">
        <details open className="w-full rounded-lg bg-gray-50 p-3 text-sm">
          <summary className="cursor-pointer font-medium">Rating definitions</summary>
          <dl className="mt-2 space-y-2">
            {scale.map(r => <div key={r.value}><dt className="font-medium">{r.value} · {r.label}</dt><dd className="text-gray-600">{r.definition}</dd></div>)}
          </dl>
        </details>
        {editable && <>
          <Field label="Manager’s recommended overall rating (optional)" className="max-w-xs">
            <select className={control} value={recommendation} onChange={e => setRecommendation(e.target.value)}>
              <option value="">No recommendation</option>
              {scale.map(r => <option key={r.value} value={r.value}>{r.value} · {r.label}</option>)}
            </select>
          </Field>
          <div className="flex flex-wrap justify-end gap-2">
            <Button type="button" variant="secondary" disabled={busy} onClick={() => save(false)}>Save review draft</Button>
            <Button type="button" disabled={busy || !complete} onClick={() => save(true)}>Submit review to HR</Button>
          </div>
        </>}
        {data.canRelease && <>
          <Field label="Final overall rating" className="max-w-xs">
            <select className={control} value={finalRating} onChange={e => setFinalRating(e.target.value)}>
              <option value="">Select final rating</option>
              {scale.map(r => <option key={r.value} value={r.value}>{r.value} · {r.label}</option>)}
            </select>
          </Field>
          <ExpandableTextarea label={review.recommendation && Number(finalRating) !== review.recommendation ? 'Calibration reason (required)' : 'Calibration reason (optional)'}
            rows={4} maxLength={3000} value={reason} onChange={setReason} />
          <div className="flex justify-end">
            <Button type="button" disabled={busy || !finalRating || (review.recommendation && Number(finalRating) !== review.recommendation && !reason.trim())}
              onClick={() => act('review-release', { finalRating: Number(finalRating), reason }, 'Review approved and shared with the employee.')}>Approve and share review</Button>
          </div>
        </>}
        {released && review.calibrationReason && <p className="whitespace-pre-wrap text-sm text-gray-700">{review.calibrationReason}</p>}
        {released && review.acknowledgement && <div className="text-sm text-gray-700">
          <p>Acknowledged {dayText(review.acknowledgement.at)}.</p>
          {review.acknowledgement.comment && <p className="mt-1 whitespace-pre-wrap">{review.acknowledgement.comment}</p>}
        </div>}
        {released && data.own && !review.acknowledgement && <Button type="button" disabled={busy} onClick={onAcknowledge}>Acknowledge discussion</Button>}
      </div>
    </>
  )
}
