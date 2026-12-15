package com.example.demo.performance;

import com.example.demo.base.entity.Company;
import com.example.demo.employee.entity.Employee;
import com.fasterxml.jackson.databind.JsonNode;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.mockito.junit.jupiter.MockitoSettings;
import org.mockito.quality.Strictness;
import org.springframework.security.core.Authentication;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDate;

import static com.example.demo.performance.PerformanceWorkflow.object;
import static com.example.demo.performance.PerformanceWorkflow.latest;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
class PerformanceServiceTest {
    @Mock PerformanceStore store;
    @Mock PerformanceAccess access;
    @Mock Authentication hr;
    @Mock Authentication manager;
    @Mock Authentication employee;
    @Mock com.example.demo.notification.service.NotificationService notifications;
    @Mock com.example.demo.auth.repository.UserRoleRepository assignments;
    @Mock com.example.demo.base.service.EmailService emailService;
    @Mock com.example.demo.base.repository.JobPositionRepository positions;
    @Mock com.example.demo.base.repository.JobRoleRepository roles;
    @Mock com.example.demo.base.repository.DepartmentRepository departments;
    @Mock com.example.demo.employee.repository.EmployeeRepository employees;
    @Mock com.example.demo.employee.service.ReportingManagerService reportingManagers;
    @InjectMocks PerformanceService service;

    private final Company company = new Company();
    private final Employee worker = new Employee();
    private final Employee lead = new Employee();
    private final String cycle = "2026-test";
    private long revision;
    private PerformanceStore.Document saved = new PerformanceStore.Document(0, object());

    @BeforeEach
    void fixture() {
        when(store.get(anyLong(), eq("kpi_template"), anyString()))
                .thenReturn(new PerformanceStore.Document(0, object()));
        company.setId(1L);
        worker.setId(20L);
        lead.setId(30L);
        lead.setCompany(company); lead.setActive(true); lead.setFirstName("HR"); lead.setLastName("Director");
        when(employees.findById(30L)).thenReturn(java.util.Optional.of(lead));
        var now = LocalDate.now(PerformanceWorkflow.ZONE);
        var current = object().put("id", cycle).put("start", now.minusMonths(1).toString())
                .put("end", now.plusDays(1).toString()).put("reviewDate", now.toString()).put("monitoring", "MONTHLY");
        current.putArray("scale").add(object().put("value", 1).put("label", "Developing"))
                .add(object().put("value", 2).put("label", "Dependable"))
                .add(object().put("value", 3).put("label", "High Impact"));
        var settings = object();
        settings.set("current", current);
        when(store.get(1L, "settings", "company")).thenReturn(new PerformanceStore.Document(1, settings));
        when(store.get(1L, "employee", "20")).thenAnswer(call ->
                new PerformanceStore.Document(saved.revision(), saved.data().deepCopy()));
        when(store.save(eq(1L), eq("employee"), eq("20"), anyLong(), any())).thenAnswer(call -> {
            saved = new PerformanceStore.Document(call.<Long>getArgument(3) + 1,
                    call.<com.fasterxml.jackson.databind.node.ObjectNode>getArgument(4).deepCopy());
            return saved;
        });
        grant(hr, new PerformanceAccess.Scope(1L, company, null, true), false, false);
        grant(manager, new PerformanceAccess.Scope(2L, company, lead, false), false, true);
        grant(employee, new PerformanceAccess.Scope(3L, company, worker, false), true, false);
    }

    private void grant(Authentication auth, PerformanceAccess.Scope scope, boolean own, boolean manages) {
        when(access.scope(auth)).thenReturn(scope);
        when(access.record(scope, 20L)).thenReturn(new PerformanceAccess.RecordAccess(scope, worker, lead, own, manages));
    }

    private JsonNode action(Authentication auth, String action, JsonNode values) {
        if ("jd-publish".equals(action) && !values.has("reportingManagerId")) {
            values=values.deepCopy();((com.fasterxml.jackson.databind.node.ObjectNode)values).put("reportingManagerId",30L);
        }
        var result = service.act(auth, 20L, action, revision, values);
        revision = result.path("revision").asLong();
        return result;
    }

