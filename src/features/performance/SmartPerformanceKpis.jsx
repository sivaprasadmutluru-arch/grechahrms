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

export default function PerformanceKpis({ data, cycleLabel = '', act, busy, initialEditing = false, initialMode = 'progress' }) {
  const cycle = data.cycle || {}
  const approved = latest(cycle.approved)
  const review = cycle.review
  const [mode, setMode] = useState(initialMode)
  const [editing, setEditing] = useState(false)
  const [history, setHistory] = useState(null)
  const [activeKpiId, setActiveKpiId] = useState(null)
  const [ackOpen, setAckOpen] = useState(false)
  const [ack, setAck] = useState('')
  const [approvalHistoryOpen, setApprovalHistoryOpen] = useState(false)
  const [discardOpen, setDiscardOpen] = useState(false)
  const hasKpis = (approved?.items?.length || cycle.draft?.items?.length || 0) > 0
  const approvalEvents = cycle.approvalEvents?.length ? cycle.approvalEvents
    : (cycle.approved?.versions || []).map(version => ({ ...version, action: 'VERSION_PUBLISHED' }))
  const submitted = cycle.status === 'SUBMITTED'
  const current = data.currentCycle
  const canPropose = current && data.editor && latest(data.jd) && !submitted && !review?.status
  const showPercentage = data.settings?.showProgressPercentage !== false
  const configuredStatuses = resolveConfiguredStatuses(data.settings?.progressStatuses)
  const statusMap = Object.fromEntries(configuredStatuses.map(s => [s.code, s]))
  const canEditKpis = canPropose && !approved
  const canAmend = canPropose && Boolean(approved)
  const showReview = Boolean(review?.status || (approved && data.managerEdit && data.reviewOpen && !cycle.draft))
  const inReview = mode === 'review' && showReview
  const nextAction = performanceNextAction(data)
  const released = review?.status === 'RELEASED'
  const finalScaleItem = released && review?.finalRating
    ? (data.settings?.scale || []).find(s => Number(s.value) === Number(review.finalRating))
    : null
  const cycleOutcome = released
    ? (review?.cycleOutcome || ((Number(review?.finalRating) === 1 || (review?.carryForwardKpiIds?.length || 0) > 0) ? 'FAILED' : 'COMPLETED'))
    : null

  useEffect(() => { if (initialEditing && (canEditKpis || canAmend)) setEditing(true) }, [initialEditing, canEditKpis, canAmend])
  useEffect(() => {
    setMode(initialMode)
  }, [initialMode])

  return (
    <section className={`${panel} kpi-plan-panel`}>
      <div className="kpi-section-heading flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 p-4 sm:p-5">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-semibold text-gray-900">KPIs &amp; Performance</h3>
            {cycleLabel && (
              <span className="inline-flex items-center rounded-full bg-[#6854E8]/10 px-2.5 py-0.5 text-xs font-bold text-[#6854E8]">
                {cycleLabel}
              </span>
            )}
            <Status value={approved?.acknowledgement ? 'ACKNOWLEDGED' : cycle.status} label={kpiTargetLabels[approved?.acknowledgement ? 'ACKNOWLEDGED' : cycle.status]} />
            {released && (
              <>
                <span className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-bold ${
                  cycleOutcome === 'FAILED'
                    ? 'border-[#FECACA] bg-[#FEE2E2] text-[#B91C1C]'
                    : 'border-[#BBF7D0] bg-[#DCFCE7] text-[#15803D]'
                }`}>
                  {cycleLabel ? `${cycleLabel}` : 'Cycle'}: {cycleOutcome === 'FAILED' ? 'Failed' : 'Completed'}
                  {data.settings?.enableRatings !== false && review?.finalRating ? ` · ${finalScaleItem?.label || `${review.finalRating}/3`} (${review.finalRating}/3)` : ''}
                </span>
                {(review?.carryForwardKpiIds?.length || 0) > 0 && (
                  <span className="inline-flex items-center rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
                    {review.carryForwardKpiIds.length} not completed KPI{review.carryForwardKpiIds.length === 1 ? '' : 's'} carried forward
                  </span>
                )}
              </>
            )}
          </div>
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
        <div>
          <dt className="text-xs font-medium text-slate-500">HR review window</dt>
          <dd className="mt-1 font-semibold text-slate-900">
            {dayText(data.settings.reviewDate)}{data.settings.reviewEndDate && data.settings.reviewEndDate !== data.settings.reviewDate ? ` – ${dayText(data.settings.reviewEndDate)}` : ''}
          </dd>
          <dd className="mt-1 text-xs text-slate-500">Reporting manager → HR review → employee ack ({data.settings?.employeeAckDays ?? 3}d)</dd>
        </div>
        <div>
          <dt className="text-xs font-medium text-slate-500">{released ? `${cycleLabel || 'Cycle'} Result` : 'Who needs to act next'}</dt>
          <dd className="mt-1 font-semibold text-slate-900">
            {released
              ? (data.settings?.enableRatings !== false && review?.finalRating
                  ? `${cycleOutcome === 'FAILED' ? 'Failed' : 'Completed'} · ${finalScaleItem?.label || 'Rated'} (${review.finalRating}/3)`
                  : (cycleOutcome === 'FAILED' ? 'Failed' : 'Completed'))
              : nextAction.actor}
          </dd>
          <dd className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-600">
            <span>{nextAction.action}</span>
            {released && showReview && mode !== 'review' && (
              <button type="button" onClick={() => setMode('review')} className="font-semibold text-[#6854E8] hover:underline">
                View {cycleLabel || 'final'} results →
              </button>
            )}
          </dd>
        </div>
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
            <ReviewTable key={data.revision} data={data} cycleLabel={cycleLabel} approved={approved} act={act} busy={busy}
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
              <div className="overflow-x-auto">
                <table className="w-full min-w-[760px] border-collapse text-left">
                  <thead>
                    <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[10.5px] font-bold uppercase tracking-wider text-[#64748B]">
                      <th className="px-5 py-2.5">KPI Task</th>
                      <th className="px-4 py-2.5">Status</th>
                      {showPercentage && <th className="px-4 py-2.5">Progress</th>}
                      <th className="px-4 py-2.5">Due date</th>
                      <th className="px-5 py-2.5 text-right">Updates</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F1F5F9]">
                    {approved.items.map((item, idx) => {
                      const logs = (cycle.progress || []).filter(entry => entry.id === item.id)
                      const currentLog = logs.filter(entry => entry.version === approved.version).at(-1)
                      const st = currentLog?.status || 'NOT_STARTED'
                      const stCfg = statusMap[st]
                      const isDone = stCfg ? Boolean(stCfg.isCompleted) : st === 'COMPLETED'
                      const pct = st === 'NOT_STARTED'
                        ? 0
                        : (typeof currentLog?.progressPercent === 'number' ? currentLog.progressPercent : (isDone ? 100 : 0))
                      return (
                        <tr
                          key={item.id || idx}
                          onClick={() => setActiveKpiId(item.id)}
                          className="cursor-pointer transition-colors hover:bg-[#F8FAFC]"
                        >
                          <td className="px-5 py-3.5 align-middle">
                            <div className="flex items-start gap-2.5">
                              <span
                                className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border text-[11px] font-bold ${
                                  isDone
                                    ? 'border-[#16A34A] bg-[#16A34A] text-white'
                                    : 'border-[#CBD5E1] bg-white text-[#94A3B8]'
                                }`}
                              >
                                {isDone ? '✓' : idx + 1}
                              </span>
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="text-sm font-semibold text-[#0F172A]">{item.description}</span>
                                  {approved.custom && item.weight != null && (
                                    <span className="rounded bg-[#F1F5F9] px-1.5 py-0.5 text-[10.5px] font-semibold text-[#475569]">
                                      {item.weight}%
                                    </span>
                                  )}
                                  {item.carriedFromCycleId && (
                                    <span className="rounded border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                                      Carried forward
                                    </span>
                                  )}
                                </div>
                                {currentLog?.comment && (
                                  <p className="mt-0.5 line-clamp-1 text-xs text-[#64748B]">
                                    <span className="font-medium text-[#475569]">
                                      {currentLog.actorRole === 'EMPLOYEE' ? 'Employee' : 'Manager'}:
                                    </span>{' '}
                                    {currentLog.comment}
                                  </p>
                                )}
                              </div>
                            </div>
                          </td>
                          <td className="px-4 py-3.5 align-middle whitespace-nowrap">
                            <Status
                              value={st}
                              label={currentLog?.statusLabel || stCfg?.label}
                              tone={stCfg?.tone}
                            />
                          </td>
                          {showPercentage && (
                            <td className="px-4 py-3.5 align-middle">
                              <div className="flex w-32 items-center gap-2">
                                <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[#E2E8F0]">
                                  <div className="h-full rounded-full bg-[#6854E8]" style={{ width: `${pct}%` }} />
                                </div>
                                <span className="text-xs font-semibold text-[#6854E8] tabular-nums">{pct}%</span>
                              </div>
                            </td>
                          )}
                          <td className="px-4 py-3.5 align-middle whitespace-nowrap text-xs text-[#64748B]">
                            {item.deadline ? dayText(item.deadline) : 'Cycle end'}
                          </td>
                          <td className="px-5 py-3.5 text-right align-middle whitespace-nowrap">
                            <button
                              type="button"
                              onClick={e => { e.stopPropagation(); setActiveKpiId(item.id) }}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1 text-xs font-semibold text-[#475569] hover:border-[#6854E8] hover:text-[#6854E8]"
                            >
                              <span>{logs.length ? `${logs.length} update${logs.length === 1 ? '' : 's'}` : 'Update'}</span>
                              <span>→</span>
                            </button>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>

              {(() => {
                const activeItem = activeKpiId ? approved.items.find(it => it.id === activeKpiId) : null
                if (!activeItem) return null
                const idx = approved.items.indexOf(activeItem)
                const logs = (cycle.progress || []).filter(entry => entry.id === activeItem.id)
                const currentLog = logs.filter(entry => entry.version === approved.version).at(-1)
                const isEmployeeUpdater = Boolean(data.own && !data.managerEdit)
                const managerOnlyProgress = data.settings?.progressUpdateMode === 'MANAGER_ONLY'
                const canUpdateProgress = current && review?.status !== 'RELEASED' && (data.managerEdit || (data.own && !managerOnlyProgress))
                return (
                  <Modal
                    open={Boolean(activeItem)}
                    onClose={() => setActiveKpiId(null)}
                    variant="drawer"
                    size="xl"
                    title={`KPI ${idx + 1} · ${activeItem.description}`}
                    subtitle={`${activeItem.startDate ? dayText(activeItem.startDate) : 'Cycle start'} → ${activeItem.deadline ? dayText(activeItem.deadline) : 'Cycle end'}${approved.custom && activeItem.weight != null ? ` · Weight ${activeItem.weight}%` : ''}`}
                  >
                    <div className="space-y-4">
                      <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3">
                        <p className="text-[10.5px] font-bold uppercase tracking-wider text-[#64748B]">Target / Measure</p>
                        <p className="mt-1 whitespace-pre-wrap text-xs leading-relaxed text-[#334155]">{activeItem.target}</p>
                      </div>
                      <ProgressCells
                        key={activeItem.id}
                        item={activeItem}
                        latest={currentLog}
                        editable={canUpdateProgress}
                        isEmployee={isEmployeeUpdater}
                        showPercentage={showPercentage}
                        configuredStatuses={configuredStatuses}
                        statusMap={statusMap}
                        onSave={values => act('progress', { id: activeItem.id, ...values }, isEmployeeUpdater ? 'Progress update sent to your reporting manager.' : 'Progress updated.')}
                        histories={logs}
                        openHistory={() => setHistory({ item: activeItem, logs })}
                        busy={busy}
                      />
                    </div>
                  </Modal>
                )
              })()}
            </>
          )}
        </>
      )}

      {approved && !editing && !inReview && (() => {
        const hasCarried = (approved.items || []).some(it => it.carriedFromCycleId)
        return (
          <div className="kpi-acknowledgement flex flex-wrap items-center justify-between gap-3 border-t border-[#F1F5F9] bg-[#F8FAFC] px-5 py-3.5 text-xs font-medium text-[#334155]">
            <p>
              {approved.acknowledgement
                ? `Accepted by employee on ${dayText(approved.acknowledgement.at)}.`
                : data.own
                  ? (hasCarried
                      ? 'Includes KPI(s) carried forward from previous cycle — review your targets and click Accept KPIs to confirm.'
                      : 'Review your KPIs and click Accept KPIs to confirm.')
                  : (hasCarried
                      ? 'Awaiting employee acceptance (includes carried-forward KPIs)'
                      : 'Awaiting employee acceptance')}
            </p>
            {data.own && !approved.acknowledgement && <Button type="button" disabled={busy} onClick={() => act('kpi-acknowledge', { version: approved.version }, 'KPIs accepted.')}>Accept KPIs</Button>}
          </div>
        )
      })()}

      {released && approved && !editing && (() => {
        const snapItems = review?.snapshot?.items || approved?.items || []
        const carrySet = new Set(review?.carryForwardKpiIds || [])
        const carriedKpis = snapItems.filter(it => carrySet.has(it.id))
        const completedCount = snapItems.filter(it => {
          if (carrySet.has(it.id)) return false
          const log = (cycle.progress || []).filter(e => e.id === it.id && e.version === approved.version).at(-1)
          const st = log?.status || 'NOT_STARTED'
          return statusMap[st]?.isCompleted || st === 'COMPLETED'
        }).length
        const isFailed = cycleOutcome === 'FAILED'
        return (
          <div className={`border-t px-5 py-5 ${isFailed ? 'border-[#FECACA] bg-[#FEF2F2]/50' : 'border-[#BBF7D0] bg-[#F0FDF4]/60'}`}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5">
                <h4 className="text-sm font-bold text-[#0F172A]">
                  {cycleLabel ? `${cycleLabel} Results Summary` : 'Cycle Results Summary'}
                </h4>
                <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-bold ${
                  isFailed ? 'bg-[#FEE2E2] text-[#B91C1C]' : 'bg-[#DCFCE7] text-[#15803D]'
                }`}>
                  {isFailed ? 'Failed' : 'Completed'}
                </span>
              </div>
              {review?.release?.at && (
                <span className="text-xs text-[#64748B]">Finalized on {dayText(review.release.at)}</span>
              )}
            </div>

            <div className="mt-3.5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-xl border border-[#E2E8F0] bg-white px-3.5 py-2.5">
                <p className="text-[10.5px] font-bold uppercase tracking-wider text-[#64748B]">KPIs Completed</p>
                <p className="mt-1 text-sm font-bold text-[#0F172A] tabular-nums">
                  {completedCount} / {snapItems.length}
                  {carriedKpis.length > 0 && (
                    <span className="ml-1.5 text-xs font-semibold text-[#B91C1C]">({carriedKpis.length} not completed)</span>
                  )}
                </p>
              </div>
              <div className="rounded-xl border border-[#E2E8F0] bg-white px-3.5 py-2.5">
                <p className="text-[10.5px] font-bold uppercase tracking-wider text-[#64748B]">
                  Reporting Manager Score{data.manager ? ` · ${data.manager}` : ''}
                </p>
                <p className="mt-1 text-sm font-bold text-[#0F172A] tabular-nums">{displayScore(review?.score)}</p>
              </div>
              <div className="rounded-xl border border-[#E2E8F0] bg-white px-3.5 py-2.5">
                <p className="text-[10.5px] font-bold uppercase tracking-wider text-[#64748B]">HR Final Rating</p>
                <p className="mt-1 text-sm font-bold text-[#0F172A]">
                  {review?.finalRating ? `${review.finalRating} · ${finalScaleItem?.label || `${review.finalRating}/3`}` : '—'}
                </p>
              </div>
              <div className="rounded-xl border border-[#E2E8F0] bg-white px-3.5 py-2.5">
                <p className="text-[10.5px] font-bold uppercase tracking-wider text-[#64748B]">Employee Acknowledgement</p>
                <p className="mt-1 text-sm font-semibold text-[#0F172A]">
                  {review?.acknowledgement?.at ? `Acknowledged ${dayText(review.acknowledgement.at)}` : 'Pending acknowledgement'}
                </p>
              </div>
            </div>

            {carriedKpis.length > 0 && (
              <div className="mt-3 rounded-xl border border-rose-200 bg-white px-3.5 py-2.5 text-xs">
                <p className="font-semibold text-[#B91C1C]">
                  Not completed &amp; carried forward to next cycle ({carriedKpis.length}):
                </p>
                <ul className="mt-1 list-disc space-y-0.5 pl-4 text-[#334155]">
                  {carriedKpis.map(it => <li key={it.id}>{it.description}</li>)}
                </ul>
              </div>
            )}

            {review?.calibrationReason && (
              <p className="mt-3 rounded-xl border border-[#E2E8F0] bg-white px-3.5 py-2.5 text-xs leading-relaxed text-[#334155]">
                <span className="font-semibold text-[#0F172A]">HR calibration / final remarks: </span>
                {review.calibrationReason}
              </p>
            )}

            {review?.acknowledgement?.comment && (
              <p className="mt-2 rounded-xl border border-[#E2E8F0] bg-white px-3.5 py-2.5 text-xs leading-relaxed text-[#334155]">
                <span className="font-semibold text-[#0F172A]">Employee acknowledgement note: </span>
                {review.acknowledgement.comment}
              </p>
            )}
          </div>
        )
      })()}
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
              {item.carriedFromCycleId && (
                <span className="inline-flex rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10.5px] font-semibold text-amber-800">
                  Carried forward from previous cycle
                </span>
              )}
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

      {histories.length > 0 && (
        <div className="space-y-2 rounded-xl border border-[#E2E8F0] bg-white p-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
              Updates &amp; Comments ({histories.length})
            </p>
            {histories.length > 4 && (
              <button type="button" className="text-[11px] font-semibold text-[#6854E8] hover:underline" onClick={openHistory}>
                View full log
              </button>
            )}
          </div>
          <ol className="max-h-56 space-y-2 overflow-y-auto pr-1">
            {[...histories].reverse().map((entry, idx) => {
              const byEmployee = entry.actorRole === 'EMPLOYEE'
              const entryCfg = entry.status ? statusMap[entry.status] : null
              const timeStr = entry.at && String(entry.at).includes('T')
                ? new Date(entry.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                : ''
              return (
                <li
                  key={`${entry.at || idx}-${idx}`}
                  className={`rounded-lg border px-3 py-2 text-xs ${
                    byEmployee
                      ? 'border-indigo-100 bg-indigo-50/40'
                      : 'border-slate-200/80 bg-slate-50/70'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`inline-flex rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${
                          byEmployee
                            ? 'bg-indigo-100 text-indigo-800'
                            : 'bg-[#6854E8]/10 text-[#5743D6]'
                        }`}
                      >
                        {byEmployee ? 'Employee' : 'Reporting Manager'}
                        {entry.actorName ? ` · ${entry.actorName}` : ''}
                      </span>
                      <Status
                        value={entry.status}
                        label={entry.statusLabel || entryCfg?.label}
                        tone={entryCfg?.tone}
                      />
                      {showPercentage && typeof entry.progressPercent === 'number' && (
                        <span className="inline-flex rounded-full bg-white px-2 py-0.5 text-[10.5px] font-bold text-[#475569] ring-1 ring-slate-200 tabular-nums">
                          {entry.progressPercent}%
                        </span>
                      )}
                    </div>
                    <span className="text-[10.5px] font-medium text-[#64748B]">
                      {dayText(entry.at)}{timeStr ? `, ${timeStr}` : ''}
                    </span>
                  </div>
                  {entry.comment ? (
                    <p className="mt-1.5 whitespace-pre-wrap wrap-anywhere leading-relaxed text-[#1E293B]">
                      {entry.comment}
                    </p>
                  ) : (
                    <p className="mt-1 italic text-[11px] text-[#94A3B8]">Status updated without comment.</p>
                  )}
                </li>
              )
            })}
          </ol>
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
              {isEmployee ? 'Progress comments / blockers' : 'Manager comments / check-in notes'}
            </label>
            <textarea
              aria-label={`Update for ${item.description}`}
              className="w-full rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-sm leading-relaxed text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#6854E8] focus:outline-none focus:ring-2 focus:ring-[#6854E8]/20"
              placeholder={noteRequired
                ? `Add a short note explaining "${selectedCfg?.label || selectedStatus}" (required)…`
                : isEmployee
                  ? 'Share progress updates or any blockers for your reporting manager…'
                  : 'Enter check-in notes, feedback, or supporting evidence…'}
              rows={3}
              maxLength={3000}
              value={note}
              onChange={event => setNote(event.target.value)}
            />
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

function ReviewTable({ data, cycleLabel = '', approved, act, busy, onAcknowledge }) {
  const review = data.cycle.review || {}
  const snapshot = review.snapshot || approved
  const editable = data.managerEdit && data.reviewOpen && (!review.status || review.status === 'DRAFT')
  const scale = review.scale || data.settings.scale
  const [ratings, setRatings] = useState(review.ratings || {})
  const [recommendation, setRecommendation] = useState(review.recommendation || '')
  const [finalRating, setFinalRating] = useState(review.recommendation || '')
  const [reason, setReason] = useState('')
  const [kpiNotes, setKpiNotes] = useState({})
  const [carryForwardIds, setCarryForwardIds] = useState(() => new Set(review.carryForwardKpiIds || []))
  const [cycleOutcomeOverride, setCycleOutcomeOverride] = useState('')
  const approvalMode = data.settings?.reviewApprovalMode || 'OVERALL'
  const individualMode = approvalMode === 'INDIVIDUAL'
  const carryForwardEnabled = Boolean(data.settings?.carryForwardUnresolvedKpis)
  const ratingsEnabled = data.settings?.enableRatings !== false
  const kpiDecisions = review.kpiDecisions || {}
  const kpiItems = snapshot?.items || []
  const decidedKpiCount = kpiItems.filter(it => {
    const d = kpiDecisions[it.id]?.decision
    return d === 'APPROVED' || (carryForwardEnabled && d === 'NOT_RESOLVED')
  }).length
  const allKpisApproved = !individualMode || (kpiItems.length > 0 && decidedKpiCount === kpiItems.length)
  const hasChangesRequested = individualMode && kpiItems.some(it => kpiDecisions[it.id]?.decision === 'CHANGES_REQUESTED')
  const effectiveCarryForwardIds = new Set([
    ...carryForwardIds,
    ...kpiItems.filter(it => carryForwardEnabled && kpiDecisions[it.id]?.decision === 'NOT_RESOLVED').map(it => it.id),
  ])
  const suggestedOutcome = (effectiveCarryForwardIds.size > 0 || (ratingsEnabled && Number(finalRating) === 1)) ? 'FAILED' : 'COMPLETED'
  const selectedOutcome = cycleOutcomeOverride || suggestedOutcome
  const entries = (snapshot.items || []).filter(item => ratings[item.id]?.rating)
  const sum = entries.reduce((total, item) => total + ratings[item.id].rating * (snapshot.custom ? item.weight : 1), 0)
  const weight = entries.reduce((total, item) => total + (snapshot.custom ? Number(item.weight) : 1), 0)
  const preview = editable && weight ? sum / weight : review.score
  const complete = !ratingsEnabled || entries.length === snapshot.items.length
  const optionLabel = value => scale.find(item => item.value === value)?.label
  const submitted = review.status === 'SUBMITTED'
  const released = review.status === 'RELEASED'
  const releasedOutcome = released
    ? (review.cycleOutcome || ((Number(review.finalRating) === 1 || (review.carryForwardKpiIds?.length || 0) > 0) ? 'FAILED' : 'COMPLETED'))
    : null
  const releasedCarryIds = new Set(review.carryForwardKpiIds || [])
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
        {ratingsEnabled && (
          <div>
            <p className="text-xs font-semibold text-indigo-800">
              {editable && !complete ? 'Provisional reporting manager score' : `Reporting manager score${data.manager ? ` · ${data.manager}` : ''}`}
            </p>
            <p className="mt-1 text-xl font-semibold text-gray-900">{displayScore(preview)}</p>
          </div>
        )}
        {released && ratingsEnabled && review.finalRating > 0 && <div>
          <p className="text-xs font-semibold text-indigo-800">HR final overall rating</p>
          <p className="mt-1 text-lg font-semibold text-gray-900">{review.finalRating} · {optionLabel(review.finalRating)}</p>
        </div>}
        {released && (
          <div>
            <p className="text-xs font-semibold text-indigo-800">{cycleLabel ? `${cycleLabel} Outcome` : 'Cycle Outcome'}</p>
            <p className={`mt-1 inline-flex items-center rounded-full px-3 py-0.5 text-sm font-bold ${
              releasedOutcome === 'FAILED'
                ? 'bg-[#FEE2E2] text-[#B91C1C]'
                : 'bg-[#DCFCE7] text-[#15803D]'
            }`}>
              {releasedOutcome === 'FAILED' ? 'Failed' : 'Completed'}
            </p>
          </div>
        )}
        {review.status && <Status value={review.status} label={performanceReviewLabels[review.status]} />}
      </div>
      <KpiTable items={snapshot.items} custom={snapshot.custom} columns={[...(ratingsEnabled ? [`Reporting manager rating (1–3)${data.manager ? ` · ${data.manager}` : ''}`] : []), 'Evidence / Comments']}
        rows={item => (
          <div className="space-y-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC]/60 p-4">
            {ratingsEnabled && (
              <KpiCell label={`Reporting manager rating (1–3)${data.manager ? ` · ${data.manager}` : ''}`}>
                {editable ? <select aria-label={`Rating for ${item.description}`} className="w-full rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-sm font-medium text-[#0F172A] focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/15" value={ratings[item.id]?.rating || ''}
                  onChange={e => update(item.id, 'rating', e.target.value ? Number(e.target.value) : null)}>
                  <option value="">Select rating…</option>
                  {scale.map(rating => <option key={rating.value} value={rating.value}>{rating.value} · {rating.label}</option>)}
                </select> : <span className="text-sm font-semibold text-[#0F172A]">{ratings[item.id]?.rating ? `${ratings[item.id].rating} · ${optionLabel(ratings[item.id].rating)}` : '—'}</span>}
              </KpiCell>
            )}
            <KpiCell label="Reporting manager evidence / review comments">
              {editable ? <ExpandableTextarea label="Review comment" className="text-left" rows={4} maxLength={3000} placeholder="Write review evidence, achievements, or coaching feedback…"
                value={ratings[item.id]?.comment || ''} onChange={value => update(item.id, 'comment', value)} />
                : <p className="whitespace-pre-wrap text-sm leading-relaxed text-[#334155]">{ratings[item.id]?.comment || '—'}</p>}
            </KpiCell>
            {individualMode && (submitted || released) && (() => {
              const dec = kpiDecisions[item.id]
              const decStatus = dec?.decision
              const noteVal = kpiNotes[item.id] ?? dec?.note ?? ''
              return (
                <KpiCell label="HR KPI approval">
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      {decStatus === 'APPROVED' && (
                        <span className="inline-flex items-center rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200">
                          Approved
                        </span>
                      )}
                      {decStatus === 'CHANGES_REQUESTED' && (
                        <span className="inline-flex items-center rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-700 ring-1 ring-amber-200">
                          Changes requested
                        </span>
                      )}
                      {decStatus === 'NOT_RESOLVED' && (
                        <span className="inline-flex items-center rounded-full bg-rose-50 px-2.5 py-0.5 text-xs font-semibold text-rose-700 ring-1 ring-rose-200">
                          Not completed · Carry forward
                        </span>
                      )}
                      {!decStatus && (
                        <span className="inline-flex items-center rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-600">
                          Pending HR approval
                        </span>
                      )}
                    </div>
                    {data.canRelease && (
                      <>
                        <input
                          type="text"
                          value={noteVal}
                          onChange={e => setKpiNotes(prev => ({ ...prev, [item.id]: e.target.value }))}
                          placeholder="Optional note (required if requesting changes)"
                          className="w-full rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs text-[#0F172A] focus:border-[#6854E8] focus:outline-none"
                        />
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => act('review-kpi-decide', { kpiId: item.id, decision: 'APPROVED', note: noteVal }, 'KPI approved.')}
                            className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
                              decStatus === 'APPROVED'
                                ? 'bg-emerald-600 text-white'
                                : 'border border-emerald-300 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                            }`}
                          >
                            Approve KPI
                          </button>
                          <button
                            type="button"
                            disabled={busy || !noteVal.trim()}
                            onClick={() => act('review-kpi-decide', { kpiId: item.id, decision: 'CHANGES_REQUESTED', note: noteVal.trim() }, 'Change requested for KPI.')}
                            className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors disabled:opacity-40 ${
                              decStatus === 'CHANGES_REQUESTED'
                                ? 'bg-amber-600 text-white'
                                : 'border border-amber-300 bg-amber-50 text-amber-700 hover:bg-amber-100'
                            }`}
                          >
                            Request changes
                          </button>
                          {carryForwardEnabled && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => act('review-kpi-decide', { kpiId: item.id, decision: 'NOT_RESOLVED', note: noteVal }, 'KPI marked not completed — will carry forward to next cycle.')}
                              className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
                                decStatus === 'NOT_RESOLVED'
                                  ? 'bg-rose-600 text-white'
                                  : 'border border-rose-300 bg-rose-50 text-rose-700 hover:bg-rose-100'
                              }`}
                            >
                              Not completed (Carry forward)
                            </button>
                          )}
                        </div>
                      </>
                    )}
                    {!data.canRelease && dec?.note && (
                      <p className="text-xs text-[#64748B]">{dec.note}</p>
                    )}
                  </div>
                </KpiCell>
              )
            })()}
            {!individualMode && carryForwardEnabled && data.canRelease && (
              <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-rose-200 bg-rose-50/50 px-3 py-2 text-xs font-medium text-rose-900">
                <input
                  type="checkbox"
                  checked={carryForwardIds.has(item.id)}
                  onChange={e => setCarryForwardIds(prev => {
                    const next = new Set(prev)
                    if (e.target.checked) next.add(item.id)
                    else next.delete(item.id)
                    return next
                  })}
                  className="h-4 w-4 rounded border-rose-300 text-rose-600 focus:ring-rose-500"
                />
                <span>Mark KPI as Not completed &amp; carry forward to next cycle</span>
              </label>
            )}
            {released && releasedCarryIds.has(item.id) && (
              <span className="inline-flex items-center rounded-full border border-rose-200 bg-rose-50 px-2.5 py-0.5 text-xs font-semibold text-rose-700">
                Not completed · Carried forward to next cycle
              </span>
            )}
          </div>
        )} />
      <div className="space-y-4 border-t border-gray-100 p-4 sm:p-5">
        {ratingsEnabled && (
          <details open className="w-full rounded-lg bg-gray-50 p-3 text-sm">
            <summary className="cursor-pointer font-medium">Rating definitions</summary>
            <dl className="mt-2 space-y-2">
              {scale.map(r => <div key={r.value}><dt className="font-medium">{r.value} · {r.label}</dt><dd className="text-gray-600">{r.definition}</dd></div>)}
            </dl>
          </details>
        )}
        {editable && <>
          {ratingsEnabled && (
            <Field label="Reporting manager’s recommended overall rating (optional)" className="max-w-xs">
              <select className={control} value={recommendation} onChange={e => setRecommendation(e.target.value)}>
                <option value="">No recommendation</option>
                {scale.map(r => <option key={r.value} value={r.value}>{r.value} · {r.label}</option>)}
              </select>
            </Field>
          )}
          <div className="flex flex-wrap justify-end gap-2">
            <Button type="button" variant="secondary" disabled={busy} onClick={() => save(false)}>Save review draft</Button>
            <Button type="button" disabled={busy || !complete} onClick={() => save(true)}>Submit review to HR</Button>
          </div>
        </>}
        {data.canRelease && <>
          {individualMode && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#6854E8]/20 bg-[#6854E8]/[0.04] px-3.5 py-2.5 text-xs">
              <span className="font-semibold text-[#334155]">
                Individual KPI approval: {decidedKpiCount} of {kpiItems.length} KPIs decided
              </span>
              {hasChangesRequested && (
                <Button
                  type="button"
                  variant="secondary"
                  disabled={busy}
                  onClick={() => act('review-return', { note: 'Returned for KPI updates.' }, 'Review returned to reporting manager.')}
                >
                  Return to manager for changes
                </Button>
              )}
            </div>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            {ratingsEnabled && (
              <Field label="HR final overall rating">
                <select className={control} value={finalRating} onChange={e => setFinalRating(e.target.value)}>
                  <option value="">Select final rating</option>
                  {scale.map(r => <option key={r.value} value={r.value}>{r.value} · {r.label}</option>)}
                </select>
              </Field>
            )}
            <Field label={`${cycleLabel || 'Cycle'} final outcome`}>
              <select className={control} value={selectedOutcome} onChange={e => setCycleOutcomeOverride(e.target.value)}>
                <option value="COMPLETED">Completed</option>
                <option value="FAILED">Failed</option>
              </select>
            </Field>
          </div>
          {carryForwardEnabled && effectiveCarryForwardIds.size > 0 && (
            <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900">
              {effectiveCarryForwardIds.size} not completed KPI{effectiveCarryForwardIds.size === 1 ? '' : 's'} will be carried forward and opened in the next cycle when you approve and share this review.
            </p>
          )}
          <ExpandableTextarea label={ratingsEnabled && review.recommendation && Number(finalRating) !== review.recommendation ? 'Calibration reason (required)' : 'Calibration reason (optional)'}
            rows={4} maxLength={3000} value={reason} onChange={setReason} />
          <div className="flex justify-end">
            <Button type="button" disabled={busy || !allKpisApproved || (ratingsEnabled && (!finalRating || (review.recommendation && Number(finalRating) !== review.recommendation && !reason.trim())))}
              onClick={() => act('review-release', {
                ...(ratingsEnabled ? { finalRating: Number(finalRating) } : {}),
                reason,
                cycleOutcome: selectedOutcome,
                carryForwardKpiIds: [...effectiveCarryForwardIds],
              }, 'Review approved and shared with the employee.')}>Approve and share review</Button>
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
