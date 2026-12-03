package com.example.demo.performance;

import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.junit.jupiter.api.Test;
import org.springframework.web.server.ResponseStatusException;
import static com.example.demo.performance.PerformanceWorkflow.*;
import static org.junit.jupiter.api.Assertions.*;

class PerformanceKpiScheduleTest {
    ObjectNode settings = object().put("start","2026-10-01").put("end","2026-12-31");
    ObjectNode active() {
        ObjectNode result = object();
        result.putArray("items").addObject().put("id","one").put("startDate","2026-11-01")
                .put("deadline","2026-11-20").put("originalDeadline","2026-11-10");
        return result;
    }
    ArrayNode proposal(String start, String end, String reason) {
        return object().putArray("items").add(object().put("id","one").put("description","Response time")
                .put("target","Within one business day").put("startDate",start).put("deadline",end).put("extensionReason",reason));
    }
    @Test void newKpisDefaultToCycleDatesForOlderClients() {
        ArrayNode items=proposal("","","");scheduleKpis(items,settings,object(),true);
        assertEquals("2026-10-01",items.get(0).path("startDate").asText());
        assertEquals("2026-12-31",items.get(0).path("originalDeadline").asText());
    }
    @Test void olderClientsCannotAccidentallyExtendAnExistingDeadline() {
        ArrayNode items=proposal("","","");scheduleKpis(items,settings,active(),true);
        assertEquals("2026-11-01",items.get(0).path("startDate").asText());
        assertEquals("2026-11-20",items.get(0).path("deadline").asText());
    }
    @Test void extensionNeedsReasonOnSubmissionAndKeepsOriginalDate() {
        ArrayNode items=proposal("2026-11-01","2026-12-20","");
        scheduleKpis(items,settings,active(),false);
        assertThrows(ResponseStatusException.class,()->scheduleKpis(items,settings,active(),true));
        ((ObjectNode)items.get(0)).put("extensionReason","Client delivery was rescheduled").put("originalDeadline","2099-01-01");
        scheduleKpis(items,settings,active(),true);
        assertEquals("2026-11-10",items.get(0).path("originalDeadline").asText());
        assertEquals("2026-11-20",items.get(0).path("previousDeadline").asText());
        assertEquals("2026-11-20",active().path("items").get(0).path("deadline").asText());
    }
    @Test void invalidDatesAndOutsideCycleDatesRejectedEvenInDrafts() {
        for (ArrayNode items : java.util.List.of(proposal("2026-11-30","2026-11-20",""),
                proposal("2026-09-30","2026-11-20",""),proposal("2026-10-01","2027-01-01",""),
                proposal("2026-02-30","2026-11-20",""),proposal("not-a-date","2026-11-20","")))
            assertThrows(ResponseStatusException.class,()->scheduleKpis(items,settings,object(),false));
    }
    @Test void noExtensionMetadataCanBeForgedForNewOrUnchangedItems() {
        ArrayNode items=proposal("2026-11-01","2026-11-20","fake reason");
        ((ObjectNode)items.get(0)).put("previousDeadline","2000-01-01");
        scheduleKpis(items,settings,active(),true);
        assertFalse(items.get(0).has("extensionReason"));assertFalse(items.get(0).has("previousDeadline"));
    }
    @Test void genericItemSanitizerKeepsDatesButDropsClientAuditFields() {
        ObjectNode input=object();input.set("items",proposal("2026-11-01","2026-12-01","Dependency delay"));
        ((ObjectNode)input.path("items").get(0)).put("originalDeadline","2000-01-01");
        ArrayNode clean=items(input,false,true,active().path("items"));
        assertEquals("2026-12-01",clean.get(0).path("deadline").asText());assertFalse(clean.get(0).has("originalDeadline"));
    }
}