    @Test void authorizedRecordIncludesExistingProfilePhotoPath() {
        worker.setPhotoPath("employees/20/profile.jpg");
        assertEquals("employees/20/profile.jpg",service.record(hr,20L,null).path("photoPath").asText());
    }

    @Test void employeeKpiExportCannotSeeUnapprovedDraft() {
        var document=object();
        document.putObject("cycles").putObject(cycle).putObject("draft").putArray("items")
                .addObject().put("description","Unapproved private KPI");
        saved=new PerformanceStore.Document(1,document);
        var visible=service.record(employee,20L,null);
        assertFalse(visible.path("cycle").has("draft"));
        assertThrows(ResponseStatusException.class,()->PerformanceKpiExport.workbook(visible));
    }

    private void publishedMasterForAssignment(int version) {
        var pos = new com.example.demo.base.entity.JobPosition();pos.setId(5L);pos.setName("HR Manager");pos.setActive(true);worker.setJobPosition(pos);
        when(positions.findByCompanyId(1L)).thenReturn(java.util.List.of(pos));
        var master=object();var published=object().put("version",version);
        published.set("fields",object().put("purpose","Lead HR").put("reportingTo","HR Director").put("responsibleFor","People services").put("responsibilities","Manage people operations"));
        master.putArray("versions").add(published);
        when(store.get(1L,"library","position-5")).thenReturn(new PerformanceStore.Document(version,master));
    }

    @Test void guardedAssignmentCopiesExactVersionAndPublishesDirectlyWithoutChangingEmployeeProfile() {
        publishedMasterForAssignment(2);
        var result=action(hr,"jd-assign",object().put("roleId","position-5").put("expectedMasterVersion",2).put("preserveProfile",true));
        assertEquals(2,result.path("jd").path("masterVersion").asInt());
        assertFalse(result.path("jd").has("draft"));
        assertEquals(2,PerformanceWorkflow.latest(result.path("jd")).path("masterVersion").asInt());
        verify(employees,never()).save(any());verifyNoInteractions(reportingManagers);
    }

    @Test void historicalAssignmentCopiesRequestedVersionAndPublishesDirectlyWithSource() {
        publishedMasterForAssignment(1);
        var master=store.get(1L,"library","position-5").data();
        var newer=master.path("versions").get(0).deepCopy();
        ((com.fasterxml.jackson.databind.node.ObjectNode)newer).put("version",2);
        ((com.fasterxml.jackson.databind.node.ObjectNode)newer.path("fields")).put("purpose","Newer HR purpose");
        ((com.fasterxml.jackson.databind.node.ArrayNode)master.path("versions")).add(newer);
        var result=action(hr,"jd-assign",object().put("roleId","position-5").put("masterVersion",1).put("expectedMasterVersion",1).put("preserveProfile",true));
        assertEquals(1,result.path("jd").path("masterVersion").asInt());
        var employeeVersion=PerformanceWorkflow.latest(result.path("jd"));
        assertEquals("Lead HR",employeeVersion.path("fields").path("purpose").asText());
        assertEquals(1,employeeVersion.path("masterVersion").asInt());
        verify(employees,never()).save(any());verifyNoInteractions(reportingManagers);
    }
    @Test void uploadedMasterCanBeAssignedAndPublishedDirectlyWithoutLosingFullDocument() {
        publishedMasterForAssignment(1);
        var master=store.get(1L,"library","position-5").data();
        String text="Existing HR Manager JD\nResponsibilities and qualifications from original document";
        ((com.fasterxml.jackson.databind.node.ObjectNode)master.path("versions").get(0)).set("fields",object().put("documentText",text));
        var assigned=action(hr,"jd-assign",object().put("roleId","position-5").put("masterVersion",1).put("preserveProfile",true));
        var employeeVersion=PerformanceWorkflow.latest(assigned.path("jd"));
        assertEquals(text,employeeVersion.path("fields").path("documentText").asText());
        assertEquals(1,employeeVersion.path("masterVersion").asInt());
        verify(employees,never()).save(any());verifyNoInteractions(emailService);
    }

