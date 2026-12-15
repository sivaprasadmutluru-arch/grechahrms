package com.example.demo.performance;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.junit.jupiter.api.Test;
import java.time.LocalDate;
import java.util.Map;
import static com.example.demo.performance.PerformanceWorkflow.*;
import static org.junit.jupiter.api.Assertions.*;

class PerformanceAssignmentKpisTest {
    ObjectNode plan(String measure) {
        var p=object().put("custom",false);
        p.putArray("items").addObject().put("id","source-id").put("description","Client response")
                .put("target",measure).put("progress","DONE").put("evidence","Private employee evidence");
        return p;
    }
    PerformanceStore.Document employee(String role,int version,String measure) {
        var d=object();d.putObject("jd").putArray("versions").addObject().put("masterRole",role).put("masterVersion",version);
        d.putObject("cycles").putObject("cycle").putObject("approved").putArray("versions").add(plan(measure));
        return new PerformanceStore.Document(1,d);
    }
    @Test void copiesSharedMeasuresNotProgressOrIdentity() {
        var result=PerformanceAssignmentKpis.blueprint(object(),Map.of("4",employee("position-5",1,"Within 24 hours")),"position-5",1,"cycle");
        assertEquals("Within 24 hours",result.path("items").get(0).path("target").asText());
        assertFalse(result.path("items").get(0).has("progress"));
        assertFalse(result.path("items").get(0).has("evidence"));
        assertFalse(result.path("items").get(0).has("id"));
    }
    @Test void explicitRoleTemplateWins() {
        var result=PerformanceAssignmentKpis.blueprint(plan("Template measure"),Map.of("4",employee("position-5",1,"Peer measure")),"position-5",1,"cycle");
        assertEquals("Template measure",result.path("items").get(0).path("target").asText());
    }
    @Test void doesNotReuseDifferentJdVersionOrRole() {
        assertTrue(PerformanceAssignmentKpis.blueprint(object(),Map.of("4",employee("position-5",2,"24 hours")),"position-5",1,"cycle").isEmpty());
        assertTrue(PerformanceAssignmentKpis.blueprint(object(),Map.of("4",employee("position-6",1,"24 hours")),"position-5",1,"cycle").isEmpty());
    }
    @Test void conflictingEmployeePlansNeedCanonicalTemplate() {
        assertThrows(org.springframework.web.server.ResponseStatusException.class,()->PerformanceAssignmentKpis.blueprint(object(),
                Map.of("4",employee("position-5",1,"24 hours"),"13",employee("position-5",1,"48 hours")),"position-5",1,"cycle"));
    }
    @Test void existingEmployeeKpisAndDraftsAreNeverOverwritten() {
        var cycle=object();cycle.putObject("approved").putArray("versions").add(plan("Existing"));
        assertNull(PerformanceAssignmentKpis.content(plan("New"),cycle,object()));
        assertNull(PerformanceAssignmentKpis.content(plan("New"),object().set("draft",object()),object()));
    }
    @Test void assignsFreshIdsAndCurrentDatesNotAnotherEmployeesSchedule() {
        var today=LocalDate.now(ZONE);var settings=object().put("start",today.minusDays(10).toString()).put("end",today.plusDays(20).toString()).put("monitoring","MONTHLY");
        var result=PerformanceAssignmentKpis.content(plan("Within 24 hours"),object(),settings);
        var row=result.path("items").get(0);
        assertNotEquals("source-id",row.path("id").asText());
        assertEquals(today.toString(),row.path("startDate").asText());
        assertEquals(today.plusDays(20).toString(),row.path("deadline").asText());
    }
}
