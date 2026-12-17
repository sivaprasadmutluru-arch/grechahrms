package com.example.demo.mood;

import com.example.demo.auth.security.UserPrincipal;
import com.example.demo.common.context.AccessScopeContext;
import com.example.demo.common.exception.BadRequestException;
import com.example.demo.employee.entity.Employee;
import com.example.demo.employee.repository.EmployeeRepository;
import jakarta.persistence.EntityManager;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.sql.Date;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.time.temporal.IsoFields;
import java.time.temporal.TemporalAdjusters;
import java.util.*;

@Service
@RequiredArgsConstructor
public class MoodService {

    static final ZoneId ZONE = ZoneId.of("Asia/Dubai");
    static final int MIN_RESPONSES = 1;
    private static final DateTimeFormatter SHORT_DAY = DateTimeFormatter.ofPattern("d MMM", Locale.ENGLISH);
    private static final DateTimeFormatter MONTH_LABEL = DateTimeFormatter.ofPattern("MMM yy", Locale.ENGLISH);
    private static final Set<String> VALID_MOOD_FREQS = Set.of("DAILY", "WEEKLY", "MONTHLY", "QUARTERLY", "BIANNUALLY", "ANNUALLY");
    private static final Set<String> VALID_ENPS_FREQS = Set.of("MONTHLY", "QUARTERLY", "BIANNUALLY", "ANNUALLY");
    private static final Set<String> VALID_THEMES = Set.of("Workload", "Manager", "Pay", "Team", "Personal", "Other");

    private final EntityManager em;
    private final EmployeeRepository employeeRepository;

    public record MoodSettingsDto(boolean moodMeterEnabled, String moodFrequency, boolean enpsEnabled, String enpsFrequency) {}

    private record PeriodBounds(String key, LocalDate start, LocalDate end, String label) {}

    @Transactional
    public Map<String, Object> status(UserPrincipal user, Long headerCompanyId) {
        ensureTables();
        Employee emp = resolveEmployee(user);
        if (emp == null) {
            return Map.of("moodDue", false, "enpsDue", false, "alreadyRespondedToday", true);
        }
        Long companyId = resolveCompanyId(emp, headerCompanyId);
        if (companyId == null) {
            return Map.of("moodDue", false, "enpsDue", false, "alreadyRespondedToday", true);
        }
        MoodSettingsDto cfg = loadSettings(companyId);
        LocalDate today = LocalDate.now(ZONE);

        boolean moodDue = false;
        if (cfg.moodMeterEnabled()) {
            PeriodBounds moodPeriod = periodFor(cfg.moodFrequency(), today);
            Number moodCnt = (Number) em.createNativeQuery(
                            "SELECT COUNT(*) FROM mood_daily_receipts " +
                            "WHERE company_id = :cid AND employee_id = :eid " +
                            "AND (period_key = :pk OR (period_key IS NULL AND check_in_date BETWEEN :s AND :e))")
                    .setParameter("cid", companyId)
                    .setParameter("eid", emp.getId())
                    .setParameter("pk", moodPeriod.key())
                    .setParameter("s", Date.valueOf(moodPeriod.start()))
                    .setParameter("e", Date.valueOf(moodPeriod.end()))
                    .getSingleResult();
            moodDue = moodCnt == null || moodCnt.longValue() == 0;
        }

        boolean enpsDue = false;
        if (cfg.enpsEnabled()) {
            PeriodBounds enpsPeriod = periodFor(cfg.enpsFrequency(), today);
            Number enpsCnt = (Number) em.createNativeQuery(
                            "SELECT COUNT(*) FROM enps_period_receipts " +
                            "WHERE company_id = :cid AND employee_id = :eid AND period_key = :pk")
                    .setParameter("cid", companyId)
                    .setParameter("eid", emp.getId())
                    .setParameter("pk", enpsPeriod.key())
                    .getSingleResult();
            enpsDue = enpsCnt == null || enpsCnt.longValue() == 0;
        }

        String companyName = resolveCompanyName(companyId);
        Map<String, Object> res = new LinkedHashMap<>();
        res.put("moodDue", moodDue);
        res.put("enpsDue", enpsDue);
        res.put("alreadyRespondedToday", !moodDue && !enpsDue);
        res.put("moodFrequency", cfg.moodFrequency());
        res.put("enpsFrequency", cfg.enpsFrequency());
        res.put("companyName", companyName);
        return res;
    }