    @Test void missingHistoricalVersionRejectsWithoutSavingOrEmailing() {
        publishedMasterForAssignment(2);
        assertThrows(ResponseStatusException.class,()->action(hr,"jd-assign",object().put("roleId","position-5").put("masterVersion",1)));
        assertThrows(ResponseStatusException.class,()->action(hr,"jd-assign",object().put("roleId","position-5").put("masterVersion","Draft")));
        assertThrows(ResponseStatusException.class,()->service.emailMasterJobDescription(hr,"position-5","test@example.com","","",1));
        verify(store,never()).save(anyLong(),anyString(),anyString(),anyLong(),any());
        verifyNoInteractions(emailService);
    }

    @Test void historicalMasterAndEmployeeEmailsUseSelectedContentNotLatest() {
        publishedMasterForAssignment(1);
        var master=store.get(1L,"library","position-5").data();
        var newer=master.path("versions").get(0).deepCopy();
        ((com.fasterxml.jackson.databind.node.ObjectNode)newer).put("version",2);
        ((com.fasterxml.jackson.databind.node.ObjectNode)newer.path("fields")).put("purpose","NEW CONTENT MUST NOT BE SENT");
        ((com.fasterxml.jackson.databind.node.ArrayNode)master.path("versions")).add(newer);
        when(emailService.sendEmail(eq(1L),anyString(),anyString(),anyString(),any())).thenReturn(true);
        service.emailMasterJobDescription(hr,"position-5","test@example.com","","",1);
        var doc=object();doc.set("jd",master.deepCopy());saved=new PerformanceStore.Document(1,doc);
        service.emailJobDescription(hr,20L,"test@example.com","","",1);
        verify(emailService,times(2)).sendEmail(eq(1L),eq("test@example.com"),anyString(),argThat(html->html.contains("Lead HR")&&!html.contains("NEW CONTENT MUST NOT BE SENT")),any());
    }

    @Test void guardedAssignmentRejectsChangedMasterVersionAndMismatchedPosition() {
        publishedMasterForAssignment(2);
        var payload=object().put("roleId","position-5").put("expectedMasterVersion",1).put("preserveProfile",true);
        assertEquals(409,assertThrows(ResponseStatusException.class,()->action(hr,"jd-assign",payload)).getStatusCode().value());
        payload.put("expectedMasterVersion",2);worker.setJobPosition(null);
        assertThrows(ResponseStatusException.class,()->action(hr,"jd-assign",payload));
    }

    @Test void guardedAssignmentRequiresExplicitReplacementOfAnExistingDraft() {
        publishedMasterForAssignment(2);
        action(hr,"jd-save",object().put("purpose","Employee custom draft"));
        var payload=object().put("roleId","position-5").put("expectedMasterVersion",2).put("preserveProfile",true);
        assertThrows(ResponseStatusException.class,()->action(hr,"jd-assign",payload));
        assertEquals("Employee custom draft",saved.data().path("jd").path("draft").path("purpose").asText());
        payload.put("replaceDraft",true);
        var replaced=action(hr,"jd-assign",payload);
        assertFalse(replaced.path("jd").has("draft"));
        assertEquals("Lead HR",PerformanceWorkflow.latest(replaced.path("jd")).path("fields").path("purpose").asText());
    }

