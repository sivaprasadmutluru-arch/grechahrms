package com.example.demo.performance;

import com.fasterxml.jackson.databind.node.ObjectNode;
import org.junit.jupiter.api.Test;
import java.time.LocalDate;
import static com.example.demo.performance.PerformanceWorkflow.object;
import static org.junit.jupiter.api.Assertions.*;

class PerformanceMonitoringDueTest {
    private ObjectNode settings(String frequency) {
        return object().put("start", "2026-10-01").put("end", "2026-12-31").put("monitoring", frequency);
    }
    private ObjectNode cycle(String at) {
        ObjectNode cycle = object();
        ObjectNode version = cycle.putObject("approved").putArray("versions").addObject().put("version", 2);
        if (at != null) version.put("at", at);
        version.putArray("items").addObject().put("id", "kpi1");
        return cycle;
    }
    private void progress(ObjectNode cycle, int version, String date) {
        cycle.withArray("progress").addObject().put("version", version).put("id", "kpi1").put("date", date);
    }
    @Test void recentApprovalDoesNotCreateRetroactiveMonthlyDeadlines() {
        assertEquals(LocalDate.of(2026,12,31), PerformanceService.monitoringDue(settings("MONTHLY"), cycle("2026-12-01T08:00:00Z")));
    }
    @Test void keepsCompanyPeriodBoundariesAndAdvancesAfterUpdate() {
        ObjectNode cycle = cycle("2026-11-15T08:00:00Z");
        assertEquals(LocalDate.of(2026,11,30), PerformanceService.monitoringDue(settings("MONTHLY"), cycle));
        progress(cycle,2,"2026-11-16");
        assertEquals(LocalDate.of(2026,12,31), PerformanceService.monitoringDue(settings("MONTHLY"), cycle));
    }
    @Test void usesCompanyTimezoneAtMonthBoundary() {
        assertEquals(LocalDate.of(2026,12,31), PerformanceService.monitoringDue(settings("MONTHLY"), cycle("2026-11-30T21:00:00Z")));
    }
    @Test void quarterlyAndBeforeCycleApprovalsRespectCycle() {
        assertEquals(LocalDate.of(2026,12,31), PerformanceService.monitoringDue(settings("QUARTERLY"), cycle("2026-11-15T08:00:00Z")));
        assertEquals(LocalDate.of(2026,10,31), PerformanceService.monitoringDue(settings("MONTHLY"), cycle("2026-09-15T08:00:00Z")));
    }
    @Test void revisionsIgnoreEarlierVersionAndPreapprovalProgress() {
        ObjectNode cycle = cycle("2026-12-05T08:00:00Z");
        progress(cycle,1,"2026-12-10");
        progress(cycle,2,"2026-12-04");
        assertEquals(LocalDate.of(2026,12,31), PerformanceService.monitoringDue(settings("MONTHLY"), cycle));
        progress(cycle,2,"2026-12-06");
        assertNull(PerformanceService.monitoringDue(settings("MONTHLY"), cycle));
    }
    @Test void approvalAfterCycleHasNoMonitoringDeadline() {
        assertNull(PerformanceService.monitoringDue(settings("MONTHLY"), cycle("2027-01-01T08:00:00Z")));
    }
    @Test void legacyTimestampFallbackPreservesSchedule() {
        assertEquals(LocalDate.of(2026,10,31), PerformanceService.monitoringDue(settings("MONTHLY"), cycle(null)));
        assertEquals(LocalDate.of(2026,10,31), PerformanceService.monitoringDue(settings("MONTHLY"), cycle("invalid")));
    }
    @Test void futureStartAndEarlierCompletionDeadlineLimitMonitoringWindow() {
        ObjectNode cycle=cycle("2026-10-05T08:00:00Z");
        ((ObjectNode)cycle.path("approved").path("versions").get(0).path("items").get(0))
                .put("startDate","2026-11-10").put("deadline","2026-11-20");
        assertEquals(LocalDate.of(2026,11,20),PerformanceService.monitoringDue(settings("MONTHLY"),cycle));
        progress(cycle,2,"2026-11-12");
        assertNull(PerformanceService.monitoringDue(settings("MONTHLY"),cycle));
    }
}