    @Transactional
    public Map<String, Object> respond(UserPrincipal user, Long headerCompanyId, Map<String, Object> body) {
        ensureTables();
        Employee emp = resolveEmployee(user);
        if (emp == null) {
            throw new BadRequestException("Employee profile not found for this account.");
        }
        Long companyId = resolveCompanyId(emp, headerCompanyId);
        if (companyId == null) {
            throw new BadRequestException("Company context is required.");
        }

        MoodSettingsDto cfg = loadSettings(companyId);
        LocalDate today = LocalDate.now(ZONE);
        LocalDate weekStart = today.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));
        Long deptId = emp.getDepartment() != null ? emp.getDepartment().getId() : null;
        String deptName = emp.getDepartment() != null ? emp.getDepartment().getName() : null;
        String anonCode = anonymizeEmployee(companyId, emp.getId());

        boolean savedAny = false;

        if (cfg.moodMeterEnabled() && body.get("moodScore") instanceof Number n) {
            int moodScore = n.intValue();
            if (moodScore < 1 || moodScore > 4) {
                throw new BadRequestException("Mood score must be between 1 and 4.");
            }
            String comment = null;
            if (moodScore == 1 && body.get("comment") != null) {
                String raw = String.valueOf(body.get("comment")).trim();
                if (!raw.isEmpty()) {
                    comment = raw.length() > 280 ? raw.substring(0, 280) : raw;
                }
            }
            PeriodBounds moodPeriod = periodFor(cfg.moodFrequency(), today);
            Number existing = (Number) em.createNativeQuery(
                            "SELECT COUNT(*) FROM mood_daily_receipts " +
                            "WHERE company_id = :cid AND employee_id = :eid " +
                            "AND (period_key = :pk OR (period_key IS NULL AND check_in_date BETWEEN :s AND :e))")
                    .setParameter("cid", companyId)
                    .setParameter("eid", emp.getId())
                    .setParameter("pk", moodPeriod.key())
                    .setParameter("s", Date.valueOf(moodPeriod.start()))
                    .setParameter("e", Date.valueOf(moodPeriod.end()))
                    .getSingleResult();
            if (existing == null || existing.longValue() == 0) {
                em.createNativeQuery(
                                "INSERT INTO mood_daily_receipts (company_id, employee_id, check_in_date, period_key, action) " +
                                "VALUES (:cid, :eid, :dt, :pk, 'SUBMITTED') " +
                                "ON CONFLICT (company_id, employee_id, check_in_date) DO UPDATE SET period_key = EXCLUDED.period_key")
                        .setParameter("cid", companyId)
                        .setParameter("eid", emp.getId())
                        .setParameter("dt", Date.valueOf(today))
                        .setParameter("pk", moodPeriod.key())
                        .executeUpdate();

                em.createNativeQuery(
                                "INSERT INTO mood_check_ins (company_id, department_id, department_name, check_in_date, week_start, mood_score, comment, anon_code, period_key) " +
                                "VALUES (:cid, :did, :dname, :dt, :ws, :score, :cmt, :anon, :pk)")
                        .setParameter("cid", companyId)
                        .setParameter("did", deptId)
                        .setParameter("dname", deptName)
                        .setParameter("dt", Date.valueOf(today))
                        .setParameter("ws", Date.valueOf(weekStart))
                        .setParameter("score", moodScore)
                        .setParameter("cmt", comment)
                        .setParameter("anon", anonCode)
                        .setParameter("pk", moodPeriod.key())
                        .executeUpdate();
                savedAny = true;
            }
        }

        if (cfg.enpsEnabled() && body.get("enpsScore") instanceof Number en) {
            int enpsScore = en.intValue();
            if (enpsScore < 0 || enpsScore > 10) {
                throw new BadRequestException("eNPS score must be between 0 and 10.");
            }
            PeriodBounds enpsPeriod = periodFor(cfg.enpsFrequency(), today);
            int inserted = em.createNativeQuery(
                            "INSERT INTO enps_period_receipts (company_id, employee_id, period_key) " +
                            "VALUES (:cid, :eid, :pk) ON CONFLICT (company_id, employee_id, period_key) DO NOTHING")
                    .setParameter("cid", companyId)
                    .setParameter("eid", emp.getId())
                    .setParameter("pk", enpsPeriod.key())
                    .executeUpdate();
            if (inserted > 0) {
                em.createNativeQuery(
                                "INSERT INTO enps_responses (company_id, department_id, department_name, period_key, score, anon_code) " +
                                "VALUES (:cid, :did, :dname, :pk, :score, :anon)")
                        .setParameter("cid", companyId)
                        .setParameter("did", deptId)
                        .setParameter("dname", deptName)
                        .setParameter("pk", enpsPeriod.key())
                        .setParameter("score", enpsScore)
                        .setParameter("anon", anonCode)
                        .executeUpdate();
                savedAny = true;
            }
        }

        return Map.of("saved", savedAny);
    }

    @Transactional
    public Map<String, Object> getSettings(Long headerCompanyId) {
        ensureTables();
        Long companyId = resolveAdminCompanyId(headerCompanyId);
        if (companyId == null) {
            throw new BadRequestException("Company context is required.");
        }
        MoodSettingsDto cfg = loadSettings(companyId);
        return settingsMap(cfg);
    }

    @Transactional
    public Map<String, Object> saveSettings(Long headerCompanyId, Map<String, Object> body) {
        ensureTables();
        Long companyId = resolveAdminCompanyId(headerCompanyId);
        if (companyId == null) {
            throw new BadRequestException("Company context is required.");
        }
        boolean moodEnabled = body.get("moodMeterEnabled") == null || Boolean.TRUE.equals(body.get("moodMeterEnabled"));
        String moodFreq = normalizeFreq(body.get("moodFrequency"), VALID_MOOD_FREQS, "DAILY");
        boolean enpsEnabled = Boolean.TRUE.equals(body.get("enpsEnabled"));
        String enpsFreq = normalizeFreq(body.get("enpsFrequency"), VALID_ENPS_FREQS, "QUARTERLY");

        em.createNativeQuery(
                        "INSERT INTO mood_settings (company_id, mood_meter_enabled, mood_frequency, enps_enabled, enps_frequency, updated_at) " +
                        "VALUES (:cid, :me, :mf, :ee, :ef, NOW()) " +
                        "ON CONFLICT (company_id) DO UPDATE SET " +
                        "mood_meter_enabled = EXCLUDED.mood_meter_enabled, " +
                        "mood_frequency = EXCLUDED.mood_frequency, " +
                        "enps_enabled = EXCLUDED.enps_enabled, " +
                        "enps_frequency = EXCLUDED.enps_frequency, " +
                        "updated_at = NOW()")
                .setParameter("cid", companyId)
                .setParameter("me", moodEnabled)
                .setParameter("mf", moodFreq)
                .setParameter("ee", enpsEnabled)
                .setParameter("ef", enpsFreq)
                .executeUpdate();

        return settingsMap(new MoodSettingsDto(moodEnabled, moodFreq, enpsEnabled, enpsFreq));
    }

    @Transactional
    public Map<String, Object> tagCommentTheme(Long headerCompanyId, Long commentId, String theme) {
        ensureTables();
        Long companyId = resolveAdminCompanyId(headerCompanyId);
        if (companyId == null) {
            throw new BadRequestException("Company context is required.");
        }
        String normalized = (theme == null || theme.isBlank()) ? null : theme.trim();
        if (normalized != null && !VALID_THEMES.contains(normalized)) {
            throw new BadRequestException("Invalid theme.");
        }
        int updated = em.createNativeQuery(
                        "UPDATE mood_check_ins SET theme = :thm WHERE id = :id AND company_id = :cid")
                .setParameter("thm", normalized)
                .setParameter("id", commentId)
                .setParameter("cid", companyId)
                .executeUpdate();
        if (updated == 0) {
            throw new BadRequestException("Comment not found.");
        }
        return Map.of("id", commentId, "theme", normalized == null ? "" : normalized);
    }

    @Transactional
    public Map<String, Object> teamSummary(Long headerCompanyId, Long departmentId, String requestedPeriod) {
        ensureTables();
        Long companyId = resolveAdminCompanyId(headerCompanyId);
        if (companyId == null) {
            return emptySummary("DAILY");
        }

        MoodSettingsDto cfg = loadSettings(companyId);
        String activeFreq = normalizePeriodFilter(requestedPeriod, cfg.moodFrequency());
        LocalDate today = LocalDate.now(ZONE);
        PeriodBounds currentPeriod = periodFor(activeFreq, today);

        @SuppressWarnings("unchecked")
        List<Object[]> deptRows = em.createNativeQuery(
                        "SELECT id, name FROM departments WHERE company_id = :cid ORDER BY name")
                .setParameter("cid", companyId)
                .getResultList();
        List<Map<String, Object>> teams = new ArrayList<>();
        for (Object[] r : deptRows) {
            teams.add(Map.of("id", ((Number) r[0]).longValue(), "name", String.valueOf(r[1])));
        }

        String deptClause = departmentId != null ? " AND department_id = :did" : "";

        // Build 8 periods (oldest -> newest, index 7 = currentPeriod)
        List<PeriodBounds> periods = new ArrayList<>();
        for (int i = 7; i >= 0; i--) {
            periods.add(shiftPeriod(activeFreq, currentPeriod, i));
        }
        LocalDate earliestStart = periods.get(0).start();

        var periodAggQuery = em.createNativeQuery(
                        "SELECT check_in_date, mood_score, COALESCE(anon_code, 'r_' || id::text) " +
                        "FROM mood_check_ins " +
                        "WHERE company_id = :cid AND check_in_date >= :earliest" + deptClause)
                .setParameter("cid", companyId)
                .setParameter("earliest", Date.valueOf(earliestStart));
        if (departmentId != null) {
            periodAggQuery.setParameter("did", departmentId);
        }
        @SuppressWarnings("unchecked")
        List<Object[]> rawAnswers = periodAggQuery.getResultList();

        // Bucket answers into each of the 8 periods
        List<List<Object[]>> bucketed = new ArrayList<>();
        for (int i = 0; i < 8; i++) bucketed.add(new ArrayList<>());
        for (Object[] row : rawAnswers) {
            LocalDate dt = ((Date) row[0]).toLocalDate();
            for (int i = 0; i < 8; i++) {
                PeriodBounds pb = periods.get(i);
                if (!dt.isBefore(pb.start()) && !dt.isAfter(pb.end())) {
                    bucketed.get(i).add(row);
                    break;
                }
            }
        }

        // Compute per-period metrics enforcing MIN_RESPONSES = 5 distinct people
        List<Map<String, Object>> trend = new ArrayList<>();
        Double[] rawPeriodAvg = new Double[8];
        for (int i = 0; i < 8; i++) {
            PeriodBounds pb = periods.get(i);
            List<Object[]> rows = bucketed.get(i);
            long distinctPeople = rows.stream().map(r -> String.valueOf(r[2])).distinct().count();
            boolean ok = distinctPeople >= MIN_RESPONSES;
            double avg = rows.isEmpty() ? 0 : rows.stream().mapToInt(r -> ((Number) r[1]).intValue()).average().orElse(0);
            rawPeriodAvg[i] = ok ? round1(avg) : null;

            Double fourAvg = null;
            int prevCount = 0;
            double prevSum = 0;
            for (int j = Math.max(0, i - 4); j < i; j++) {
                if (rawPeriodAvg[j] != null) {
                    prevSum += rawPeriodAvg[j];
                    prevCount++;
                }
            }
            if (prevCount > 0) fourAvg = round1(prevSum / prevCount);

            Map<String, Object> pt = new LinkedHashMap<>();
            pt.put("key", pb.key());
            pt.put("label", pb.label());
            pt.put("enoughData", ok);
            pt.put("distinctPeople", ok ? distinctPeople : 0);
            pt.put("avgMood", ok ? round1(avg) : null);
            pt.put("fourPeriodAvg", fourAvg);
            trend.add(pt);
        }

        // Current period summary
        List<Object[]> curRows = bucketed.get(7);
        long distinctPeople = curRows.stream().map(r -> String.valueOf(r[2])).distinct().count();
        boolean enoughData = distinctPeople >= MIN_RESPONSES;

        long lowCount = 0, okayCount = 0, goodCount = 0, greatCount = 0;
        double sumScore = 0;
        for (Object[] r : curRows) {
            int s = ((Number) r[1]).intValue();
            sumScore += s;
            switch (s) {
                case 1 -> lowCount++;
                case 2 -> okayCount++;
                case 3 -> goodCount++;
                case 4 -> greatCount++;
                default -> {}
            }
        }
        long totalAnswers = curRows.size();
        Double avgMood = enoughData && totalAnswers > 0 ? round1(sumScore / totalAnswers) : null;
        String band = avgMood == null ? "GREY" : (avgMood >= 3.0 ? "GREEN" : (avgMood >= 2.0 ? "AMBER" : "RED"));

        Double fourPeriodAvg = trend.get(7).get("fourPeriodAvg") instanceof Double d ? d : null;
        Double deltaVs4Periods = (avgMood != null && fourPeriodAvg != null) ? round1(avgMood - fourPeriodAvg) : null;
        if (deltaVs4Periods != null && Math.abs(deltaVs4Periods) < 0.1) deltaVs4Periods = 0.0;

        Integer lowPct = enoughData && totalAnswers > 0 ? (int) Math.round((lowCount * 100.0) / totalAnswers) : null;
        Integer okayPct = enoughData && totalAnswers > 0 ? (int) Math.round((okayCount * 100.0) / totalAnswers) : null;
        Integer goodPct = enoughData && totalAnswers > 0 ? (int) Math.round((goodCount * 100.0) / totalAnswers) : null;
        Integer greatPct = enoughData && totalAnswers > 0 ? (int) Math.round((greatCount * 100.0) / totalAnswers) : null;
        Integer positivePct = enoughData && totalAnswers > 0 ? (int) Math.round(((goodCount + greatCount) * 100.0) / totalAnswers) : null;

        // Participation: distinct people who answered / people who checked in at least once in period
        long checkedInPeople = countCheckedInEmployees(companyId, departmentId, currentPeriod.start(), currentPeriod.end());
        Integer participationPct = (enoughData && checkedInPeople > 0)
                ? (int) Math.min(100, Math.round((distinctPeople * 100.0) / checkedInPeople))
                : null;
        String participationBand = participationPct == null ? "GREY"
                : (participationPct >= 70 ? "GREEN" : (participationPct >= 50 ? "AMBER" : "RED"));

        // Mood by day (only when Daily frequency)
        List<Map<String, Object>> moodByDay = List.of();
        String lowestDayName = null;
        boolean sameLowest4Weeks = false;
        if ("DAILY".equals(cfg.moodFrequency())) {
            LocalDate fourWeeksAgo = today.minusWeeks(4);
            var dayQuery = em.createNativeQuery(
                            "SELECT EXTRACT(ISODOW FROM check_in_date)::int AS dow, AVG(mood_score), COUNT(*) " +
                            "FROM mood_check_ins " +
                            "WHERE company_id = :cid AND check_in_date >= :since" + deptClause + " " +
                            "GROUP BY dow ORDER BY dow")
                    .setParameter("cid", companyId)
                    .setParameter("since", Date.valueOf(fourWeeksAgo));
            if (departmentId != null) dayQuery.setParameter("did", departmentId);
            @SuppressWarnings("unchecked")
            List<Object[]> dayRows = dayQuery.getResultList();
            Map<Integer, double[]> dayMap = new HashMap<>();
            for (Object[] r : dayRows) {
                dayMap.put(((Number) r[0]).intValue(), new double[]{((Number) r[1]).doubleValue(), ((Number) r[2]).doubleValue()});
            }
            if (enoughData) {
                moodByDay = new ArrayList<>();
                String[] labels = {"", "Mon", "Tue", "Wed", "Thu", "Fri"};
                double minAvg = Double.MAX_VALUE;
                for (int dow = 1; dow <= 5; dow++) {
                    double[] vals = dayMap.get(dow);
                    Double dAvg = vals != null ? round1(vals[0]) : null;
                    String dBand = dAvg == null ? "GREY" : (dAvg >= 3.0 ? "GREEN" : (dAvg >= 2.0 ? "AMBER" : "RED"));
                    if (dAvg != null && dAvg < minAvg) {
                        minAvg = dAvg;
                        lowestDayName = fullWeekdayName(dow);
                    }
                    Map<String, Object> dItem = new LinkedHashMap<>();
                    dItem.put("day", labels[dow]);
                    dItem.put("avgMood", dAvg);
                    dItem.put("band", dBand);
                    moodByDay.add(dItem);
                }
                sameLowest4Weeks = checkSameLowestWeekday4Weeks(companyId, departmentId, today);
            }
        }

        // Mood by team (with single-hidden-team anti-deduction protection)
        List<Map<String, Object>> teamBreakdown = new ArrayList<>();
        int hiddenTeamCount = 0;
        if (departmentId == null) {
            PeriodBounds fourPrevStart = shiftPeriod(activeFreq, currentPeriod, 4);
            for (Map<String, Object> t : teams) {
                long tid = ((Number) t.get("id")).longValue();
                String tname = String.valueOf(t.get("name"));
                @SuppressWarnings("unchecked")
                List<Object[]> tRows = em.createNativeQuery(
                                "SELECT mood_score, COALESCE(anon_code, 'r_' || id::text), check_in_date " +
                                "FROM mood_check_ins " +
                                "WHERE company_id = :cid AND department_id = :did AND check_in_date BETWEEN :s AND :e")
                        .setParameter("cid", companyId)
                        .setParameter("did", tid)
                        .setParameter("s", Date.valueOf(fourPrevStart.start()))
                        .setParameter("e", Date.valueOf(currentPeriod.end()))
                        .getResultList();
                List<Object[]> tCur = new ArrayList<>();
                List<Object[]> tPrev = new ArrayList<>();
                for (Object[] r : tRows) {
                    LocalDate dt = ((Date) r[2]).toLocalDate();
                    if (!dt.isBefore(currentPeriod.start()) && !dt.isAfter(currentPeriod.end())) tCur.add(r);
                    else tPrev.add(r);
                }
                long tDistinct = tCur.stream().map(r -> String.valueOf(r[1])).distinct().count();
                if (tDistinct == 0 && tPrev.isEmpty()) continue;

                Map<String, Object> tm = new LinkedHashMap<>();
                tm.put("departmentId", tid);
                tm.put("teamName", tname);
                tm.put("answered", tDistinct);
                if (tDistinct < MIN_RESPONSES) {
                    hiddenTeamCount++;
                    tm.put("hidden", true);
                } else {
                    double tAvg = round1(tCur.stream().mapToInt(r -> ((Number) r[0]).intValue()).average().orElse(0));
                    long tPos = tCur.stream().filter(r -> ((Number) r[0]).intValue() >= 3).count();
                    long tLow = tCur.stream().filter(r -> ((Number) r[0]).intValue() == 1).count();
                    int tPosPct = (int) Math.round((tPos * 100.0) / tCur.size());
                    int tLowPct = (int) Math.round((tLow * 100.0) / tCur.size());
                    Double tPrevAvg = tPrev.size() >= MIN_RESPONSES
                            ? round1(tPrev.stream().mapToInt(r -> ((Number) r[0]).intValue()).average().orElse(0))
                            : null;
                    Double tDelta = tPrevAvg != null ? round1(tAvg - tPrevAvg) : null;
                    if (tDelta != null && Math.abs(tDelta) < 0.1) tDelta = 0.0;

                    tm.put("hidden", false);
                    tm.put("avgMood", tAvg);
                    tm.put("band", tAvg >= 3.0 ? "GREEN" : (tAvg >= 2.0 ? "AMBER" : "RED"));
                    tm.put("positivePct", tPosPct);
                    tm.put("lowPct", tLowPct);
                    tm.put("lowAlert", tLowPct > 20);
                    tm.put("deltaVs4Periods", tDelta);
                }
                teamBreakdown.add(tm);
            }
        }
        // Section 5 rule: if only ONE team is hidden, hide all team results so it cannot be deduced from the company total
        boolean hideAllTeams = MIN_RESPONSES > 1 && hiddenTeamCount == 1;
        if (hideAllTeams) {
            teamBreakdown = List.of();
        }

        // Low comments + themes (only when enoughData)
        List<Map<String, Object>> comments = List.of();
        List<Map<String, Object>> themeCounts = List.of();
        if (enoughData) {
            var cmtQuery = em.createNativeQuery(
                            "SELECT id, comment, theme FROM mood_check_ins " +
                            "WHERE company_id = :cid AND check_in_date BETWEEN :s AND :e AND mood_score = 1 " +
                            "AND comment IS NOT NULL AND TRIM(comment) <> ''" + deptClause + " " +
                            "ORDER BY md5(id::text)")
                    .setParameter("cid", companyId)
                    .setParameter("s", Date.valueOf(currentPeriod.start()))
                    .setParameter("e", Date.valueOf(currentPeriod.end()));
            if (departmentId != null) cmtQuery.setParameter("did", departmentId);
            @SuppressWarnings("unchecked")
            List<Object[]> rawComments = cmtQuery.getResultList();
            List<Map<String, Object>> cList = new ArrayList<>();
            Map<String, Integer> tMap = new LinkedHashMap<>();
            for (Object[] r : rawComments) {
                String th = r[2] != null ? String.valueOf(r[2]) : "";
                cList.add(Map.of(
                        "id", ((Number) r[0]).longValue(),
                        "comment", String.valueOf(r[1]),
                        "theme", th
                ));
                if (!th.isEmpty()) tMap.merge(th, 1, Integer::sum);
            }
            comments = cList;
            themeCounts = tMap.entrySet().stream()
                    .map(e -> Map.<String, Object>of("theme", e.getKey(), "count", e.getValue()))
                    .toList();
        }

        // eNPS summary
        Map<String, Object> enps = buildEnpsSummary(companyId, departmentId, cfg, today);

        // Insight lines (Section 6, up to 3 lines in exact priority order)
        List<Map<String, String>> insights = buildInsights(
                enoughData, avgMood, band, fourPeriodAvg, participationPct,
                greatPct, lowPct, teamBreakdown, hideAllTeams,
                sameLowest4Weeks ? lowestDayName : null, trend
        );

        Map<String, Object> res = new LinkedHashMap<>();
        res.put("enoughData", enoughData);
        res.put("minResponses", MIN_RESPONSES);
        res.put("companyName", resolveCompanyName(companyId));
        res.put("settings", settingsMap(cfg));
        res.put("period", Map.of("key", currentPeriod.key(), "label", currentPeriod.label(), "frequency", activeFreq));
        res.put("weekFilterOnDaily", "DAILY".equals(cfg.moodFrequency()) && "WEEKLY".equals(activeFreq));
        res.put("answeredPeople", distinctPeople);
        res.put("checkedInPeople", checkedInPeople);
        res.put("totalAnswers", totalAnswers);
        res.put("avgMood", avgMood);
        res.put("band", band);
        res.put("fourPeriodAvg", fourPeriodAvg);
        res.put("deltaVs4Periods", deltaVs4Periods);
        res.put("lowCount", enoughData ? lowCount : 0);
        res.put("okayCount", enoughData ? okayCount : 0);
        res.put("goodCount", enoughData ? goodCount : 0);
        res.put("greatCount", enoughData ? greatCount : 0);
        res.put("lowPct", lowPct);
        res.put("okayPct", okayPct);
        res.put("goodPct", goodPct);
        res.put("greatPct", greatPct);
        res.put("positivePct", positivePct);
        res.put("positiveCount", enoughData ? (goodCount + greatCount) : 0);
        res.put("participationPct", participationPct);
        res.put("participationBand", participationBand);
        res.put("trend", trend);
        res.put("moodByDay", moodByDay);
        res.put("lowestDayName", lowestDayName);
        res.put("sameLowest4Weeks", sameLowest4Weeks);
        res.put("teamBreakdown", teamBreakdown);
        res.put("hideAllTeams", hideAllTeams);
        res.put("comments", comments);
        res.put("themeCounts", themeCounts);
        res.put("enps", enps);
        res.put("insights", insights);
        res.put("teams", teams);
        return res;
    }

    private Map<String, Object> buildEnpsSummary(Long companyId, Long departmentId, MoodSettingsDto cfg, LocalDate today) {
        PeriodBounds curEnps = periodFor(cfg.enpsFrequency(), today);
        PeriodBounds prevEnps = shiftPeriod(cfg.enpsFrequency(), curEnps, 1);
        String deptClause = departmentId != null ? " AND department_id = :did" : "";

        var curQ = em.createNativeQuery(
                        "SELECT score, anon_code FROM enps_responses WHERE company_id = :cid AND period_key = :pk" + deptClause)
                .setParameter("cid", companyId)
                .setParameter("pk", curEnps.key());
        if (departmentId != null) curQ.setParameter("did", departmentId);
        @SuppressWarnings("unchecked")
        List<Object[]> curRows = curQ.getResultList();

        long distinct = curRows.stream().map(r -> String.valueOf(r[1])).distinct().count();
        boolean ok = distinct >= MIN_RESPONSES;

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("enabled", cfg.enpsEnabled());
        out.put("frequency", cfg.enpsFrequency());
        out.put("periodLabel", curEnps.label());
        out.put("prevPeriodLabel", prevEnps.label());
        out.put("enoughData", ok);
        out.put("answered", distinct);
        if (!ok) {
            return out;
        }

        long promoters = 0, passives = 0, detractors = 0;
        for (Object[] r : curRows) {
            int s = ((Number) r[0]).intValue();
            if (s >= 9) promoters++;
            else if (s >= 7) passives++;
            else detractors++;
        }
        int total = curRows.size();
        int promPct = (int) Math.round((promoters * 100.0) / total);
        int detPct = (int) Math.round((detractors * 100.0) / total);
        int pasPct = Math.max(0, 100 - promPct - detPct);
        int score = promPct - detPct;
        String band = score >= 10 ? "GREEN" : (score >= -10 ? "AMBER" : "RED");

        var prevQ = em.createNativeQuery(
                        "SELECT score, anon_code FROM enps_responses WHERE company_id = :cid AND period_key = :pk" + deptClause)
                .setParameter("cid", companyId)
                .setParameter("pk", prevEnps.key());
        if (departmentId != null) prevQ.setParameter("did", departmentId);
        @SuppressWarnings("unchecked")
        List<Object[]> prevRows = prevQ.getResultList();
        Integer delta = null;
        if (prevRows.stream().map(r -> String.valueOf(r[1])).distinct().count() >= MIN_RESPONSES) {
            long pProm = prevRows.stream().filter(r -> ((Number) r[0]).intValue() >= 9).count();
            long pDet = prevRows.stream().filter(r -> ((Number) r[0]).intValue() <= 6).count();
            int prevScore = (int) (Math.round((pProm * 100.0) / prevRows.size()) - Math.round((pDet * 100.0) / prevRows.size()));
            delta = score - prevScore;
        }

        out.put("score", score);
        out.put("band", band);
        out.put("promotersPct", promPct);
        out.put("passivesPct", pasPct);
        out.put("detractorsPct", detPct);
        out.put("delta", delta);
        return out;
    }

    private List<Map<String, String>> buildInsights(
            boolean enoughData, Double avgMood, String band, Double fourPeriodAvg,
            Integer participationPct, Integer greatPct, Integer lowPct,
            List<Map<String, Object>> teamBreakdown, boolean hideAllTeams,
            String lowestDay4Weeks, List<Map<String, Object>> trend) {
        if (!enoughData || avgMood == null) return List.of();
        List<Map<String, String>> list = new ArrayList<>();

        // 1. Participation below 50%
        if (participationPct != null && participationPct < 50) {
            list.add(Map.of("dot", "RED", "text", "Only " + participationPct + "% answered, so read these results with caution."));
        }
        // 2. Mood down 0.3 or more
        if (fourPeriodAvg != null && (fourPeriodAvg - avgMood) >= 0.3) {
            String prevBand = fourPeriodAvg >= 3.0 ? "green" : (fourPeriodAvg >= 2.0 ? "amber" : "red");
            String curBand = band.toLowerCase(Locale.ENGLISH);
            double drop = round1(fourPeriodAvg - avgMood);
            String msg = "Mood dipped to " + avgMood + ", down " + drop + " from the 4-week average";
            if (!prevBand.equals(curBand)) msg += ", moving from " + prevBand + " into " + curBand;
            list.add(Map.of("dot", "RED".equals(band) ? "RED" : "AMBER", "text", msg + "."));
        }
        // 3. A visible team has % Low above 20%
        if (!hideAllTeams) {
            for (Map<String, Object> t : teamBreakdown) {
                if (list.size() >= 3) break;
                if (Boolean.FALSE.equals(t.get("hidden")) && t.get("lowPct") instanceof Number lp && lp.intValue() > 20) {
                    list.add(Map.of("dot", "RED", "text", t.get("teamName") + ": " + lp.intValue() + "% felt low. Worth a team check-in."));
                    break;
                }
            }
        }
        // 4. % Great 30%+ and % Low 20%+
        if (list.size() < 3 && greatPct != null && lowPct != null && greatPct >= 30 && lowPct >= 20) {
            list.add(Map.of("dot", "AMBER", "text", "The team is split: many feel great, but " + lowPct + "% feel low."));
        }
        // 5. Same lowest weekday for 4 weeks (Daily only)
        if (list.size() < 3 && lowestDay4Weeks != null) {
            list.add(Map.of("dot", "AMBER", "text", lowestDay4Weeks + " has been the lowest day for 4 weeks."));
        }
        // 6. Mood up 0.2 or more, or rising 3 periods in a row
        if (list.size() < 3) {
            boolean up = fourPeriodAvg != null && (avgMood - fourPeriodAvg) >= 0.2;
            boolean rising3 = false;
            if (trend.size() >= 4) {
                Double a = (Double) trend.get(trend.size() - 4).get("avgMood");
                Double b = (Double) trend.get(trend.size() - 3).get("avgMood");
                Double c = (Double) trend.get(trend.size() - 2).get("avgMood");
                Double d = (Double) trend.get(trend.size() - 1).get("avgMood");
                rising3 = a != null && b != null && c != null && d != null && d > c && c > b && b > a;
            }
            if (up || rising3) {
                list.add(Map.of("dot", "GREEN", "text", "Mood is improving 🎉"));
            }
        }
        // 7. Otherwise steady
        if (list.isEmpty()) {
            list.add(Map.of("dot", "GREEN".equals(band) ? "GREEN" : "AMBER", "text", "Mood is steady at " + avgMood + "."));
        }
        return list.size() > 3 ? list.subList(0, 3) : list;
    }

    private boolean checkSameLowestWeekday4Weeks(Long companyId, Long departmentId, LocalDate today) {
        String deptClause = departmentId != null ? " AND department_id = :did" : "";
        LocalDate monday = today.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));
        Integer expectedDow = null;
        for (int w = 0; w < 4; w++) {
            LocalDate ws = monday.minusWeeks(w);
            var q = em.createNativeQuery(
                            "SELECT EXTRACT(ISODOW FROM check_in_date)::int AS dow, AVG(mood_score) AS a " +
                            "FROM mood_check_ins WHERE company_id = :cid AND check_in_date BETWEEN :s AND :e" + deptClause + " " +
                            "AND EXTRACT(ISODOW FROM check_in_date) BETWEEN 1 AND 5 GROUP BY dow ORDER BY a ASC LIMIT 1")
                    .setParameter("cid", companyId)
                    .setParameter("s", Date.valueOf(ws))
                    .setParameter("e", Date.valueOf(ws.plusDays(6)));
            if (departmentId != null) q.setParameter("did", departmentId);
            @SuppressWarnings("unchecked")
            List<Object[]> r = q.getResultList();
            if (r.isEmpty()) return false;
            int dow = ((Number) r.get(0)[0]).intValue();
            if (expectedDow == null) expectedDow = dow;
            else if (expectedDow != dow) return false;
        }
        return expectedDow != null;
    }

    private long countCheckedInEmployees(Long companyId, Long departmentId, LocalDate start, LocalDate end) {
        String joinClause = departmentId != null ? " JOIN employee_work_information wi ON wi.employee_id = a.employee_id" : "";
        String deptWhere = departmentId != null ? " AND wi.department_id = :did" : "";
        var q = em.createNativeQuery(
                        "SELECT COUNT(DISTINCT a.employee_id) FROM attendances a" + joinClause + " " +
                        "WHERE a.company_id = :cid AND a.attendance_date BETWEEN :s AND :e AND a.check_in IS NOT NULL" + deptWhere)
                .setParameter("cid", companyId)
                .setParameter("s", Date.valueOf(start))
                .setParameter("e", Date.valueOf(end));
        if (departmentId != null) q.setParameter("did", departmentId);
        Number cnt = (Number) q.getSingleResult();
        return cnt != null ? cnt.longValue() : 0L;
    }

    private MoodSettingsDto loadSettings(Long companyId) {
        @SuppressWarnings("unchecked")
        List<Object[]> rows = em.createNativeQuery(
                        "SELECT mood_meter_enabled, mood_frequency, enps_enabled, enps_frequency " +
                        "FROM mood_settings WHERE company_id = :cid")
                .setParameter("cid", companyId)
                .getResultList();
        if (rows.isEmpty()) {
            return new MoodSettingsDto(true, "DAILY", false, "QUARTERLY");
        }
        Object[] r = rows.get(0);
        return new MoodSettingsDto(
                Boolean.TRUE.equals(r[0]),
                normalizeFreq(r[1], VALID_MOOD_FREQS, "DAILY"),
                Boolean.TRUE.equals(r[2]),
                normalizeFreq(r[3], VALID_ENPS_FREQS, "QUARTERLY")
        );
    }

    private Map<String, Object> settingsMap(MoodSettingsDto cfg) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("moodMeterEnabled", cfg.moodMeterEnabled());
        m.put("moodFrequency", cfg.moodFrequency());
        m.put("enpsEnabled", cfg.enpsEnabled());
        m.put("enpsFrequency", cfg.enpsFrequency());
        return m;
    }

    private static PeriodBounds periodFor(String freq, LocalDate date) {
        return switch (freq) {
            case "DAILY" -> new PeriodBounds(date.toString(), date, date, date.format(SHORT_DAY));
            case "WEEKLY" -> {
                LocalDate mon = date.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));
                int wk = mon.get(IsoFields.WEEK_OF_WEEK_BASED_YEAR);
                int yr = mon.get(IsoFields.WEEK_BASED_YEAR);
                yield new PeriodBounds(yr + "-W" + String.format("%02d", wk), mon, mon.plusDays(6), mon.format(SHORT_DAY));
            }
            case "MONTHLY" -> {
                LocalDate start = date.withDayOfMonth(1);
                LocalDate end = date.withDayOfMonth(date.lengthOfMonth());
                yield new PeriodBounds(date.getYear() + "-" + String.format("%02d", date.getMonthValue()), start, end, start.format(MONTH_LABEL));
            }
            case "QUARTERLY" -> {
                int q = (date.getMonthValue() - 1) / 3 + 1;
                int sm = (q - 1) * 3 + 1;
                LocalDate start = LocalDate.of(date.getYear(), sm, 1);
                LocalDate end = start.plusMonths(2).withDayOfMonth(start.plusMonths(2).lengthOfMonth());
                yield new PeriodBounds(date.getYear() + "-Q" + q, start, end, "Q" + q + " " + date.getYear());
            }
            case "BIANNUALLY" -> {
                int h = date.getMonthValue() <= 6 ? 1 : 2;
                LocalDate start = LocalDate.of(date.getYear(), h == 1 ? 1 : 7, 1);
                LocalDate end = LocalDate.of(date.getYear(), h == 1 ? 6 : 12, h == 1 ? 30 : 31);
                yield new PeriodBounds(date.getYear() + "-H" + h, start, end, "H" + h + " " + date.getYear());
            }
            default -> {
                LocalDate start = LocalDate.of(date.getYear(), 1, 1);
                LocalDate end = LocalDate.of(date.getYear(), 12, 31);
                yield new PeriodBounds(String.valueOf(date.getYear()), start, end, String.valueOf(date.getYear()));
            }
        };
    }

    private static PeriodBounds shiftPeriod(String freq, PeriodBounds current, int stepsBack) {
        if (stepsBack == 0) return current;
        LocalDate anchor = switch (freq) {
            case "DAILY" -> current.start().minusDays(stepsBack);
            case "WEEKLY" -> current.start().minusWeeks(stepsBack);
            case "MONTHLY" -> current.start().minusMonths(stepsBack);
            case "QUARTERLY" -> current.start().minusMonths(stepsBack * 3L);
            case "BIANNUALLY" -> current.start().minusMonths(stepsBack * 6L);
            default -> current.start().minusYears(stepsBack);
        };
        return periodFor(freq, anchor);
    }

    private static String normalizeFreq(Object val, Set<String> allowed, String fallback) {
        if (val == null) return fallback;
        String s = String.valueOf(val).trim().toUpperCase(Locale.ENGLISH);
        return allowed.contains(s) ? s : fallback;
    }

    private static String normalizePeriodFilter(String requested, String defaultFreq) {
        if (requested == null || requested.isBlank()) return defaultFreq;
        String s = requested.trim().toUpperCase(Locale.ENGLISH);
        return switch (s) {
            case "TODAY", "DAILY" -> "DAILY";
            case "THIS_WEEK", "WEEKLY" -> "WEEKLY";
            case "THIS_MONTH", "MONTHLY" -> "MONTHLY";
            case "THIS_QUARTER", "QUARTERLY" -> "QUARTERLY";
            case "THIS_HALF_YEAR", "BIANNUALLY" -> "BIANNUALLY";
            case "THIS_YEAR", "ANNUALLY" -> "ANNUALLY";
            default -> defaultFreq;
        };
    }

    private static String fullWeekdayName(int dow) {
        return switch (dow) {
            case 1 -> "Monday";
            case 2 -> "Tuesday";
            case 3 -> "Wednesday";
            case 4 -> "Thursday";
            case 5 -> "Friday";
            default -> "Day";
        };
    }

    private static String anonymizeEmployee(Long companyId, Long employeeId) {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            byte[] hash = md.digest(("grecha-mood:" + companyId + ":" + employeeId).getBytes(StandardCharsets.UTF_8));
            StringBuilder sb = new StringBuilder();
            for (int i = 0; i < 16; i++) sb.append(String.format("%02x", hash[i]));
            return sb.toString();
        } catch (Exception e) {
            return companyId + "-" + employeeId;
        }
    }

    private String resolveCompanyName(Long companyId) {
        try {
            Object name = em.createNativeQuery("SELECT name FROM public.companies WHERE id = :cid")
                    .setParameter("cid", companyId)
                    .getSingleResult();
            return name != null ? String.valueOf(name) : "Company";
        } catch (Exception e) {
            return "Company";
        }
    }

    private Map<String, Object> emptySummary(String freq) {
        return Map.of(
                "enoughData", false,
                "minResponses", MIN_RESPONSES,
                "settings", settingsMap(new MoodSettingsDto(true, freq, false, "QUARTERLY")),
                "trend", List.of(),
                "teams", List.of(),
                "comments", List.of(),
                "insights", List.of()
        );
    }

    private Employee resolveEmployee(UserPrincipal user) {
        if (user == null) return null;
        return employeeRepository.findByUserId(user.getId()).orElse(null);
    }

    private Long resolveCompanyId(Employee emp, Long headerCompanyId) {
        if (headerCompanyId != null) return headerCompanyId;
        return emp.getCompany() != null ? emp.getCompany().getId() : null;
    }

    private Long resolveAdminCompanyId(Long headerCompanyId) {
        if (headerCompanyId != null) return headerCompanyId;
        AccessScopeContext.ScopeData scope = AccessScopeContext.get();
        return scope != null ? scope.getCompanyId() : null;
    }

    private static double round1(double val) {
        return BigDecimal.valueOf(val).setScale(1, RoundingMode.HALF_UP).doubleValue();
    }

    private void ensureTables() {
        em.createNativeQuery(
                "CREATE TABLE IF NOT EXISTS mood_settings (" +
                "company_id BIGINT PRIMARY KEY, mood_meter_enabled BOOLEAN NOT NULL DEFAULT TRUE, " +
                "mood_frequency VARCHAR(24) NOT NULL DEFAULT 'DAILY', enps_enabled BOOLEAN NOT NULL DEFAULT FALSE, " +
                "enps_frequency VARCHAR(24) NOT NULL DEFAULT 'QUARTERLY', updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW())").executeUpdate();
        em.createNativeQuery(
                "CREATE TABLE IF NOT EXISTS mood_check_ins (" +
                "id BIGSERIAL PRIMARY KEY, company_id BIGINT NOT NULL, department_id BIGINT, " +
                "department_name VARCHAR(120), check_in_date DATE NOT NULL, week_start DATE NOT NULL, " +
                "mood_score SMALLINT NOT NULL CHECK (mood_score BETWEEN 1 AND 4), comment VARCHAR(280), " +
                "anon_code VARCHAR(64), period_key VARCHAR(24), theme VARCHAR(32), " +
                "created_at TIMESTAMPTZ NOT NULL DEFAULT NOW())").executeUpdate();
        em.createNativeQuery("ALTER TABLE mood_check_ins ADD COLUMN IF NOT EXISTS anon_code VARCHAR(64)").executeUpdate();
        em.createNativeQuery("ALTER TABLE mood_check_ins ADD COLUMN IF NOT EXISTS period_key VARCHAR(24)").executeUpdate();
        em.createNativeQuery("ALTER TABLE mood_check_ins ADD COLUMN IF NOT EXISTS theme VARCHAR(32)").executeUpdate();
        em.createNativeQuery(
                "CREATE TABLE IF NOT EXISTS mood_daily_receipts (" +
                "id BIGSERIAL PRIMARY KEY, company_id BIGINT NOT NULL, employee_id BIGINT NOT NULL, " +
                "check_in_date DATE NOT NULL, period_key VARCHAR(24), action VARCHAR(16) NOT NULL, " +
                "created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), " +
                "CONSTRAINT uq_mood_daily_receipt UNIQUE (company_id, employee_id, check_in_date))").executeUpdate();
        em.createNativeQuery("ALTER TABLE mood_daily_receipts ADD COLUMN IF NOT EXISTS period_key VARCHAR(24)").executeUpdate();
        em.createNativeQuery(
                "CREATE TABLE IF NOT EXISTS enps_responses (" +
                "id BIGSERIAL PRIMARY KEY, company_id BIGINT NOT NULL, department_id BIGINT, " +
                "department_name VARCHAR(120), period_key VARCHAR(24) NOT NULL, " +
                "score SMALLINT NOT NULL CHECK (score BETWEEN 0 AND 10), anon_code VARCHAR(64) NOT NULL, " +
                "created_at TIMESTAMPTZ NOT NULL DEFAULT NOW())").executeUpdate();
        em.createNativeQuery(
                "CREATE TABLE IF NOT EXISTS enps_period_receipts (" +
                "id BIGSERIAL PRIMARY KEY, company_id BIGINT NOT NULL, employee_id BIGINT NOT NULL, " +
                "period_key VARCHAR(24) NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), " +
                "CONSTRAINT uq_enps_period_receipt UNIQUE (company_id, employee_id, period_key))").executeUpdate();
    }
}