    @Test
    void publishesKpisDirectlyWithoutApprovalKeepsDraftsPrivateAndPreservesAReleasedReviewSnapshot() {
        action(hr, "jd-publish", object().put("purpose", "Financial reporting")
                .put("reportingTo", "Finance manager").put("responsibleFor", "Monthly accounts")
                .put("responsibilities", "Reconcile bank statements")
                .put("qualifications", "Accounting qualification or equivalent experience")
                .put("experience", "Relevant accounting experience")
                .put("skills", "Reconciliation and financial reporting")
                .put("workConditions", "Office-based with month-end deadlines")
                .put("successMeasures", "Accurate reconciliations completed by agreed deadlines"));
        var proposal = object();
        proposal.putArray("items").add(object().put("description", "Close accounts").put("target", "Sign-off by agreed deadline"));
        action(hr, "kpi-save", proposal);
        assertFalse(service.record(employee, 20L, cycle).path("cycle").has("draft"));

        // Submitting KPIs publishes them immediately for the employee without needing approval
        var published = action(hr, "kpi-submit", proposal);
        assertEquals("APPROVED", published.path("cycle").path("status").asText());
        assertFalse(published.path("cycle").has("draft"));
        String id = PerformanceWorkflow.latest(published.path("cycle").path("approved")).path("items").get(0).path("id").asText();
        assertEquals("Close accounts", PerformanceWorkflow.latest(service.record(employee, 20L, cycle).path("cycle").path("approved")).path("items").get(0).path("description").asText());

        // Employee can post progress immediately after KPIs are assigned
        action(employee, "progress", object().put("id", id).put("status", "ON_TRACK").put("comment", "Started reconciliation"));
        action(employee, "kpi-acknowledge", object().put("version", 1));
        action(manager, "progress", object().put("id", id).put("status", "ON_TRACK"));
        assertEquals("ON_TRACK", service.record(employee, 20L, cycle).path("cycle").path("progress").get(0).path("status").asText());

        var ratings = object();
        ratings.putObject("ratings").putObject(id).put("rating", 2);
        ratings.put("recommendation", 2);
        action(manager, "review-save", ratings);
        assertFalse(service.record(employee, 20L, cycle).path("cycle").has("review"));
        action(manager, "review-submit", ratings);
        assertThrows(ResponseStatusException.class, () -> action(hr, "review-release", object().put("finalRating", 3)));
        action(hr, "review-release", object().put("finalRating", 3).put("reason", "Reviewed additional outcomes"));
        var amend = object();
        amend.putArray("items").add(object().put("id", id).put("description", "Close accounts").put("target", "Use the new deadline"));
        assertThrows(ResponseStatusException.class, () -> action(manager, "kpi-amend", amend));

        var visible = service.record(employee, 20L, cycle).path("cycle");
        assertEquals(3, visible.path("review").path("finalRating").asInt());
        assertEquals(2, visible.path("review").path("score").asInt());
        assertEquals("Sign-off by agreed deadline", visible.path("review").path("snapshot").path("items").get(0).path("target").asText());
        assertEquals("Sign-off by agreed deadline", PerformanceWorkflow.latest(visible.path("approved")).path("items").get(0).path("target").asText());
        assertTrue(PerformanceWorkflow.latest(visible.path("approved")).has("acknowledgement"));
        action(employee, "review-acknowledge", object());
        assertTrue(service.record(employee, 20L, cycle).path("cycle").path("review").has("acknowledgement"));
    }

    private String approvedKpiFixture() {
        action(hr,"jd-publish",object().put("purpose","QA role").put("responsibilities","QA duties"));
        var plan=object();plan.putArray("items").addObject().put("description","Quality").put("target","95% monthly");
        var record=action(hr,"kpi-submit",plan);
        String id=latest(record.path("cycle").path("approved")).path("items").get(0).path("id").asText();
        action(employee,"kpi-acknowledge",object().put("version",1));
        action(manager,"progress",object().put("id",id).put("status","ON_TRACK").put("comment","v1 evidence"));
        return id;
    }

    @Test void discardEmployeeJdRevisionPreservesActiveAssignmentAndAcknowledgement() {
        approvedKpiFixture();
        action(employee,"jd-acknowledge",object().put("version",1));
        JsonNode before=service.record(hr,20L,cycle).path("jd").path("versions").deepCopy();
        action(hr,"jd-save",object().put("purpose","Proposed new purpose").put("responsibilities","New duties"));
        var pending=service.record(hr,20L,cycle);
        assertTrue(pending.path("jd").has("draft"));assertEquals(before,pending.path("jd").path("versions"));
        assertThrows(ResponseStatusException.class,()->action(employee,"jd-discard",object()));
        assertThrows(ResponseStatusException.class,()->service.act(manager,20L,"jd-discard",revision-1,object()));
        var discarded=action(manager,"jd-discard",object());
        assertFalse(discarded.path("jd").has("draft"));assertEquals(before,discarded.path("jd").path("versions"));
        assertEquals(1,discarded.path("cycle").path("approved").path("versions").size());
        assertThrows(ResponseStatusException.class,()->action(hr,"jd-discard",object()));
    }

