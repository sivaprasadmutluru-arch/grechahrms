import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Smile, AlertCircle, ArrowRight } from 'lucide-react'
import api from '../../services/api'
import Card from '../../components/common/Card'
import MoodFaceIcon from './MoodFaceIcon'

const BAND_COLORS = {
  GREEN: { bg: 'bg-[#16A34A]', text: 'text-[#15803D]', soft: 'bg-[#DCFCE7] text-[#15803D]', label: 'Green · healthy' },
  AMBER: { bg: 'bg-[#F59E0B]', text: 'text-[#D97706]', soft: 'bg-[#FEF3C7] text-[#B45309]', label: 'Amber · watch' },
  RED:   { bg: 'bg-[#EF4444]', text: 'text-[#DC2626]', soft: 'bg-[#FEE2E2] text-[#B91C1C]', label: 'Red · check in' },
  GREY:  { bg: 'bg-[#94A3B8]', text: 'text-[#64748B]', soft: 'bg-[#F1F5F9] text-[#475569]', label: 'No data' },
}

export default function TeamMoodCard({ companyId }) {
  const [departmentId, setDepartmentId] = useState('')
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    setDepartmentId('')
  }, [companyId])

  useEffect(() => {
    let active = true
    setLoading(true)
    api.get('/mood/team-summary', {
      params: departmentId ? { departmentId: Number(departmentId) } : {},
      headers: companyId ? { 'X-Company-Id': companyId } : {},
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
  }, [companyId, departmentId])

  const teams = data?.teams || []
  const enoughData = Boolean(data?.enoughData)
  const topInsight = data?.insights?.[0]
  const bandStyle = BAND_COLORS[data?.band || 'GREY'] || BAND_COLORS.GREY
  const partStyle = BAND_COLORS[data?.participationBand || 'GREY'] || BAND_COLORS.GREY
  const partLabel = data?.participationBand === 'GREEN' ? 'Reliable' : data?.participationBand === 'AMBER' ? 'Fair' : 'Read with caution'
  const thermFillPct = data?.avgMood != null ? Math.max(8, Math.min(100, ((data.avgMood - 1) / 3) * 100)) : 0

  return (
    <Card className="mb-6 border-[#6854E8]/20">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#6854E8]/10 text-[#6854E8]">
            <Smile className="h-4 w-4" strokeWidth={2} />
          </div>
          <div>
            <h3 className="text-[14.5px] font-semibold text-[#0F172A]">Team mood</h3>
            <p className="text-xs text-[#64748B]">
              Anonymous engagement pulse · {data?.period?.label || 'Current period'}
              {data?.companyName ? ` · ${data.companyName}` : ''}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {teams.length > 0 && (
            <select
              aria-label="Filter team mood by team"
              value={departmentId}
              onChange={e => setDepartmentId(e.target.value)}
              className="rounded-xl border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-semibold text-[#334155] focus:border-[#6854E8] focus:outline-none"
            >
              <option value="">All teams (Company)</option>
              {teams.map(t => (
                <option key={t.id} value={t.id}>{t.name}</option>
              ))}
            </select>
          )}
          <Link
            to="/team-mood"
            className="inline-flex items-center gap-1 rounded-xl border border-[#6854E8]/25 bg-[#6854E8]/8 px-3 py-1.5 text-xs font-semibold text-[#6854E8] transition-colors hover:bg-[#6854E8] hover:text-white"
          >
            <span>Open Team Mood</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>

      {topInsight && enoughData && (
        <div className="mb-4 flex items-center gap-2 rounded-xl border border-[#6854E8]/20 bg-[#6854E8]/[0.04] px-3.5 py-2 text-xs text-[#334155]">
          <AlertCircle className="h-4 w-4 shrink-0 text-[#6854E8]" />
          <span>{topInsight.text}</span>
        </div>
      )}

      {loading ? (
        <p className="py-6 text-center text-xs text-[#94A3B8]">Loading team mood…</p>
      ) : !enoughData ? (
        <div className="rounded-xl border border-dashed border-[#6854E8]/25 bg-[#6854E8]/[0.03] px-4 py-6 text-center">
          <p className="text-sm font-semibold text-[#334155]">No responses yet for this group and period.</p>
          <p className="mt-1 text-xs text-[#64748B]">Results appear as soon as an employee submits their mood.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          {/* Mood thermometer */}
          <div className="lg:col-span-3 flex flex-col justify-between rounded-xl border border-[#E2E8F0] bg-white p-4">
            <p className="text-xs font-semibold text-[#0F172A]">Mood thermometer</p>
            <div className="my-4 flex items-center gap-4">
              <div className="flex h-28 flex-col justify-between text-right text-[10px] text-[#64748B]">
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
            <div className="flex flex-wrap items-center gap-3 text-[10px] text-[#64748B]">
              <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-sm bg-[#16A34A]" />3.0–4.0</span>
              <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-sm bg-[#F59E0B]" />2.0–2.9</span>
              <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-sm bg-[#EF4444]" />below 2.0</span>
            </div>
          </div>

          {/* How people felt */}
          <div className="lg:col-span-6 flex flex-col justify-between rounded-xl border border-[#E2E8F0] bg-white p-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold text-[#0F172A]">How people felt</p>
              <p className="text-[11px] text-[#64748B]">
                {data.weekFilterOnDaily
                  ? `% of answers this week (${data.totalAnswers})`
                  : `% of the ${data.answeredPeople} people who answered`}
              </p>
            </div>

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
          </div>

          {/* Participation */}
          <div className="lg:col-span-3 flex flex-col justify-between rounded-xl border border-[#E2E8F0] bg-white p-4">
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
          </div>
        </div>
      )}

      {!loading && data?.enps?.enabled && (
        <div className="mt-4 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs font-semibold text-[#0F172A]">eNPS — Employee Net Promoter Score</p>
              <p className="text-[11px] text-[#64748B]">
                {data.enps.cycleLabel || 'Current cycle'} · How likely employees are to recommend working here
              </p>
            </div>
            <Link to="/team-mood" className="text-xs font-semibold text-[#6854E8] hover:underline">
              View details →
            </Link>
          </div>
          {!data.enps.enoughData ? (
            <p className="mt-3 text-xs text-[#64748B]">No eNPS responses yet for this cycle.</p>
          ) : (
            <div className="mt-3 flex flex-wrap items-center gap-6">
              <div>
                <p className={`text-3xl font-bold tabular-nums ${
                  data.enps.score >= 30 ? 'text-[#15803D]' : data.enps.score >= 0 ? 'text-[#D97706]' : 'text-[#DC2626]'
                }`}>
                  {data.enps.score > 0 ? `+${data.enps.score}` : data.enps.score}
                </p>
                <p className="text-[11px] text-[#64748B]">
                  {data.enps.answered} {data.enps.answered === 1 ? 'response' : 'responses'}
                  {data.enps.delta != null && data.enps.delta !== 0 && (
                    <span className="ml-1.5 font-medium text-[#334155]">
                      · {data.enps.delta > 0 ? `▲ +${data.enps.delta}` : `▼ ${data.enps.delta}`} vs last cycle
                    </span>
                  )}
                </p>
              </div>
              <div className="min-w-[220px] flex-1 space-y-2">
                <div className="flex h-5 w-full overflow-hidden rounded-lg text-[10px] font-bold text-white">
                  {data.enps.promotersPct > 0 && <div className="flex items-center justify-center bg-[#16A34A]" style={{ width: `${data.enps.promotersPct}%` }}>{data.enps.promotersPct}%</div>}
                  {data.enps.passivesPct > 0 && <div className="flex items-center justify-center bg-[#F59E0B]" style={{ width: `${data.enps.passivesPct}%` }}>{data.enps.passivesPct}%</div>}
                  {data.enps.detractorsPct > 0 && <div className="flex items-center justify-center bg-[#EF4444]" style={{ width: `${data.enps.detractorsPct}%` }}>{data.enps.detractorsPct}%</div>}
                </div>
                <div className="flex flex-wrap gap-4 text-[11px] text-[#64748B]">
                  <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-[#16A34A]" />Promoters (9–10): {data.enps.promotersPct}%</span>
                  <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-[#F59E0B]" />Passives (7–8): {data.enps.passivesPct}%</span>
                  <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-[#EF4444]" />Detractors (0–6): {data.enps.detractorsPct}%</span>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </Card>
  )
}
