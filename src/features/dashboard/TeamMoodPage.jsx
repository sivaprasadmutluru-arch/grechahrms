import { useEffect, useState } from 'react'
import { useSelector } from 'react-redux'
import { Lock } from 'lucide-react'
import toast from 'react-hot-toast'
import api from '../../services/api'
import useAuth from '../../hooks/useAuth'
import Card from '../../components/common/Card'
import Spinner from '../../components/common/Spinner'
import MoodFaceIcon from './MoodFaceIcon'

const THEMES = ['Workload', 'Manager', 'Pay', 'Team', 'Personal', 'Other']

const PERIOD_OPTIONS = [
  { value: 'DAILY', label: 'Today' },
  { value: 'WEEKLY', label: 'This week' },
  { value: 'MONTHLY', label: 'This month' },
  { value: 'QUARTERLY', label: 'This quarter' },
  { value: 'BIANNUALLY', label: 'This half-year' },
  { value: 'ANNUALLY', label: 'This year' },
]

const BAND_COLORS = {
  GREEN: { text: 'text-[#15803D]', bg: 'bg-[#16A34A]', soft: 'bg-[#DCFCE7] text-[#15803D]', label: 'Green · healthy' },
  AMBER: { text: 'text-[#D97706]', bg: 'bg-[#F59E0B]', soft: 'bg-[#FEF3C7] text-[#B45309]', label: 'Amber · watch' },
  RED:   { text: 'text-[#DC2626]', bg: 'bg-[#EF4444]', soft: 'bg-[#FEE2E2] text-[#B91C1C]', label: 'Red · critical' },
  GREY:  { text: 'text-[#64748B]', bg: 'bg-[#94A3B8]', soft: 'bg-[#F1F5F9] text-[#64748B]', label: 'No data' },
}

const DOT_CLASS = {
  GREEN: 'bg-[#16A34A]',
  AMBER: 'bg-[#F59E0B]',
  RED: 'bg-[#EF4444]',
}

function SvgTrendChart({ trend }) {
  const w = 520
  const h = 156
  const padL = 24
  const padR = 16
  const padT = 14
  const padB = 24
  const plotW = w - padL - padR
  const plotH = h - padT - padB
  const yFor = (val) => padT + ((4 - val) / 3) * plotH
  const xFor = (i) => padL + (trend.length > 1 ? (i * plotW) / (trend.length - 1) : plotW / 2)

  const weeklyPts = trend
    .map((p, i) => (p.avgMood != null ? `${xFor(i)},${yFor(p.avgMood)}` : null))
    .filter(Boolean)
  const avgPts = trend
    .map((p, i) => (p.fourPeriodAvg != null ? `${xFor(i)},${yFor(p.fourPeriodAvg)}` : null))
    .filter(Boolean)

  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-44 overflow-visible" role="img" aria-label="8-period mood trend">
      {/* RAG horizontal background bands */}
      <rect x={padL} y={yFor(4)} width={plotW} height={yFor(3) - yFor(4)} fill="#DCFCE7" fillOpacity="0.45" />
      <rect x={padL} y={yFor(3)} width={plotW} height={yFor(2) - yFor(3)} fill="#FEF3C7" fillOpacity="0.45" />
      <rect x={padL} y={yFor(2)} width={plotW} height={yFor(1) - yFor(2)} fill="#FEE2E2" fillOpacity="0.4" />

      {[4, 3, 2, 1].map((tick) => (
        <g key={tick}>
          <line x1={padL} y1={yFor(tick)} x2={w - padR} y2={yFor(tick)} stroke="#E2E8F0" strokeWidth="1" />
          <text x={padL - 8} y={yFor(tick) + 3.5} textAnchor="end" className="fill-[#64748B] text-[10px]">
            {tick}
          </text>
        </g>
      ))}

      {avgPts.length >= 2 && (
        <polyline
          fill="none"
          stroke="#94A3B8"
          strokeWidth="1.75"
          strokeDasharray="4 4"
          points={avgPts.join(' ')}
        />
      )}

      {weeklyPts.length >= 2 && (
        <polyline
          fill="none"
          stroke="#6854E8"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          points={weeklyPts.join(' ')}
        />
      )}

      {trend.map((p, i) => (
        <g key={p.key || i}>
          {p.avgMood != null && (
            <>
              <circle
                cx={xFor(i)}
                cy={yFor(p.avgMood)}
                r={i === trend.length - 1 ? 4.5 : 3.5}
                fill={i === trend.length - 1 ? '#FFFFFF' : '#6854E8'}
                stroke="#6854E8"
                strokeWidth="2"
              />
              {i === trend.length - 1 && (
                <text
                  x={xFor(i) - 4}
                  y={yFor(p.avgMood) + 14}
                  textAnchor="middle"
                  className="fill-[#6854E8] text-[10px] font-bold"
                >
                  {p.avgMood}
                </text>
              )}
            </>
          )}
          <text x={xFor(i)} y={h - 6} textAnchor="middle" className="fill-[#64748B] text-[9.5px]">
            {p.label}
          </text>
        </g>
      ))}
    </svg>
  )
}