    @Test void targetAgreementDoesNotBypassTheReviewDateOrReviewerPermissions() {
        approvedKpiFixture();
        var record = service.record(manager,20L,cycle);
        assertFalse(record.has("nextUpdate"), "Completed manager check-ins must not show a pending date");
        ((com.fasterxml.jackson.databind.node.ObjectNode)saved.data().path("cycles").path(cycle)).remove("progress");
        record = service.record(manager,20L,cycle);
        var expectedCheckIn = PerformanceService.monitoringDue(record.path("settings"), record.path("cycle"));
        assertNotNull(expectedCheckIn);
        assertEquals(expectedCheckIn.toString(), record.path("nextUpdate").asText());
        ((com.fasterxml.jackson.databind.node.ObjectNode)saved.data().path("cycles").path(cycle)).putObject("review");
        assertTrue(service.record(manager,20L,cycle).path("reviewOpen").asBoolean());
        var configured=(com.fasterxml.jackson.databind.node.ObjectNode)service.record(manager,20L,cycle).path("settings").deepCopy();
        configured.put("reviewDate",LocalDate.now(PerformanceWorkflow.ZONE).plusDays(1).toString());
        var root=object();root.set("current",configured);
        when(store.get(1L,"settings","company")).thenReturn(new PerformanceStore.Document(2,root));
        assertFalse(service.record(manager,20L,cycle).path("reviewOpen").asBoolean());
        var payload=object();payload.putObject("ratings");
        assertThrows(ResponseStatusException.class,()->action(hr,"review-save",payload));
        assertThrows(ResponseStatusException.class,()->action(employee,"review-save",payload));
        assertThrows(ResponseStatusException.class,()->action(manager,"review-save",payload));
        configured.put("reviewDate",LocalDate.now(PerformanceWorkflow.ZONE).toString());
        var reviewed=action(manager,"review-save",payload);
        assertEquals("DRAFT",reviewed.path("cycle").path("review").path("status").asText());
    }

    @Test void revisionDraftStaysPrivateUntilPublishedThenCreatesVersionTwoDirectly() {
        String id=approvedKpiFixture();
        JsonNode original=latest(service.record(hr,20L,cycle).path("cycle").path("approved")).deepCopy();
        var proposal=object();proposal.putArray("items")
                .add(object().put("id",id).put("description","Quality").put("target","98% monthly"))
                .add(object().put("description","New delivery KPI").put("target","Weekly milestones"));
        var draft=action(hr,"kpi-save",proposal);
        assertEquals(1,draft.path("cycle").path("draft").path("baseVersion").asInt());
        var own=service.record(employee,20L,cycle).path("cycle");
        assertFalse(own.has("draft"));assertEquals("APPROVED",own.path("status").asText());
        assertEquals(original,latest(own.path("approved")));
        var accepted=action(hr,"kpi-submit",proposal);
        JsonNode versions=accepted.path("cycle").path("approved").path("versions");
        assertEquals(2,versions.size());assertEquals(original,versions.get(0));
        assertEquals(id,versions.get(1).path("items").get(0).path("id").asText());
        assertEquals(2,versions.get(1).path("items").size());assertFalse(versions.get(1).has("acknowledgement"));
        assertEquals(1,accepted.path("cycle").path("progress").get(0).path("version").asInt());
        action(employee,"kpi-acknowledge",object().put("version",2));
    }

    @Test void deadlineExtensionIsVersionedAndRequiresReasonWhenPublishedDirectly() {
        String id=approvedKpiFixture();
        LocalDate today=LocalDate.now(PerformanceWorkflow.ZONE);
        var proposal=object();var item=proposal.putArray("items").addObject().put("id",id)
                .put("description","Quality").put("target","95% monthly")
                .put("deadline",today.toString());
        action(hr,"kpi-submit",proposal);
        JsonNode before=latest(service.record(hr,20L,cycle).path("cycle").path("approved")).deepCopy();
        item.put("deadline",today.plusDays(1).toString());
        assertThrows(ResponseStatusException.class,()->action(hr,"kpi-submit",proposal));
        item.put("extensionReason","Dependency moved by the client");
        var accepted=action(hr,"kpi-submit",proposal);
        var latest=latest(accepted.path("cycle").path("approved"));
        assertEquals(today.plusDays(1).toString(),latest.path("items").get(0).path("deadline").asText());
        assertEquals(today.toString(),latest.path("deadlineChanges").get(0).path("from").asText());
        assertEquals("Dependency moved by the client",latest.path("deadlineChanges").get(0).path("reason").asText());
        assertEquals(before,accepted.path("cycle").path("approved").path("versions").get(1));
        assertThrows(ResponseStatusException.class,()->action(employee,"kpi-submit",proposal));
    }

    @Test void managerAmendActionPublishesVersionTwoDirectly() {
        String id=approvedKpiFixture();var proposal=object();proposal.putArray("items")
                .add(object().put("id",id).put("description","Quality").put("target","New agreed target"));
        var updated=action(manager,"kpi-amend",proposal);
        assertEquals("APPROVED",updated.path("cycle").path("status").asText());
        assertEquals(2,updated.path("cycle").path("approved").path("versions").size());
    }

    @Test void unsubmittedRevisionCanBeDiscardedWithoutChangingActivePlan() {
        String id=approvedKpiFixture();var original=service.record(hr,20L,cycle).path("cycle").path("approved").deepCopy();
        var proposal=object();proposal.putArray("items").add(object().put("id",id).put("description","Quality").put("target","98%"));
        assertThrows(ResponseStatusException.class,()->action(employee,"kpi-save",proposal));
        action(hr,"kpi-save",proposal);var discarded=action(manager,"kpi-discard",object());
        assertFalse(discarded.path("cycle").has("draft"));assertEquals(original,discarded.path("cycle").path("approved"));
        action(hr,"kpi-submit",proposal);
        assertThrows(ResponseStatusException.class,()->action(hr,"kpi-discard",object()));
    }

    @Test
    void assignMasterJobDescriptionAssignsAndPublishesToEmployees() {
        var pos = new com.example.demo.base.entity.JobPosition();
        pos.setId(5L);
        pos.setName("Backend Engineer");
        pos.setActive(true);
        when(positions.findByCompanyId(1L)).thenReturn(java.util.List.of(pos));

        var master = object();
        var versions = master.putArray("versions");
        var version = object().put("version", 1);
        version.putObject("fields")
                .put("purpose", "Develop backend services")
                .put("reportingManagerId",30L)
                .put("reportingTo", "Engineering Lead")
                .put("responsibleFor", "Backend systems")
                .put("responsibilities", "Write clean Java code");
        versions.add(version);
        when(store.get(1L, "library", "position-5")).thenReturn(new PerformanceStore.Document(1, master));

        var response = service.assignMasterJobDescription(hr, "position-5", java.util.List.of(20L), true, false, null);
        assertEquals(1, response.path("assigned").asInt());
        assertEquals(1, response.path("published").asInt());
        assertEquals("Backend Engineer", response.path("roleName").asText());

        var record = service.record(hr, 20L, cycle);
        assertEquals("position-5", record.path("jd").path("masterRole").asText());
        assertEquals(1, record.path("jd").path("masterVersion").asInt());
    }