export default function TeamMoodPage() {
  const { user } = useAuth()
  const selectedCompanyId = useSelector(state => state.auth?.selectedCompanyId || user?.companyId || null)
  const [departmentId, setDepartmentId] = useState('')
  const [periodFilter, setPeriodFilter] = useState('')
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [taggingId, setTaggingId] = useState(null)

  useEffect(() => {
    setDepartmentId('')
    setPeriodFilter('')
  }, [selectedCompanyId])

  const loadSummary = () => {
    let active = true
    setLoading(true)
    const params = {}
    if (departmentId) params.departmentId = Number(departmentId)
    if (periodFilter) params.period = periodFilter
    api.get('/mood/team-summary', {
      params,
      headers: selectedCompanyId ? { 'X-Company-Id': selectedCompanyId } : {},
    })
      .then(res => {
        if (active) setData(res.data)
      })
      .catch(() => {
        if (active) setData(null)
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }

  useEffect(loadSummary, [selectedCompanyId, departmentId, periodFilter])

  const handleTagTheme = async (commentId, theme) => {
    setTaggingId(commentId)
    try {
      await api.patch(`/mood/comments/${commentId}/theme`, { theme }, {
        headers: selectedCompanyId ? { 'X-Company-Id': selectedCompanyId } : {},
      })
      toast.success('Theme updated')
      loadSummary()
    } catch {
      toast.error('Failed to update theme')
    } finally {
      setTaggingId(null)
    }
  }

  const teams = data?.teams || []
  const enoughData = Boolean(data?.enoughData)
  const bandStyle = BAND_COLORS[data?.band || 'GREY'] || BAND_COLORS.GREY
  const partStyle = BAND_COLORS[data?.participationBand || 'GREY'] || BAND_COLORS.GREY
  const partLabel = data?.participationBand === 'GREEN' ? 'Reliable' : data?.participationBand === 'AMBER' ? 'Fair' : 'Read with caution'
  const activeFreq = data?.period?.frequency || data?.settings?.moodFrequency || 'DAILY'
  const insights = data?.insights || []
  const trend = data?.trend || []
  const moodByDay = data?.moodByDay || []
  const teamBreakdown = data?.teamBreakdown || []
  const comments = data?.comments || []
  const themeCounts = data?.themeCounts || []
  const enps = data?.enps || {}

  const thermFillPct = data?.avgMood != null ? Math.max(8, Math.min(100, ((data.avgMood - 1) / 3) * 100)) : 0

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#6854E8]">People / Team Mood</p>
          <h1 className="mt-0.5 text-2xl font-bold tracking-tight text-[#0F172A]">Team mood</h1>
          <p className="mt-0.5 text-xs text-[#64748B]">
            Anonymous pulse · {data?.period?.label || 'Current period'} · {data?.companyName || 'Company'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            aria-label="Filter by team"
            value={departmentId}
            onChange={e => setDepartmentId(e.target.value)}
            className="rounded-xl border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-semibold text-[#334155] focus:border-[#6854E8] focus:outline-none"
          >
            <option value="">All teams (Company)</option>
            {teams.map(t => (
              <option key={t.id} value={t.id}>{t.name}</option>
            ))}
          </select>

          <select
            aria-label="Filter by period"
            value={periodFilter || activeFreq}
            onChange={e => setPeriodFilter(e.target.value)}
            className="rounded-xl border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-semibold text-[#334155] focus:border-[#6854E8] focus:outline-none"
          >
            {PERIOD_OPTIONS.map(o => (
              <option key={o.value} value={o.value}>{o.label}</option>
            ))}
          </select>
        </div>
      </div>

      {loading ? (
        <Spinner className="py-16" />
      ) : (
        <>
          {/* Insights Strip */}
          {insights.length > 0 && (
            <div className="rounded-2xl border border-[#6854E8]/20 bg-[#6854E8]/[0.05] px-5 py-4">
              <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-[#6854E8]">This period&apos;s insights</p>
              <ul className="space-y-1.5">
                {insights.map((ins, i) => (
                  <li key={i} className="flex items-start gap-2.5 text-xs text-[#334155]">
                    <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${DOT_CLASS[ins.dot] || 'bg-[#64748B]'}`} />
                    <span>{ins.text}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {!enoughData ? (
            <Card className="border-dashed border-[#CBD5E1] py-12 text-center">
              <p className="text-sm font-semibold text-[#334155]">No responses yet for this group and period.</p>
              <p className="mt-1 text-xs text-[#64748B]">
                Results appear as soon as an employee answers in this group and period.
              </p>
            </Card>
          ) : (
            <>
              {/* Row 1: Thermometer + How people felt + Participation */}
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                {/* Mood Thermometer */}
                <Card className="lg:col-span-3 flex flex-col justify-between">
                  <p className="text-xs font-semibold text-[#0F172A]">Mood thermometer</p>
                  <div className="my-4 flex items-center gap-4">
                    <div className="flex flex-col justify-between text-[10px] text-[#64748B] h-28 text-right">
                      <span>4 Great</span>
                      <span>3 Good</span>
                      <span>2 Okay</span>
                      <span>1 Low</span>
                    </div>
                    <div className="relative h-28 w-4 overflow-hidden rounded-full bg-[#F1F5F9]">
                      <div
                        className={`absolute bottom-0 left-0 right-0 rounded-full transition-all duration-300 ${bandStyle.bg}`}
                        style={{ height: `${thermFillPct}%` }}
                      />
                    </div>
                    <div>
                      <p className={`text-3xl font-bold tabular-nums ${bandStyle.text}`}>
                        {data.avgMood}<span className="text-sm font-semibold text-[#64748B]"> / 4</span>
                      </p>
                      <span className={`mt-1 inline-block rounded-full px-2.5 py-0.5 text-[10.5px] font-semibold ${bandStyle.soft}`}>
                        {bandStyle.label}
                      </span>
                      <p className="mt-2 text-[11px] font-medium text-[#334155]">
                        {data.deltaVs4Periods == null || data.deltaVs4Periods === 0
                          ? 'no change'
                          : data.deltaVs4Periods > 0
                            ? `▲ ${data.deltaVs4Periods} vs last 4 periods`
                            : `▼ ${Math.abs(data.deltaVs4Periods)} vs last 4 periods`}
                      </p>
                      {data.fourPeriodAvg != null && (
                        <p className="text-[10.5px] text-[#64748B]">4-period average: {data.fourPeriodAvg}</p>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-3 text-[10px] text-[#64748B]">
                    <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-sm bg-[#16A34A]" />3.0–4.0</span>
                    <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-sm bg-[#F59E0B]" />2.0–2.9</span>
                    <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-sm bg-[#EF4444]" />below 2.0</span>
                  </div>
                </Card>

                {/* How people felt */}
                <Card className="lg:col-span-6 flex flex-col justify-between">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-[#0F172A]">How people felt</p>
                    <p className="text-[11px] text-[#64748B]">
                      {data.weekFilterOnDaily
                        ? `% of answers this week (${data.totalAnswers})`
                        : `% of the ${data.answeredPeople} people who answered`}
                    </p>
                  </div>

                  {/* 4-segment RAG split bar */}
                  <div className="mt-3 flex h-6 w-full overflow-hidden rounded-lg text-[10.5px] font-bold text-white">
                    {data.lowPct > 0 && <div className="flex items-center justify-center bg-[#DC2626]" style={{ width: `${data.lowPct}%` }}>{data.lowPct}%</div>}
                    {data.okayPct > 0 && <div className="flex items-center justify-center bg-[#F59E0B]" style={{ width: `${data.okayPct}%` }}>{data.okayPct}%</div>}
                    {data.goodPct > 0 && <div className="flex items-center justify-center bg-[#86EFAC] text-[#14532D]" style={{ width: `${data.goodPct}%` }}>{data.goodPct}%</div>}
                    {data.greatPct > 0 && <div className="flex items-center justify-center bg-[#15803D]" style={{ width: `${data.greatPct}%` }}>{data.greatPct}%</div>}
                  </div>

                  <div className="my-4 grid grid-cols-4 gap-2 text-center">
                    {[
                      { score: 1, label: 'Low', count: data.lowCount },
                      { score: 2, label: 'Okay', count: data.okayCount },
                      { score: 3, label: 'Good', count: data.goodCount },
                      { score: 4, label: 'Great', count: data.greatCount },
                    ].map(item => (
                      <div key={item.score} className="flex flex-col items-center">
                        <MoodFaceIcon score={item.score} size={26} />
                        <span className="mt-1.5 text-xs font-semibold text-[#0F172A]">{item.label}</span>
                        <span className="text-[11px] text-[#64748B]">{item.count} {item.count === 1 ? 'person' : 'people'}</span>
                      </div>
                    ))}
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className={`rounded-xl border px-3.5 py-2.5 ${data.lowPct > 20 ? 'border-[#FECACA] bg-[#FEF2F2]' : 'border-[#E2E8F0] bg-[#F8FAFC]'}`}>
                      <p className="text-[11px] text-[#64748B]">% Low</p>
                      <p className={`text-lg font-bold tabular-nums ${data.lowPct > 20 ? 'text-[#DC2626]' : 'text-[#0F172A]'}`}>
                        {data.lowPct}%
                      </p>
                      <p className="text-[10.5px] text-[#64748B]">
                        {data.lowCount} {data.lowCount === 1 ? 'person' : 'people'} · {data.lowPct > 20 ? 'above 20% alert' : 'below the 20% alert line'}
                      </p>
                    </div>
                    <div className="rounded-xl border border-[#BBF7D0] bg-[#F0FDF4] px-3.5 py-2.5">
                      <p className="text-[11px] text-[#15803D]">% Positive (Good + Great)</p>
                      <p className="text-lg font-bold text-[#15803D] tabular-nums">{data.positivePct}%</p>
                      <p className="text-[10.5px] text-[#15803D]/80">{data.positiveCount} of {data.totalAnswers}</p>
                    </div>
                  </div>
                </Card>

                {/* Participation */}
                <Card className="lg:col-span-3 flex flex-col justify-between">
                  <div>
                    <p className="text-xs font-semibold text-[#0F172A]">Participation</p>
                    <p className={`mt-2 text-3xl font-bold tabular-nums ${partStyle.text}`}>
                      {data.participationPct != null ? `${data.participationPct}%` : '—'}
                    </p>
                    <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[#F1F5F9]">
                      <div
                        className={`h-full rounded-full ${partStyle.bg}`}
                        style={{ width: `${data.participationPct ?? 0}%` }}
                      />
                    </div>
                    <p className="mt-2 text-xs text-[#64748B]">
                      {data.answeredPeople} of {data.checkedInPeople} people answered
                    </p>
                    {data.participationPct != null && (
                      <span className={`mt-2 inline-block rounded-full px-2.5 py-0.5 text-[10.5px] font-semibold ${partStyle.soft}`}>
                        {partLabel}
                      </span>
                    )}
                  </div>
                  <div className="mt-4 flex flex-wrap gap-2 text-[10px] text-[#64748B]">
                    <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-[#16A34A]" />70%+ reliable</span>
                    <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-[#F59E0B]" />50–69% fair</span>
                    <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-[#EF4444]" />&lt;50% caution</span>
                  </div>
                </Card>
              </div>

              {/* Row 2: 8-period trend (SVG) + Mood by day (CSS bars) */}
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                <Card className={moodByDay.length > 0 ? 'lg:col-span-7' : 'lg:col-span-12'}>
                  <div className="mb-2 flex items-center justify-between">
                    <p className="text-xs font-semibold text-[#0F172A]">8-period mood trend</p>
                    <div className="flex items-center gap-4 text-[10.5px] text-[#64748B]">
                      <span className="flex items-center gap-1.5"><span className="h-0.5 w-3 bg-[#6854E8]" />Period average</span>
                      <span className="flex items-center gap-1.5"><span className="h-0.5 w-3 border-t-2 border-dashed border-[#94A3B8]" />4-period average</span>
                    </div>
                  </div>
                  <SvgTrendChart trend={trend} />
                </Card>

                {moodByDay.length > 0 && (
                  <Card className="lg:col-span-5 flex flex-col justify-between">
                    <div>
                      <p className="text-xs font-semibold text-[#0F172A]">Mood by day</p>
                      <p className="text-[11px] text-[#64748B]">Average of the last 4 weeks</p>
                    </div>
                    <div className="my-4 grid grid-cols-5 items-end gap-2.5 h-32">
                      {moodByDay.map(d => {
                        const b = BAND_COLORS[d.band || 'GREY'] || BAND_COLORS.GREY
                        const barH = d.avgMood != null ? Math.max(18, Math.round((d.avgMood / 4) * 100)) : 8
                        return (
                          <div key={d.day} className="flex flex-col items-center justify-end h-full">
                            <span className="mb-1 text-[10.5px] font-semibold text-[#334155] tabular-nums">
                              {d.avgMood ?? '—'}
                            </span>
                            <div
                              className={`w-full rounded-t-lg transition-all duration-300 ${b.bg}`}
                              style={{ height: `${barH}%` }}
                            />
                            <span className="mt-1.5 text-[10.5px] font-medium text-[#64748B]">{d.day}</span>
                          </div>
                        )
                      })}
                    </div>
                    {data.lowestDayName && (
                      <p className="text-[11px] text-[#64748B]">
                        {data.lowestDayName} is the lowest day. Consider lighter {data.lowestDayName} meetings.
                      </p>
                    )}
                  </Card>
                )}
              </div>

              {/* Row 3: Mood by team */}
              <Card>
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-[#0F172A]">Mood by team</p>
                  <p className="text-[11px] text-[#64748B]">Teams show only when 5 or more different people answered</p>
                </div>
                {data.hideAllTeams ? (
                  <p className="py-6 text-center text-xs text-[#64748B]">
                    Team breakdown is hidden because only one team has fewer than 5 responses (to protect anonymity).
                  </p>
                ) : teamBreakdown.length === 0 ? (
                  <p className="py-6 text-center text-xs text-[#94A3B8]">No team responses in this period yet.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-[#E2E8F0] text-[10.5px] uppercase tracking-wider text-[#64748B]">
                        <tr>
                          <th className="py-2.5 pr-4">Team</th>
                          <th className="px-3 py-2.5">Answered</th>
                          <th className="px-3 py-2.5">Average mood</th>
                          <th className="px-3 py-2.5">% Positive</th>
                          <th className="px-3 py-2.5">% Low</th>
                          <th className="pl-3 py-2.5">Vs 4 periods</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#F1F5F9]">
                        {teamBreakdown.map(t => {
                          if (t.hidden) {
                            return (
                              <tr key={t.departmentId}>
                                <td className="py-3 pr-4 font-semibold text-[#0F172A]">{t.teamName}</td>
                                <td className="px-3 py-3 text-[#64748B]">{t.answered} people</td>
                                <td colSpan={4} className="px-3 py-3 italic text-[#94A3B8]">
                                  No responses yet
                                </td>
                              </tr>
                            )
                          }
                          const tb = BAND_COLORS[t.band || 'GREY'] || BAND_COLORS.GREY
                          return (
                            <tr key={t.departmentId}>
                              <td className="py-3 pr-4 font-semibold text-[#0F172A]">{t.teamName}</td>
                              <td className="px-3 py-3 text-[#64748B]">{t.answered} people</td>
                              <td className="px-3 py-3">
                                <span className={`inline-block rounded-full px-2.5 py-0.5 font-semibold tabular-nums ${tb.soft}`}>
                                  {t.avgMood} / 4
                                </span>
                              </td>
                              <td className="px-3 py-3 font-medium text-[#0F172A] tabular-nums">{t.positivePct}%</td>
                              <td className="px-3 py-3">
                                <span className={t.lowAlert ? 'rounded-md bg-[#FEE2E2] px-2 py-0.5 font-semibold text-[#B91C1C]' : 'text-[#334155]'}>
                                  {t.lowPct}% {t.lowAlert ? '⚠' : ''}
                                </span>
                              </td>
                              <td className="pl-3 py-3 font-medium">
                                {t.deltaVs4Periods == null || t.deltaVs4Periods === 0
                                  ? <span className="text-[#64748B]">no change</span>
                                  : t.deltaVs4Periods > 0
                                    ? <span className="text-[#15803D]">▲ {t.deltaVs4Periods}</span>
                                    : <span className="text-[#DC2626]">▼ {Math.abs(t.deltaVs4Periods)}</span>}
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </Card>

              {/* Row 4: What's behind the low days + eNPS */}
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                <Card>
                  <p className="text-xs font-semibold text-[#0F172A]">What&apos;s behind the low days</p>
                  <p className="text-[11px] text-[#64748B]">Themes from optional comments after 😕 Low · no names, no dates</p>

                  {themeCounts.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {themeCounts.map(tc => (
                        <span key={tc.theme} className="rounded-full bg-[#6854E8]/10 px-2.5 py-0.5 text-[11px] font-semibold text-[#6854E8]">
                          {tc.theme} · {tc.count}
                        </span>
                      ))}
                    </div>
                  )}

                  {comments.length === 0 ? (
                    <p className="py-6 text-center text-xs text-[#94A3B8]">No anonymous comments in this period.</p>
                  ) : (
                    <div className="mt-3 space-y-2.5">
                      {comments.map(c => (
                        <div key={c.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 text-xs">
                          <span className="italic text-[#334155]">&ldquo;{c.comment}&rdquo;</span>
                          <select
                            aria-label="Tag comment theme"
                            disabled={taggingId === c.id}
                            value={c.theme || ''}
                            onChange={e => handleTagTheme(c.id, e.target.value)}
                            className="rounded-lg border border-[#CBD5E1] bg-white px-2 py-1 text-[11px] font-medium text-[#475569] focus:border-[#6854E8] focus:outline-none"
                          >
                            <option value="">Tag theme…</option>
                            {THEMES.map(th => (
                              <option key={th} value={th}>{th}</option>
                            ))}
                          </select>
                        </div>
                      ))}
                    </div>
                  )}
                </Card>

                <Card>
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-semibold text-[#0F172A]">eNPS</p>
                    <span className="rounded-full bg-[#6854E8]/10 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#6854E8]">
                      {enps.enabled ? `Live · ${enps.frequency || 'Quarterly'}` : 'Off'}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-[#64748B]">
                    &ldquo;How likely are you to recommend this company as a place to work?&rdquo; (0–10)
                  </p>

                  {!enps.enabled ? (
                    <p className="py-8 text-center text-xs text-[#94A3B8]">
                      Enable eNPS in Company Settings → Team Mood to start collecting scores.
                    </p>
                  ) : !enps.enoughData ? (
                    <p className="py-8 text-center text-xs text-[#64748B]">
                      No eNPS responses yet for this group and period.
                    </p>
                  ) : (
                    <div className="mt-4 space-y-3">
                      <div className="flex flex-wrap items-baseline gap-2.5">
                        <span className={`text-3xl font-bold tabular-nums ${(BAND_COLORS[enps.band] || BAND_COLORS.GREY).text}`}>
                          {enps.score > 0 ? `+${enps.score}` : enps.score}
                        </span>
                        <span className="text-xs text-[#64748B]">
                          {enps.periodLabel} · {enps.answered} people answered
                          {enps.delta != null && (
                            <span className={`ml-1.5 font-semibold ${enps.delta >= 0 ? 'text-[#15803D]' : 'text-[#DC2626]'}`}>
                              · {enps.delta >= 0 ? `▲ ${enps.delta}` : `▼ ${Math.abs(enps.delta)}`} vs {enps.prevPeriodLabel}
                            </span>
                          )}
                        </span>
                      </div>

                      <div className="flex h-6 w-full overflow-hidden rounded-lg text-[10.5px] font-bold text-white">
                        {enps.detractorsPct > 0 && <div className="flex items-center justify-center bg-[#DC2626]" style={{ width: `${enps.detractorsPct}%` }}>{enps.detractorsPct}%</div>}
                        {enps.passivesPct > 0 && <div className="flex items-center justify-center bg-[#CBD5E1] text-[#334155]" style={{ width: `${enps.passivesPct}%` }}>{enps.passivesPct}%</div>}
                        {enps.promotersPct > 0 && <div className="flex items-center justify-center bg-[#15803D]" style={{ width: `${enps.promotersPct}%` }}>{enps.promotersPct}%</div>}
                      </div>

                      <div className="flex flex-wrap justify-between text-[10.5px] text-[#64748B]">
                        <span>Detractors 0–6</span>
                        <span>Passives 7–8</span>
                        <span>Promoters 9–10</span>
                      </div>
                      <p className="text-[11px] text-[#64748B]">
                        eNPS = % Promoters − % Detractors ({enps.promotersPct} − {enps.detractorsPct} = {enps.score > 0 ? `+${enps.score}` : enps.score})
                      </p>
                    </div>
                  )}
                </Card>
              </div>
            </>
          )}

          {/* Privacy Footer */}
          <div className="flex items-center justify-center gap-1.5 py-2 text-[11px] text-[#64748B]">
            <Lock className="h-3.5 w-3.5 text-[#94A3B8]" />
            <span>Individual answers are never shown. Results appear only when 5 or more different people have answered.</span>
          </div>
        </>
      )}
    </div>
  )
}