    @Test
    void emailMasterJobDescriptionSupportsOutsideCandidatesAndMultipleRecipients() {
        company.setName("Grecha Technologies");
        var pos = new com.example.demo.base.entity.JobPosition();
        pos.setId(8L);
        pos.setName("QA Engineer");
        pos.setActive(true);
        when(positions.findByCompanyId(1L)).thenReturn(java.util.List.of(pos));

        var master = object();
        var versions = master.putArray("versions");
        var version = object().put("version", 1);
        version.putObject("fields")
                .put("purpose", "Ensure software quality")
                .put("reportingTo", "QA Lead")
                .put("responsibleFor", "Test quality")
                .put("responsibilities", "Execute automated test suites");
        versions.add(version);
        when(store.get(1L, "library", "position-8")).thenReturn(new PerformanceStore.Document(1, master));

        when(emailService.sendEmail(eq(1L), anyString(), anyString(), anyString(), isNull())).thenReturn(true);

        var result = service.emailMasterJobDescription(hr, "position-8", "candidate@external.com, recruiter@external.com",
                "Please review the attached JD.", "Alex Candidate");

        assertTrue(result.path("message").asText().contains("candidate@external.com"));
        assertTrue(result.path("message").asText().contains("recruiter@external.com"));
        verify(emailService, times(2)).sendEmail(eq(1L), anyString(), contains("QA Engineer"), anyString(), isNull());
    }

    @Test
    void companyCanCustomizeProgressStatusesAndDisablePercentageBar() {
        String kpiId = approvedKpiFixture();
        var settingsDoc = new java.util.concurrent.atomic.AtomicReference<>(store.get(1L, "settings", "company"));
        when(store.get(1L, "settings", "company")).thenAnswer(call ->
                new PerformanceStore.Document(settingsDoc.get().revision(), settingsDoc.get().data().deepCopy()));
        when(store.save(eq(1L), eq("settings"), eq("company"), anyLong(), any())).thenAnswer(call -> {
            var nextDoc = new PerformanceStore.Document(call.<Long>getArgument(3) + 1,
                    call.<com.fasterxml.jackson.databind.node.ObjectNode>getArgument(4).deepCopy());
            settingsDoc.set(nextDoc);
            return nextDoc;
        });

        var current = service.settings(hr);
        var values = (com.fasterxml.jackson.databind.node.ObjectNode) current.path("settings").deepCopy();
        values.put("frequency", "QUARTERLY");
        var scale = values.putArray("scale");
        scale.add(object().put("value", 1).put("label", "Developing").put("definition", "Below target"));
        scale.add(object().put("value", 2).put("label", "Dependable").put("definition", "Meets target"));
        scale.add(object().put("value", 3).put("label", "High Impact").put("definition", "Exceeds target"));
        values.put("showProgressPercentage", false);
        var statuses = values.putArray("progressStatuses");
        statuses.add(object().put("code", "").put("label", "Pending").put("tone", "amber")
                .put("enabled", true).put("employeeAllowed", true).put("requiresComment", false).put("isCompleted", false).put("isAlert", false));
        statuses.add(object().put("code", "").put("label", "Delayed").put("tone", "rose")
                .put("enabled", true).put("employeeAllowed", true).put("requiresComment", true).put("isCompleted", false).put("isAlert", true));
        statuses.add(object().put("code", "OFF_TRACK").put("label", "Off track").put("tone", "rose")
                .put("enabled", false).put("employeeAllowed", false).put("requiresComment", false).put("isCompleted", false).put("isAlert", true));

        var savedResp = service.updateSettings(hr, current.path("revision").asLong(), values);
        assertFalse(savedResp.path("settings").path("showProgressPercentage").asBoolean(true));
        assertEquals("PENDING", savedResp.path("settings").path("progressStatuses").get(0).path("code").asText());

        // Disabled status is rejected
        assertThrows(ResponseStatusException.class, () -> action(manager, "progress",
                object().put("id", kpiId).put("status", "OFF_TRACK").put("comment", "test")));

        // Custom status requiring comment blocks employee without comment
        assertThrows(ResponseStatusException.class, () -> action(employee, "progress",
                object().put("id", kpiId).put("status", "DELAYED").put("comment", "")));

        // Custom status succeeds and omits progressPercent when percentage tracking is disabled
        var updated = action(employee, "progress",
                object().put("id", kpiId).put("status", "PENDING").put("progressPercent", 65).put("comment", "Waiting on vendor"));
        var progressList = updated.path("cycle").path("progress");
        var entry = progressList.get(progressList.size() - 1);
        assertEquals("PENDING", entry.path("status").asText());
        assertEquals("Pending", entry.path("statusLabel").asText());
        assertFalse(entry.has("progressPercent"));
    }
}
