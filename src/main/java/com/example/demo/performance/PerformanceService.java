package com.example.demo.performance;

import com.example.demo.auth.entity.UserRole;
import com.example.demo.auth.repository.UserRoleRepository;
import com.example.demo.base.entity.Department;
import com.example.demo.base.entity.JobPosition;
import com.example.demo.base.repository.DepartmentRepository;
import com.example.demo.base.repository.JobPositionRepository;
import com.example.demo.base.repository.JobRoleRepository;
import com.example.demo.base.service.EmailService;
import com.example.demo.carr.repository.CarrKpiRepository;
import com.example.demo.carr.repository.CarrRecordRepository;
import com.example.demo.carr.repository.CarrResponsibilityRepository;
import com.example.demo.employee.entity.Employee;
import com.example.demo.employee.repository.EmployeeRepository;
import com.example.demo.employee.service.ReportingManagerService;
import com.example.demo.notification.entity.Notification;
import com.example.demo.notification.service.NotificationService;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.*;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import jakarta.mail.internet.InternetAddress;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import java.util.*;
import java.util.stream.Collectors;
import java.util.stream.Stream;
import java.util.stream.StreamSupport;

import static com.example.demo.performance.PerformanceWorkflow.*;

@Slf4j
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
class PerformanceService {
    private final PerformanceStore store;
    private final PerformanceAccess access;
    private final JobRoleRepository roles;
    private final JobPositionRepository positions;
    private final DepartmentRepository departments;
    private final NotificationService notifications;
    private final EmailService emailService;
    private final UserRoleRepository assignments;
    private final CarrRecordRepository legacy;
    private final CarrKpiRepository legacyKpis;
    private final CarrResponsibilityRepository legacyResponsibilities;
    private final ReportingManagerService reportingManagers;
    private final EmployeeRepository employees;
    private final com.example.demo.base.repository.CompanyRepository companies;
    private final com.example.demo.auth.repository.UserRepository users;

    record RoleOption(String id, String name, String department, String kind) {}

    ObjectNode overview(Authentication auth) {
        return overview(auth, null);
    }

    ObjectNode overview(Authentication auth, String requestedCycleId) {
        var scope = access.scope(auth);
        var records = store.list(scope.companyId(), "employee");
        var settings = currentSettings(scope.companyId());
        String currentCycleId = settings.path("id").asText();
        String activeCycleId = (requestedCycleId == null || requestedCycleId.isBlank()) ? currentCycleId : requestedCycleId.trim();
        boolean isAnnualView = activeCycleId.startsWith("ANNUAL");
        LocalDate today = LocalDate.now(ZONE);
        LocalDate cycleStart = date(settings, "start");
        LocalDate cycleEnd = date(settings, "end");
        int cycleYear = cycleStart != null ? cycleStart.getYear() : today.getYear();
        String freq = settings.path("frequency").asText("QUARTERLY");

        // Build year cycles matching company's review frequency + Annual summary option
        List<ObjectNode> yearCycles = buildYearCycles(cycleYear, freq, settings, today);
        ObjectNode result = object().put("company", scope.company().getName()).put("hr", scope.hr())
                .put("activeCycleId", activeCycleId).put("annualView", isAnnualView);
        if (scope.self() != null) result.put("selfId", scope.self().getId());
        result.set("settings", settings);
        ArrayNode cyclesArr = result.putArray("cycles");
        yearCycles.forEach(cyclesArr::add);

        ArrayNode employees = result.putArray("employees");
        List<ObjectNode> alertList = new ArrayList<>();
        boolean editor = scope.hr();
        for (Employee employee : access.staff(scope)) {
            var rights = access.access(scope, employee);
            editor |= rights.edit();
            var saved = records.get(employee.getId().toString());
            var data = saved == null ? object() : saved.data();
            var allCycles = data.path("cycles");
            var cycle = isAnnualView ? allCycles.path(currentCycleId) : allCycles.path(activeCycleId);
            if (!isAnnualView && cycle.isMissingNode() && activeCycleId.equals(currentCycleId)) {
                cycle = allCycles.path(currentCycleId);
            }
            var approved = latest(cycle.path("approved"));
            ObjectNode row = identity(rights);
            row.put("jdStatus", jdStatus(data.path("jd"), !rights.edit()));
            var employeeJd = data.path("jd");
            var publishedJd = latest(employeeJd);
            row.put("jdHasDraft", !rights.own() && employeeJd.has("draft"));
            if (!publishedJd.isMissingNode()) row.put("jdVersion", publishedJd.path("version").asInt());
            var sourceJd = !rights.own() && employeeJd.has("draft") ? employeeJd : publishedJd;
            if (sourceJd.hasNonNull("masterRole")) row.put("jdMasterRole", sourceJd.path("masterRole").asText());
            if (sourceJd.hasNonNull("masterVersion")) row.put("jdMasterVersion", sourceJd.path("masterVersion").asInt());
            row.put("kpiStatus", kpiStatus(cycle, !rights.edit()));
            row.put("kpiChangesPending", !rights.own() && cycle.path("draft").isObject());
            if (!approved.isMissingNode()) {
                String appAt = approved.path("at").asText(approved.path("approved").path("at").asText(""));
                if (appAt.isBlank() && cycle.path("approvalEvents").isArray() && !cycle.path("approvalEvents").isEmpty()) {
                    appAt = cycle.path("approvalEvents").get(cycle.path("approvalEvents").size() - 1).path("at").asText("");
                }
                row.put("kpiApprovedAt", appAt);
                row.put("kpiAcceptedAt", approved.path("acknowledgement").path("at").asText(""));
            }
            var review = cycle.path("review");
            if (!rights.own() || released(review)) row.put("reviewStatus", review.path("status").asText("NOT_STARTED"));
            else row.put("reviewStatus", "NOT_RELEASED");
            row.put("reviewSubmittedAt", review.path("submittedAt").asText(review.path("submitted").path("at").asText("")));
            row.put("reviewReleasedAt", review.path("release").path("at").asText(""));
            row.put("reviewAcknowledgedAt", review.path("acknowledgement").path("at").asText(""));
            if (released(review)) {
                row.set("finalRating", review.path("finalRating"));
                row.set("score", review.path("score"));
            }
            // Per-employee Q1..Q4 (or H1..H2) cycle badges for the year
            ArrayNode empBadges = row.putArray("cycleBadges");
            int annualDone = 0, annualCount = 0, ratingSum = 0, ratingCount = 0;
            for (ObjectNode yc : yearCycles) {
                if (yc.path("annual").asBoolean(false)) continue;
                annualCount++;
                String yId = yc.path("id").asText();
                JsonNode yCycle = allCycles.path(yId);
                JsonNode yRev = yCycle.path("review");
                boolean yDone = released(yRev);
                if (yDone) {
                    annualDone++;
                    int fr = yRev.path("finalRating").asInt(0);
                    if (fr > 0) { ratingSum += fr; ratingCount++; }
                }
                String bState = yDone ? "DONE" : yc.path("state").asText("FUTURE");
                empBadges.add(object()
                        .put("id", yId)
                        .put("shortLabel", yc.path("shortLabel").asText())
                        .put("state", bState)
                        .put("finalRating", yRev.path("finalRating").asInt(0)));
            }
            if (isAnnualView) {
                row.put("annualCyclesDone", annualDone);
                row.put("annualCyclesTotal", annualCount);
                if (ratingCount > 0) row.put("annualAvgRating", Math.round(((double) ratingSum / ratingCount) * 10.0) / 10.0);
            }
            if (!approved.isMissingNode()) {
                LocalDate due = monitoringDue(settings, cycle);
                if (due != null) row.put("nextUpdate", due.toString());
                row.put("overdue", due != null && LocalDate.now(ZONE).isAfter(due) && !released(review));
                row.put("reviewDue", settings.path("reviewEndDate").asText(settings.path("reviewDate").asText("")));

                int approvedVersion = approved.path("version").asInt(-1);
                JsonNode progressLog = cycle.path("progress");
                boolean showPct = settings.path("showProgressPercentage").asBoolean(true);
                int totalKpis = 0, completedKpis = 0, blockedCount = 0, atRiskCount = 0, pctSum = 0;
                ObjectNode statusCounts = object();
                for (JsonNode item : approved.path("items")) {
                    totalKpis++;
                    String itemId = item.path("id").asText("");
                    JsonNode latestProg = PerformancePdfExport.latestProgressForItem(progressLog, itemId, approvedVersion);
                    if (latestProg == null) {
                        statusCounts.put("NOT_STARTED", statusCounts.path("NOT_STARTED").asInt(0) + 1);
                    } else {
                        String st = latestProg.path("status").asText("NOT_STARTED");
                        statusCounts.put(st, statusCounts.path(st).asInt(0) + 1);
                        JsonNode stCfg = findProgressStatus(settings, st);
                        boolean isCompleted = stCfg != null ? stCfg.path("isCompleted").asBoolean(false) : "COMPLETED".equals(st);
                        boolean isAlert = stCfg != null ? stCfg.path("isAlert").asBoolean(false) : ("NOT_COMPLETED".equals(st) || "BLOCKED".equals(st) || "AT_RISK".equals(st) || "OFF_TRACK".equals(st));
                        boolean isSevere = "NOT_COMPLETED".equals(st) || "BLOCKED".equals(st) || (stCfg != null && isAlert && "rose".equals(stCfg.path("tone").asText("")));
                        int pct = "NOT_STARTED".equals(st) ? 0
                                : (latestProg.hasNonNull("progressPercent")
                                        ? latestProg.path("progressPercent").asInt(0)
                                        : (isCompleted ? 100 : 0));
                        pctSum += pct;
                        if (isCompleted) completedKpis++;
                        if (isSevere) blockedCount++;
                        else if (isAlert) atRiskCount++;
                        if (!released(review) && isAlert) {
                            String stLabel = latestProg.path("statusLabel").asText("");
                            if (stLabel.isBlank()) stLabel = progressStatusLabel(settings, st);
                            String stTone = stCfg != null ? stCfg.path("tone").asText("amber") : ("NOT_COMPLETED".equals(st) || "BLOCKED".equals(st) || "OFF_TRACK".equals(st) ? "rose" : "amber");
                            ObjectNode alert = object()
                                    .put("employeeId", employee.getId())
                                    .put("employeeName", name(employee))
                                    .put("employeePhotoPath", Objects.toString(employee.getPhotoPath(), ""))
                                    .put("designation", row.path("designation").asText(""))
                                    .put("department", row.path("department").asText(""))
                                    .put("manager", row.path("manager").asText(""))
                                    .put("kpiId", itemId)
                                    .put("kpiTitle", item.path("description").asText(""))
                                    .put("status", st)
                                    .put("statusLabel", stLabel)
                                    .put("statusTone", stTone)
                                    .put("comment", latestProg.path("comment").asText(""))
                                    .put("actorRole", latestProg.path("actorRole").asText("MANAGER"))
                                    .put("actorName", latestProg.path("actorName").asText(""))
                                    .put("updatedAt", latestProg.path("at").asText(""));
                            if (showPct) alert.put("progressPercent", pct);
                            alertList.add(alert);
                        }
                    }
                }
                row.put("totalKpiCount", totalKpis);
                row.put("completedKpiCount", completedKpis);
                row.put("blockedCount", blockedCount);
                row.put("atRiskCount", atRiskCount);
                row.put("kpiPctSum", pctSum);
                row.set("kpiStatusCounts", statusCounts);
                if (showPct && totalKpis > 0) row.put("kpiCompletionPct", Math.round((double) pctSum / totalKpis));
            }
            employees.add(row);
        }
        alertList.sort((a, b) -> {
            String stA = a.path("status").asText("");
            String stB = b.path("status").asText("");
            int pA = ("NOT_COMPLETED".equals(stA) || "BLOCKED".equals(stA) || "OFF_TRACK".equals(stA)) ? 0 : 1;
            int pB = ("NOT_COMPLETED".equals(stB) || "BLOCKED".equals(stB) || "OFF_TRACK".equals(stB)) ? 0 : 1;
            if (pA != pB) return Integer.compare(pA, pB);
            return b.path("updatedAt").asText("").compareTo(a.path("updatedAt").asText(""));
        });
        ArrayNode alertsNode = result.putArray("alerts");
        alertList.forEach(alertsNode::add);
        return result.put("editor", editor);
    }

    ObjectNode approvals(Authentication auth) {
        var scope = access.scope(auth);
        var settings = currentSettings(scope.companyId());
        var documents = store.list(scope.companyId(), "employee");
        ObjectNode result = object().put("company", scope.company().getName()).put("hr", scope.hr());
        result.set("settings", settings);
        ArrayNode requests = result.putArray("requests");
        boolean editor = scope.hr();
        Map<Long, String> actorNames = new HashMap<>();
        for (Employee employee : access.staff(scope)) {
            if (!employee.isActive() || employee.getCompany() == null || employee.getCompany().getId() == null
                    || employee.getCompany().getId() != scope.companyId()) continue;
            var right = access.access(scope, employee);
            editor |= right.edit();
            // Own records stay in the employee view; the inbox never exposes own unpublished KPIs.
            if (!right.edit()) continue;
            var saved = documents.get(employee.getId().toString());
            if (saved == null) continue;
            for (var entry : saved.data().path("cycles").properties()) {
                JsonNode cycle = entry.getValue();
                String status = cycle.path("status").asText();
                JsonNode approved = latest(cycle.path("approved"));
                if (!"SUBMITTED".equals(status) && cycle.path("approvalEvents").isEmpty() && approved.isMissingNode()) continue;
                JsonNode period = entry.getKey().equals(settings.path("id").asText()) ? settings : cycle.path("settings");
                if (!period.isObject()) continue;
                long submitter = cycle.path("submittedBy").asLong(-1);
                String submittedRole = cycle.path("submittedRole").asText();
                String approver = "HR".equals(submittedRole)
                        ? right.manager() == null ? "Reporting manager unassigned" : name(right.manager())
                        : "MANAGER".equals(submittedRole) ? "HR / company administrator" : "Not assigned";
                ObjectNode row = identity(right).put("employeeId", employee.getId()).put("revision", saved.revision())
                        .put("cycleId", entry.getKey()).put("status", status).put("submittedRole", submittedRole)
                        .put("submittedBy", submitter).put("submittedByName", approvalActorName(submitter, actorNames))
                        .put("approver", approver).put("canApprove", entry.getKey().equals(settings.path("id").asText()) && canDecide(right, cycle));
                boolean proposed = cycle.has("draft") && Set.of("DRAFT", "SUBMITTED", "CHANGES_REQUESTED").contains(status);
                row.put("revisionPlan", !approved.isMissingNode() && proposed);
                if (!approved.isMissingNode()) row.put("activeVersion", approved.path("version").asInt());
                row.set("period", period.deepCopy());
                JsonNode plan = proposed || approved.isMissingNode() ? cycle.path("draft") : approved;
                if (plan.path("items").isArray()) row.set("items", plan.path("items").deepCopy());
                else row.putArray("items");
                row.put("custom", plan.path("custom").asBoolean());
                ArrayNode events = row.putArray("approvalEvents");
                for (JsonNode event : cycle.path("approvalEvents")) {
                    ObjectNode copy = event.deepCopy();
                    copy.put("actorName", approvalActorName(event.path("actor").asLong(-1), actorNames));
                    events.add(copy);
                    if ("SUBMITTED".equals(event.path("action").asText())) row.put("submittedAt", event.path("at").asText());
                }
                if ("SUBMITTED".equals(status)) row.put("decisionHint", submitter == scope.user()
                        ? "You submitted this plan. A different reviewer must approve it."
                        : canDecide(right, cycle) ? "Awaiting your decision" : "Awaiting " + approver);
                else row.put("decisionHint", "No pending approval for this KPI plan.");
                requests.add(row);
            }
        }
        require(editor);
        return result.put("editor", true);
    }

    private String approvalActorName(long userId, Map<Long, String> cache) {
        if (userId <= 0) return "Not recorded";
        return cache.computeIfAbsent(userId, id -> users.findById(id).map(user -> {
            String fullName = (Objects.toString(user.getFirstName(), "") + " " + Objects.toString(user.getLastName(), "")).strip();
            return fullName.isBlank() ? "User #" + id : fullName;
        }).orElse("User #" + id));
    }

    @Transactional
    ObjectNode assignManager(Authentication auth, long employeeId, Long managerId) {
        var scope = access.scope(auth);
        var right = access.record(scope, employeeId);
        if (!scope.hr()) throw new ResponseStatusException(HttpStatus.FORBIDDEN,
                "Only HR can update an employee’s reporting manager here.");
        reportingManagers.assign(right.employee(), managerId);
        Employee manager = right.employee().getReportingManager();
        ObjectNode result = object().put("manager", name(manager));
        if (manager != null) result.put("managerId", manager.getId());
        else result.putNull("managerId");
        return result;
    }

    ObjectNode record(Authentication auth, long employee, String requestedCycle) {
        var rights = access.record(access.scope(auth), employee);
        var saved = store.get(rights.scope().companyId(), "employee", Long.toString(employee));
        return view(rights, saved, requestedCycle);
    }

    @Transactional
    ObjectNode emailJobDescription(Authentication auth, long employeeId, String recipient, String note, String recipientName) {
        return emailJobDescription(auth, employeeId, recipient, note, recipientName, null);
    }

    @Transactional
    ObjectNode emailJobDescription(Authentication auth, long employeeId, String recipient, String note, String recipientName, Integer selectedVersion) {
        var scope = access.scope(auth);
        var right = access.record(scope, employeeId);
        require(right.edit() || right.own());
        var saved = store.get(scope.companyId(), "employee", Long.toString(employeeId));
        JsonNode version = publishedVersion(saved.data().path("jd"), selectedVersion);
        if (version.isMissingNode()) throw invalid("Publish a job description before emailing it.");
        Employee employee = right.employee();
        String employeeName = (recipientName != null && !recipientName.isBlank()) ? recipientName.strip()
                : (Objects.toString(employee.getFirstName(), "") + " " + Objects.toString(employee.getLastName(), "")).strip();
        String to = (recipient != null && !recipient.isBlank()) ? recipient : employee.getEmail();
        if (to == null || to.isBlank()) throw invalid("Enter at least one recipient email address.");
        String title = role(employee) == null ? "Job Description" : role(employee).name();
        return sendJobDescriptionEmail(scope, employee, employeeName, title,
                employee.getDepartment() == null ? "" : employee.getDepartment().getName(), version, to, note);
    }

    @Transactional
    ObjectNode emailMasterJobDescription(Authentication auth, String roleId, String recipient, String note, String recipientName) {
        return emailMasterJobDescription(auth, roleId, recipient, note, recipientName, null);
    }

    @Transactional
    ObjectNode emailMasterJobDescription(Authentication auth, String roleId, String recipient, String note, String recipientName, Integer selectedVersion) {
        var scope = access.scope(auth);
        require(scope.hr() || scope.selfAssign() || hasReports(scope));
        RoleOption option = roleOptions(scope).stream().filter(row -> row.id().equals(roleId)).findFirst()
                .orElseThrow(PerformanceAccess::denied);
        JsonNode version = publishedVersion(store.get(scope.companyId(), "library", roleId).data(), selectedVersion);
        if (version.isMissingNode()) throw invalid("Publish this master job description before emailing it.");
        String displayName = (recipientName != null && !recipientName.isBlank()) ? recipientName.strip() : "";
        return sendJobDescriptionEmail(scope, null, displayName, option.name(), option.department(), version, recipient, note);
    }

    com.example.demo.base.service.BrandedEmailLayout.OrgBranding branding(Authentication auth) {
        var scope = access.scope(auth);
        return emailService.brandingFor(scope.company());
    }

    ObjectNode masterJdDocument(Authentication auth, String roleId, Integer selectedVersion, boolean includeDraft) {
        var scope = access.scope(auth);
        require(scope.hr() || scope.selfAssign() || hasReports(scope));
        RoleOption option = roleOptions(scope).stream().filter(row -> row.id().equals(roleId)).findFirst()
                .orElseThrow(PerformanceAccess::denied);
        ObjectNode data = store.get(scope.companyId(), "library", roleId).data();
        ObjectNode result = object()
                .put("roleId", option.id())
                .put("roleName", option.name())
                .put("department", option.department())
                .put("company", scope.company().getName());
        if (includeDraft) {
            require(scope.hr());
            if (!data.path("draft").isObject()) throw invalid("No draft exists for this master job description.");
            result.put("draft", true).put("version", "Draft").put("publishedAt", "");
            result.set("fields", data.path("draft").deepCopy());
            return result;
        }
        JsonNode version = publishedVersion(data, selectedVersion);
        if (version.isMissingNode()) throw invalid("Publish this master job description before exporting it.");
        result.put("draft", false)
                .put("version", version.path("version").asInt(1))
                .put("publishedAt", version.path("at").asText(""));
        result.set("fields", version.path("fields").deepCopy());
        return result;
    }

    @Transactional
    ObjectNode assignMasterJobDescription(Authentication auth, String roleId, List<Long> employeeIds,
                                          boolean publish, boolean sendEmail, String note) {
        return assignMasterJobDescription(auth, roleId, employeeIds, publish, sendEmail, note, null);
    }

    @Transactional
    ObjectNode assignMasterJobDescription(Authentication auth, String roleId, List<Long> employeeIds,
                                          boolean publish, boolean sendEmail, String note, Integer selectedVersion) {
        var scope = access.scope(auth);
        require(scope.hr() || scope.selfAssign() || hasReports(scope));
        if (employeeIds == null || employeeIds.isEmpty()) {
            throw invalid("Select at least one employee to assign.");
        }
        RoleOption option = roleOptions(scope).stream().filter(row -> row.id().equals(roleId)).findFirst()
                .orElseThrow(PerformanceAccess::denied);
        JsonNode master = publishedVersion(store.get(scope.companyId(), "library", roleId).data(), selectedVersion);
        if (master.isMissingNode()) throw invalid("Publish this master job description before assigning it.");

        var settings = currentSettings(scope.companyId());
        String currentCycleId = settings.path("id").asText();
        ObjectNode assignmentKpis = publish ? PerformanceAssignmentKpis.blueprint(
                store.get(scope.companyId(), "kpi_template", roleId).data(), store.list(scope.companyId(), "employee"),
                roleId, master.path("version").asInt(), currentCycleId) : object();
        int assignedCount = 0;
        int kpiAssignedCount = 0;
        int publishedCount = 0;
        int emailedCount = 0;
        List<String> errors = new ArrayList<>();

        for (Long employeeId : employeeIds) {
            try {
                var right = access.record(scope, employeeId);
                require(right.edit());
                String key = Long.toString(employeeId);
                var stored = store.get(scope.companyId(), "employee", key);
                ObjectNode document = stored.data();
                ObjectNode jd = child(document, "jd");
                ObjectNode cycles = child(document, "cycles");
                ObjectNode cycle = child(cycles, currentCycleId);
                cycle.set("settings", settings.deepCopy());

                if (publish) {
                    ObjectNode assignFields = assignableJdFields(scope, master.path("fields"), right.employee(), false);
                    ObjectNode readyFields = hasReportingManagerId(assignFields)
                            ? publishableJd(scope, assignFields, employeeId)
                            : cleanJd(assignFields, true);
                    publishJd(jd, readyFields, scope.user());
                    ObjectNode version = (ObjectNode) latest(jd);
                    if (version != null) {
                        version.put("masterRole", roleId).put("masterVersion", master.path("version").asInt());
                    }
                    jd.put("masterRole", roleId).put("masterVersion", master.path("version").asInt());
                    notify(right.employee(), scope, "Job description published", "Your job description has been published and is ready to view.", employeeId);
                    publishedCount++;
                } else {
                    jd.set("draft", cleanJd(master.path("fields"), false));
                    jd.put("masterRole", roleId).put("masterVersion", master.path("version").asInt());
                }

                boolean kpisAssigned = publish && assignJdKpis(cycle, assignmentKpis, settings, scope.user());
                store.save(scope.companyId(), "employee", key, stored.revision(), document);
                if (kpisAssigned) {
                    kpiAssignedCount++;
                    notify(right.employee(), scope, "KPIs assigned", "Your KPIs have been assigned with your job description and are ready to view.", employeeId);
                }
                assignedCount++;

                try {
                    if (roleId.startsWith("position-")) {
                        long posId = Long.parseLong(roleId.substring("position-".length()));
                        positions.findById(posId).ifPresent(p -> {
                            right.employee().setJobPosition(p);
                            if (p.getDepartment() != null && right.employee().getDepartment() == null) {
                                right.employee().setDepartment(p.getDepartment());
                            }
                            employees.save(right.employee());
                        });
                    }
                } catch (Exception ex) {
                    log.warn("Could not set position on employee {}: {}", employeeId, ex.getMessage());
                }
                syncReportingManagerFromJd(right.employee(), master.path("fields"), scope.companyId());

                if (sendEmail && right.employee().getEmail() != null && !right.employee().getEmail().isBlank()) {
                    try {
                        sendJobDescriptionEmail(scope, right.employee(), name(right.employee()), option.name(),
                                right.employee().getDepartment() == null ? "" : right.employee().getDepartment().getName(),
                                master, right.employee().getEmail(), note);
                        emailedCount++;
                    } catch (Exception ex) {
                        log.warn("Could not email JD to {}: {}", right.employee().getEmail(), ex.getMessage());
                    }
                }
            } catch (Exception ex) {
                log.warn("Could not assign JD to employee {}: {}", employeeId, ex.getMessage());
                errors.add("Employee #" + employeeId + ": " + ex.getMessage());
            }
        }

        ObjectNode response = object()
                .put("assigned", assignedCount)
                .put("kpisAssigned", kpiAssignedCount)
                .put("published", publishedCount)
                .put("emailed", emailedCount)
                .put("roleName", option.name())
                .put("message", "Assigned " + option.name() + " to " + assignedCount + " employee(s)."
                        + (publish ? " Published successfully." : " Saved as draft.")
                        + (sendEmail ? " Emailed to " + emailedCount + " employee(s)." : ""));
        if (!errors.isEmpty()) {
            ArrayNode errorArray = response.putArray("errors");
            errors.forEach(errorArray::add);
        }
        return response;
    }

    private ObjectNode sendJobDescriptionEmail(PerformanceAccess.Scope scope, Employee employee, String employeeName,
                                               String title, String department, JsonNode version,
                                               String recipient, String note) {
        String to = recipient == null ? "" : recipient.strip();
        if (to.isBlank()) throw invalid("Enter at least one recipient email address.");
        String[] addresses = to.split("[,;\\s]+");
        List<String> validRecipients = new ArrayList<>();
        for (String addr : addresses) {
            String clean = addr.strip();
            if (clean.isEmpty()) continue;
            try {
                InternetAddress parsed = new InternetAddress(clean, true);
                parsed.validate();
                validRecipients.add(parsed.getAddress());
            } catch (Exception exception) {
                throw invalid("Invalid email address: " + clean);
            }
        }
        if (validRecipients.isEmpty()) throw invalid("Enter at least one valid recipient email address.");
        if (note != null && note.length() > 2000) throw invalid("The email note is limited to 2,000 characters.");

        String company = scope.company().getName();
        String subject = "Job Description – " + title + " – " + company;
        String html = PerformanceDocuments.jobDescriptionEmail(emailService.brandingFor(scope.company()), company, employeeName, title, department, version,
                note == null ? "" : note.strip());
        int sentCount = 0;
        List<String> failed = new ArrayList<>();
        for (String email : validRecipients) {
            boolean sent = emailService.sendEmail(scope.companyId(), email, subject, html, employee);
            if (sent) {
                sentCount++;
            } else {
                failed.add(email);
            }
        }
        if (sentCount == 0 && !emailService.hasActiveSmtpConfig(scope.companyId())) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,
                    "Company email settings are not configured or failed to deliver. Ask an administrator to configure SMTP.");
        }
        if (sentCount == 0) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,
                    "The JD email could not be delivered to " + String.join(", ", failed) + ". Please verify the email address and SMTP configuration.");
        }
        return object().put("version", version.path("version").asInt())
                .put("message", "Job description v" + version.path("version").asInt() + " emailed to " + String.join(", ", validRecipients) + ".");
    }

    private ObjectNode view(PerformanceAccess.RecordAccess right, PerformanceStore.Document saved, String requestedCycle) {
        ObjectNode settings = currentSettings(right.scope().companyId());
        String currentId = settings.path("id").asText();
        LocalDate sumToday = LocalDate.now(ZONE);
        LocalDate sumStart = date(settings, "start");
        int sumYear = sumStart != null ? sumStart.getYear() : sumToday.getYear();
        String sumFreq = settings.path("frequency").asText("QUARTERLY");
        List<ObjectNode> yearCycles = buildYearCycles(sumYear, sumFreq, settings, sumToday);
        boolean isAnnualRequest = "annual".equalsIgnoreCase(requestedCycle);
        String requested = (requestedCycle == null || isAnnualRequest) ? currentId : requestedCycle;
        JsonNode cycles = saved.data().path("cycles");
        JsonNode selected = cycles.path(requested);
        ObjectNode matchedYearCycle = yearCycles.stream()
                .filter(yc -> !yc.path("annual").asBoolean(false) && requested.equals(yc.path("id").asText()))
                .findFirst().orElse(null);
        if (!requested.equals(currentId) && selected.isMissingNode() && matchedYearCycle == null)
            throw invalid("This performance cycle is unavailable.");

        ObjectNode result = identity(right).put("revision", saved.revision())
                .put("currentCycle", requested.equals(currentId))
                .put("annualView", isAnnualRequest);
        ObjectNode viewSettings;
        if (requested.equals(currentId)) {
            viewSettings = settings.deepCopy();
        } else if (selected.path("settings").isObject()) {
            viewSettings = (ObjectNode) selected.path("settings").deepCopy();
        } else if (matchedYearCycle != null) {
            viewSettings = settings.deepCopy();
            String mEnd = matchedYearCycle.path("end").asText();
            viewSettings.put("id", requested)
                    .put("start", matchedYearCycle.path("start").asText())
                    .put("end", mEnd);
            try {
                LocalDate endDt = LocalDate.parse(mEnd);
                viewSettings.put("reviewDate", endDt.minusDays(3).toString())
                        .put("reviewEndDate", endDt.toString());
            } catch (DateTimeParseException ignored) {}
        } else {
            viewSettings = settings.deepCopy();
        }
        if (!viewSettings.has("showProgressPercentage")) {
            viewSettings.put("showProgressPercentage", settings.path("showProgressPercentage").asBoolean(true));
        }
        if (!viewSettings.path("progressStatuses").isArray() || viewSettings.path("progressStatuses").isEmpty()) {
            viewSettings.set("progressStatuses", settings.path("progressStatuses").deepCopy());
        }
        if (!viewSettings.has("reviewApprovalMode")) {
            viewSettings.put("reviewApprovalMode", settings.path("reviewApprovalMode").asText("OVERALL"));
        }
        if (!viewSettings.has("progressUpdateMode")) {
            viewSettings.put("progressUpdateMode", settings.path("progressUpdateMode").asText("EMPLOYEE_AND_MANAGER"));
        }
        if (!viewSettings.has("carryForwardUnresolvedKpis")) {
            viewSettings.put("carryForwardUnresolvedKpis", settings.path("carryForwardUnresolvedKpis").asBoolean(false));
        }
        if (!viewSettings.has("enableRatings")) {
            viewSettings.put("enableRatings", settings.path("enableRatings").asBoolean(true));
        }
        if (!viewSettings.has("employeeAcceptDays")) {
            viewSettings.put("employeeAcceptDays", settings.path("employeeAcceptDays").asInt(3));
        }
        if (!viewSettings.has("employeeAckDays")) {
            viewSettings.put("employeeAckDays", settings.path("employeeAckDays").asInt(3));
        }
        result.set("settings", ensureProgressSettings(viewSettings));
        ObjectNode jd = object();
        JsonNode storedJd = saved.data().path("jd");
        if (right.edit()) jd = storedJd.isObject() ? (ObjectNode) storedJd.deepCopy() : object();
        else if (storedJd.has("versions")) jd.set("versions", storedJd.path("versions"));
        result.set("jd", jd);

        ObjectNode cycle = selected.isObject() ? (ObjectNode) selected.deepCopy() : object();
        ArrayNode periods = result.putArray("cycles");
        Set<String> addedPeriodIds = new LinkedHashSet<>();
        for (ObjectNode yc : yearCycles) {
            if (yc.path("annual").asBoolean(false)) continue;
            String yId = yc.path("id").asText();
            addedPeriodIds.add(yId);
            if (yId.equals(currentId)) {
                periods.add(settings);
            } else if (cycles.path(yId).path("settings").isObject()) {
                periods.add(cycles.path(yId).path("settings"));
            } else {
                periods.add(object().put("id", yId).put("start", yc.path("start").asText())
                        .put("end", yc.path("end").asText()).put("frequency", sumFreq));
            }
        }
        cycles.properties().stream().filter(entry -> !addedPeriodIds.contains(entry.getKey()))
                .map(entry -> entry.getValue().path("settings")).forEach(periods::add);
        if (right.own()) {
            cycle.remove(List.of("draft", "approvalEvents", "submittedBy", "submittedRole", "changeComment", "lastEditedBy", "lastEditedRole"));
            if (!released(cycle.path("review"))) cycle.remove("review");
            if (!approved(cycle).isMissingNode()) cycle.put("status", "APPROVED");
        }
        JsonNode review = cycle.path("review");
        LocalDate nextProgressUpdate = monitoringDue(result.path("settings"), cycle);
        if (nextProgressUpdate != null) result.put("nextUpdate", nextProgressUpdate.toString());
        result.put("reviewOpen", !approved(cycle).isMissingNode() && !cycle.path("draft").isObject()
                && (!review.hasNonNull("status") || "DRAFT".equals(review.path("status").asText())));
        result.put("canDecide", requested.equals(currentId) && canDecide(right, cycle));
        result.put("canRelease", right.calibrate() && "SUBMITTED".equals(review.path("status").asText())
                && review.path("submittedBy").asLong(-1) != right.scope().user());
        result.set("cycle", cycle);
        ArrayNode annualSummary = result.putArray("annualSummary");
        for (ObjectNode yc : yearCycles) {
            if (yc.path("annual").asBoolean(false)) continue;
            String yId = yc.path("id").asText();
            JsonNode yCycle = cycles.path(yId);
            if (yCycle.isMissingNode() && yId.equals(currentId)) yCycle = selected;
            JsonNode yApproved = approved(yCycle);
            JsonNode yRev = yCycle.path("review");
            boolean yReleased = released(yRev);
            int kpiCount = yApproved.path("items").size();
            int pctSum = 0;
            if (kpiCount > 0) {
                int appVer = yApproved.path("version").asInt(-1);
                JsonNode progLog = yCycle.path("progress");
                for (JsonNode item : yApproved.path("items")) {
                    JsonNode lp = PerformancePdfExport.latestProgressForItem(progLog, item.path("id").asText(""), appVer);
                    if (lp != null) {
                        String st = lp.path("status").asText("NOT_STARTED");
                        JsonNode stCfg = findProgressStatus(settings, st);
                        boolean isComp = stCfg != null ? stCfg.path("isCompleted").asBoolean(false) : "COMPLETED".equals(st);
                        int pct = "NOT_STARTED".equals(st) ? 0
                                : (lp.hasNonNull("progressPercent") ? lp.path("progressPercent").asInt(0) : (isComp ? 100 : 0));
                        pctSum += pct;
                    }
                }
            }
            ObjectNode item = yc.deepCopy();
            item.put("kpiCount", kpiCount);
            item.put("avgPct", kpiCount > 0 ? Math.round((double) pctSum / kpiCount) : 0);
            item.put("reviewStatus", (!right.own() || yReleased) ? yRev.path("status").asText("NOT_STARTED") : "NOT_RELEASED");
            item.put("hasStoredCycle", !yCycle.isMissingNode() || yId.equals(currentId));
            if (yReleased) {
                int fr = yRev.path("finalRating").asInt(0);
                item.put("finalRating", fr);
                String rLabel = "";
                for (JsonNode sc : settings.path("scale")) {
                    if (sc.path("value").asInt(0) == fr) { rLabel = sc.path("label").asText(""); break; }
                }
                item.put("ratingLabel", rLabel);
                item.put("releasedAt", yRev.path("release").path("at").asText(""));
                item.put("managerSummary", yRev.path("summary").asText(yRev.path("calibrationReason").asText("")));
                String yOutcome = yRev.path("cycleOutcome").asText("");
                if (yOutcome.isBlank()) {
                    yOutcome = (fr == 1 || yRev.path("carryForwardKpiIds").size() > 0) ? "FAILED" : "COMPLETED";
                }
                item.put("cycleOutcome", yOutcome);
                item.put("carryForwardCount", yRev.path("carryForwardKpiIds").size());
            }
            annualSummary.add(item);
        }
        ArrayNode mgrs = result.putArray("managers");
        try {
            employees.findByCompanyIdAndIsActiveTrue(right.scope().companyId()).stream()
                    .filter(emp -> !emp.getId().equals(right.employee().getId()))
                    .sorted(Comparator.comparing(Employee::getFirstName, Comparator.nullsLast(String.CASE_INSENSITIVE_ORDER)))
                    .forEach(emp -> {
                        String fullName = Stream.of(emp.getFirstName(), emp.getLastName())
                                .filter(s -> s != null && !s.isBlank()).collect(Collectors.joining(" "));
                        String designation = emp.getJobPosition() != null ? emp.getJobPosition().getName() : "";
                        String department = emp.getDepartment() != null ? emp.getDepartment().getName() : "";
                        mgrs.add(object()
                                .put("id", emp.getId())
                                .put("name", fullName)
                                .put("designation", designation)
                                .put("department", department));
                    });
        } catch (Exception ignored) {}
        return result;
    }

    @Transactional
    ObjectNode act(Authentication auth, long employeeId, String action, long revision, JsonNode payload) {
        var right = access.record(access.scope(auth), employeeId);
        var scope = right.scope();
        String key = Long.toString(employeeId);
        var stored = store.get(scope.companyId(), "employee", key);
        if (revision != stored.revision()) throw PerformanceStore.conflict();
        ObjectNode document = stored.data();
        var settings = currentSettings(scope.companyId());
        String current = settings.path("id").asText();
        String requested = text(payload, "cycleId", 80, false);
        if (requested.isEmpty()) requested = current;
        boolean currentCycle = current.equals(requested);
        ObjectNode cycles = child(document, "cycles");
        if (!currentCycle && !cycles.has(requested)) throw invalid("This performance cycle is unavailable.");
        ObjectNode jd = child(document, "jd");
        ObjectNode cycle = child(cycles, requested);
        if (currentCycle) cycle.set("settings", settings.deepCopy());

        if (!right.employee().isActive() && !action.endsWith("acknowledge"))
            throw invalid("This inactive employee’s record is kept for reference.");
        switch (action) {
            case "jd-save" -> {
                require(right.edit());
                jd.set("draft", cleanJd(payload, false));
            }
            case "jd-discard" -> {
                require(right.edit());
                if (latest(jd).isMissingNode() || !jd.path("draft").isObject())
                    throw invalid("There is no saved JD revision to discard.");
                // Discard only the working copy. Active versions, assignments and
                // acknowledgements are deliberately left untouched.
                jd.remove("draft");
            }
            case "jd-assign" -> {
                require(right.edit());
                String role = text(payload, "roleId", 80, true);
                RoleOption option = roleOptions(scope).stream().filter(item -> item.id().equals(role)).findFirst()
                        .orElseThrow(PerformanceAccess::denied);
                Integer requestedVersion = null;
                if (payload.has("masterVersion")) {
                    if (!payload.path("masterVersion").isIntegralNumber() || !payload.path("masterVersion").canConvertToInt())
                        throw invalid("Select a valid published JD version.");
                    requestedVersion = payload.path("masterVersion").asInt();
                }
                JsonNode master = publishedVersion(store.get(scope.companyId(), "library", role).data(), requestedVersion);
                if (master.isMissingNode()) throw invalid("Publish this master job description before assigning it.");
                if (requestedVersion != null || payload.has("expectedMasterVersion")) {
                    if (payload.has("expectedMasterVersion") && payload.path("expectedMasterVersion").asInt() != master.path("version").asInt())
                        throw PerformanceStore.conflict();
                    RoleOption employeeRole = role(right.employee());
                    if (employeeRole == null || !employeeRole.id().equals(role))
                        throw invalid("This employee no longer has the selected job position. Refresh assignments.");
                    if (jd.has("draft") && !payload.path("replaceDraft").asBoolean(false))
                        throw invalid("An employee JD draft already exists. Confirm replacement before assigning.");
                }
                boolean publish = payload.path("publish").asBoolean(true);
                boolean preserveProfile = payload.path("preserveProfile").asBoolean(false);
                if (publish) {
                    ObjectNode assignFields = assignableJdFields(scope, master.path("fields"), right.employee(), preserveProfile);
                    ObjectNode readyFields = hasReportingManagerId(assignFields)
                            ? publishableJd(scope, assignFields, employeeId)
                            : cleanJd(assignFields, true);
                    publishJd(jd, readyFields, scope.user());
                    ObjectNode version = (ObjectNode) latest(jd);
                    if (version != null) {
                        version.put("masterRole", role).put("masterVersion", master.path("version").asInt());
                    }
                    jd.put("masterRole", role).put("masterVersion", master.path("version").asInt());
                    notify(right.employee(), scope, "Job description published", "Your job description has been published and is ready to view.", employeeId);
                } else {
                    jd.set("draft", cleanJd(master.path("fields"), false));
                    jd.put("masterRole", role).put("masterVersion", master.path("version").asInt());
                }
                if (!payload.path("preserveProfile").asBoolean(false) && role.startsWith("position-")) {
                    try {
                        long posId = Long.parseLong(role.substring("position-".length()));
                        positions.findById(posId).ifPresent(p -> {
                            right.employee().setJobPosition(p);
                            if (p.getDepartment() != null && right.employee().getDepartment() == null) {
                                right.employee().setDepartment(p.getDepartment());
                            }
                            employees.save(right.employee());
                        });
                    } catch (Exception ex) {
                        log.warn("Could not set position on employee {}: {}", employeeId, ex.getMessage());
                    }
                }
                if (!payload.path("preserveProfile").asBoolean(false))
                    syncReportingManagerFromJd(right.employee(), master.path("fields"), scope.companyId());

                if (payload.path("sendEmail").asBoolean(false) && right.employee().getEmail() != null && !right.employee().getEmail().isBlank()) {
                    try {
                        sendJobDescriptionEmail(scope, right.employee(), name(right.employee()), option.name(),
                                right.employee().getDepartment() == null ? "" : right.employee().getDepartment().getName(),
                                master, right.employee().getEmail(), payload.path("note").asText(""));
                    } catch (Exception ex) {
                        log.warn("Could not email JD during assignment to {}: {}", right.employee().getEmail(), ex.getMessage());
                    }
                }
            }
            case "jd-publish" -> {
                require(right.edit());
                var fields = publishableJd(scope, payload, employeeId);
                publishJd(jd, fields, scope.user());
                ObjectNode version = (ObjectNode) latest(jd);
                if (jd.has("masterRole")) {
                    version.set("masterRole", jd.path("masterRole"));
                    version.set("masterVersion", jd.path("masterVersion"));
                }
                syncReportingManagerFromJd(right.employee(), fields, scope.companyId());
                notify(right.employee(), scope, "Job description published", "Your job description has been published and is ready to view.", employeeId);
            }
            case "jd-acknowledge" -> {
                require(right.own());
                acknowledge(version(jd, payload), scope.user(), "");
            }
            case "kpi-save", "kpi-submit", "kpi-amend" -> {
                require(right.edit());
                boolean publish = !"kpi-save".equals(action);
                JsonNode active = approved(cycle);
                if ("kpi-amend".equals(action) && active.isMissingNode())
                    throw invalid("Only the current active KPI set can be revised.");
                if (!currentCycle || cycle.path("review").has("status"))
                    throw invalid("This KPI set is no longer editable.");
                if (latest(jd).isMissingNode()) throw invalid("Publish the employee job description first.");
                boolean custom = payload.path("custom").asBoolean();
                ObjectNode draft = object().put("custom", custom);
                JsonNode priorItems = cycle.has("draft") ? cycle.path("draft").path("items") : active.path("items");
                draft.set("items", items(payload, custom, publish, priorItems));
                scheduleKpis((ArrayNode) draft.path("items"), settings, active, publish);
                if (!active.isMissingNode()) draft.put("baseVersion", active.path("version").asInt());
                if (publish) {
                    String role = right.manages() ? "MANAGER" : "HR";
                    publishKpis(cycle, (ObjectNode) draft.deepCopy(), scope.user());
                    cycle.remove(List.of("draft", "changeComment", "submittedBy", "submittedRole"));
                    cycle.put("status", "APPROVED");
                    int newVersion = approved(cycle).path("version").asInt(1);
                    array(cycle, "approvalEvents").add(event(scope.user())
                            .put("action", "APPROVED")
                            .put("role", role)
                            .put("version", newVersion));
                    notify(right.employee(), scope, "KPIs assigned",
                            "Your KPIs for this cycle are now live and ready to view.", employeeId);
                } else {
                    cycle.set("draft", draft);
                    if (active.isMissingNode()) cycle.put("status", "DRAFT");
                }
            }
            case "kpi-approve", "kpi-request-changes" -> {
                if (!currentCycle) throw invalid("Historical KPI cycles cannot be changed.");
                require(canDecide(right, cycle));
                boolean approve = "kpi-approve".equals(action);
                var approval = event(scope.user()).put("action", approve ? "APPROVED" : "CHANGES_REQUESTED");
                if (approve) {
                    if (cycle.path("draft").path("baseVersion").asInt(0) != approved(cycle).path("version").asInt(0))
                        throw PerformanceStore.conflict();
                    scheduleKpis((ArrayNode) cycle.path("draft").path("items"), settings, approved(cycle), true);
                    publishKpis(cycle, (ObjectNode) cycle.path("draft").deepCopy(), scope.user());
                    approval.put("version", approved(cycle).path("version").asInt());
                    cycle.remove(List.of("draft", "changeComment"));
                    cycle.put("status", "APPROVED");
                    notify(right.employee(), scope, "KPIs approved", "Review and acknowledge your approved KPIs.", employeeId);
                } else {
                    String comment = text(payload, "comment", 3000, true);
                    approval.put("comment", comment);
                    cycle.put("status", "CHANGES_REQUESTED").put("changeComment", comment);
                    notifyUser(cycle.path("submittedBy").asLong(), scope, "KPI changes requested", name(right.employee()) + "’s KPI draft needs changes.", employeeId);
                }
                array(cycle, "approvalEvents").add(approval);
            }
            case "kpi-acknowledge" -> {
                require(right.own());
                acknowledge(version(child(cycle, "approved"), payload), scope.user(), "");
            }
            case "kpi-discard" -> {
                require(right.edit());
                if (!currentCycle || approved(cycle).isMissingNode() || !cycle.has("draft")
                        || "SUBMITTED".equals(cycle.path("status").asText()) || cycle.path("review").has("status"))
                    throw invalid("Only an unsubmitted revision draft can be discarded.");
                cycle.remove(List.of("draft", "changeComment", "submittedBy", "submittedRole"));
                cycle.put("status", "APPROVED");
                array(cycle, "approvalEvents").add(event(scope.user()).put("action", "REVISION_DISCARDED"));
            }
            case "progress" -> {
                require(right.manages() || right.own());
                if (!currentCycle || released(cycle.path("review"))) throw invalid("This cycle is closed for progress updates.");
                JsonNode currentApproved = approved(cycle);
                if (currentApproved.isMissingNode()) throw invalid("Create and assign KPIs before posting progress updates.");
                boolean byEmployee = right.own() && !right.manages();
                String progMode = settings.path("progressUpdateMode").asText("EMPLOYEE_AND_MANAGER");
                if (byEmployee && !right.edit() && "MANAGER_ONLY".equalsIgnoreCase(progMode)) {
                    throw invalid("Only your reporting manager can update KPI progress for this company.");
                }
                String actorRole = byEmployee ? "EMPLOYEE" : "MANAGER";
                String actorName = byEmployee ? name(right.employee()) : name(right.manager());
                ObjectNode posted = addProgress(cycle, payload, scope.user(), actorRole, actorName, settings);
                String statusCode = posted.path("status").asText("");
                String statusLabel = posted.path("statusLabel").asText(progressStatusLabel(settings, statusCode));
                boolean isCompleted = posted.path("isCompleted").asBoolean("COMPLETED".equals(statusCode));
                boolean isAlert = posted.path("isAlert").asBoolean("BLOCKED".equals(statusCode) || "AT_RISK".equals(statusCode) || "OFF_TRACK".equals(statusCode));
                String kpiTitle = posted.path("kpiTitle").asText("");
                String note = posted.path("comment").asText("");
                String pctSuffix = posted.hasNonNull("progressPercent") ? " (" + posted.path("progressPercent").asInt() + "%)" : "";
                String snippet = note.length() > 140 ? note.substring(0, 140) + "…" : note;
                if (byEmployee) {
                    String title = isAlert ? "KPI attention needed: " + statusLabel
                            : isCompleted ? "KPI marked " + statusLabel
                            : "KPI progress updated";
                    String msg = name(right.employee()) + " updated"
                            + (kpiTitle.isBlank() ? " a KPI" : " \"" + kpiTitle + "\"")
                            + " to " + statusLabel + pctSuffix
                            + (snippet.isBlank() ? "." : " — " + snippet);
                    notify(right.manager(), scope, title, msg, employeeId);
                    if (isAlert) {
                        sendPerformanceAlertEmail(scope.companyId(), right.manager(),
                                "Action needed: KPI " + statusLabel + " — " + name(right.employee()),
                                "KPI Status: " + statusLabel,
                                name(right.employee()) + " flagged a KPI as <strong>" + statusLabel + pctSuffix + "</strong>.",
                                kpiTitle, note, employeeId);
                    }
                } else {
                    String msg = (actorName.isBlank() ? "Your reporting manager" : actorName)
                            + " updated" + (kpiTitle.isBlank() ? " your KPI" : " \"" + kpiTitle + "\"")
                            + " to " + statusLabel + pctSuffix
                            + (snippet.isBlank() ? "." : " — " + snippet);
                    notify(right.employee(), scope, "KPI progress updated", msg, employeeId);
                }
            }
            case "review-save", "review-submit" -> {
                require(right.manages());
                boolean submit = "review-submit".equals(action);
                saveReview(cycle, payload, currentCycle ? settings : cycle.path("settings"), scope.user(), submit);
                if (submit) notifyHr(scope, "Performance review ready for HR",
                        name(right.employee()) + "’s formal review is ready for calibration.", employeeId);
            }
            case "review-kpi-decide" -> {
                require(right.calibrate());
                ObjectNode review = child(cycle, "review");
                if (!"SUBMITTED".equals(review.path("status").asText()) || review.path("submittedBy").asLong(-1) == scope.user())
                    throw invalid("A different HR reviewer must decide submitted KPIs.");
                String kpiId = text(payload, "kpiId", 80, true);
                String decision = text(payload, "decision", 30, true).toUpperCase(Locale.ROOT);
                boolean cfAllowed = (currentCycle ? settings : cycle.path("settings")).path("carryForwardUnresolvedKpis").asBoolean(false);
                if (!"APPROVED".equals(decision) && !"CHANGES_REQUESTED".equals(decision)
                        && !(cfAllowed && "NOT_RESOLVED".equals(decision)))
                    throw invalid("Select Approved or Request changes.");
                String note = text(payload, "note", 1000, "CHANGES_REQUESTED".equals(decision));
                ObjectNode decisions = child(review, "kpiDecisions");
                ObjectNode entry = event(scope.user()).put("decision", decision).put("note", note);
                decisions.set(kpiId, entry);
            }
            case "review-return" -> {
                require(right.calibrate());
                ObjectNode review = child(cycle, "review");
                if (!"SUBMITTED".equals(review.path("status").asText()) || review.path("submittedBy").asLong(-1) == scope.user())
                    throw invalid("A different HR reviewer must return the submitted review.");
                review.put("status", "DRAFT");
                review.set("returned", event(scope.user()).put("note", text(payload, "note", 1000, false)));
                notify(right.manager(), scope, "Performance review returned for updates",
                        name(right.employee()) + "’s review was returned by HR for KPI adjustments.", employeeId);
            }
            case "review-release" -> {
                require(right.calibrate());
                ObjectNode review = child(cycle, "review");
                if (!"SUBMITTED".equals(review.path("status").asText()) || review.path("submittedBy").asLong(-1) == scope.user())
                    throw invalid("A different HR reviewer must finalise the submitted review.");
                JsonNode cycleSettings = currentCycle ? settings : cycle.path("settings");
                String approvalMode = cycleSettings.path("reviewApprovalMode").asText("OVERALL");
                boolean carryForwardEnabled = cycleSettings.path("carryForwardUnresolvedKpis").asBoolean(false);
                JsonNode snapItems = review.path("snapshot").path("items");
                if (!snapItems.isArray() || snapItems.isEmpty()) snapItems = approved(cycle).path("items");
                JsonNode decisions = review.path("kpiDecisions");
                Set<String> carryForwardIds = new LinkedHashSet<>();
                if (carryForwardEnabled && payload.path("carryForwardKpiIds").isArray()) {
                    for (JsonNode cid : payload.path("carryForwardKpiIds")) {
                        String idStr = cid.asText("").trim();
                        if (!idStr.isEmpty()) carryForwardIds.add(idStr);
                    }
                }
                if (carryForwardEnabled) {
                    for (JsonNode item : snapItems) {
                        String id = item.path("id").asText();
                        if ("NOT_RESOLVED".equals(decisions.path(id).path("decision").asText())) {
                            carryForwardIds.add(id);
                        }
                    }
                }
                if ("INDIVIDUAL".equalsIgnoreCase(approvalMode)) {
                    for (JsonNode item : snapItems) {
                        String id = item.path("id").asText();
                        String dec = decisions.path(id).path("decision").asText();
                        if (!"APPROVED".equals(dec) && !(carryForwardEnabled && ("NOT_RESOLVED".equals(dec) || carryForwardIds.contains(id)))) {
                            throw invalid("Approve each individual KPI before releasing the final review.");
                        }
                    }
                }
                boolean ratingsEnabled = cycleSettings.path("enableRatings").asBoolean(true);
                int finalRating = rating(payload, "finalRating", ratingsEnabled);
                int recommendation = review.path("recommendation").asInt();
                String requestedOutcome = text(payload, "cycleOutcome", 20, false).toUpperCase(Locale.ROOT);
                String cycleOutcome = ("FAILED".equals(requestedOutcome) || "COMPLETED".equals(requestedOutcome))
                        ? requestedOutcome
                        : ((!carryForwardIds.isEmpty() || finalRating == 1) ? "FAILED" : "COMPLETED");
                review.put("status", "RELEASED").put("finalRating", finalRating)
                        .put("cycleOutcome", cycleOutcome)
                        .put("calibrationReason", text(payload, "reason", 3000, ratingsEnabled && recommendation > 0 && recommendation != finalRating));
                if (!carryForwardIds.isEmpty()) {
                    ArrayNode cfArr = review.putArray("carryForwardKpiIds");
                    carryForwardIds.forEach(cfArr::add);
                }
                review.set("release", event(scope.user()));
                if (carryForwardEnabled && !carryForwardIds.isEmpty()
                        && !"ANNUAL".equalsIgnoreCase(cycleSettings.path("frequency").asText("QUARTERLY"))) {
                    carryForwardKpisToNextCycle(cycles, requested, cycleSettings, snapItems, review.path("snapshot").path("custom").asBoolean(false), carryForwardIds, scope.user());
                    if (right.manager() != null) {
                        notify(right.manager(), scope, "Not completed KPIs carried forward",
                                carryForwardIds.size() + " not completed KPI(s) for " + name(right.employee()) + " were carried forward and opened in the next cycle.", employeeId);
                    }
                    notify(right.employee(), scope, "Next cycle KPIs opened (carried forward)",
                            carryForwardIds.size() + " not completed KPI(s) from your previous review have been opened in the next cycle. Please review and accept them.", employeeId);
                }
                notify(right.employee(), scope, "Performance review available", "Read your final review and acknowledge the discussion.", employeeId);
            }
            case "review-acknowledge" -> {
                require(right.own());
                ObjectNode review = child(cycle, "review");
                if (!released(review)) throw invalid("Wait for HR to release the review.");
                acknowledge(review, scope.user(), text(payload, "comment", 3000, false));
            }
            default -> throw new ResponseStatusException(HttpStatus.NOT_FOUND);
        }
        if (currentCycle && ("jd-publish".equals(action)
                || ("jd-assign".equals(action) && payload.path("publish").asBoolean(true)))) {
            JsonNode publishedJd = latest(jd);
            String assignedRole = publishedJd.path("masterRole").asText(jd.path("masterRole").asText());
            int assignedVersion = publishedJd.path("masterVersion").asInt(jd.path("masterVersion").asInt());
            if (!assignedRole.isBlank()) {
                ObjectNode blueprint = PerformanceAssignmentKpis.blueprint(
                        store.get(scope.companyId(), "kpi_template", assignedRole).data(),
                        store.list(scope.companyId(), "employee"), assignedRole, assignedVersion, requested);
                if (assignJdKpis(cycle, blueprint, settings, scope.user()))
                    notify(right.employee(), scope, "KPIs assigned", "Your KPIs have been assigned with your job description and are ready to view.", employeeId);
            }
        }
        if (cycle.size() == 1) cycles.remove(requested);
        return view(right, store.save(scope.companyId(), "employee", key, revision, document), requested);
    }

    private static boolean assignJdKpis(ObjectNode cycle, JsonNode blueprint, JsonNode settings, long actor) {
        ObjectNode content = PerformanceAssignmentKpis.content(blueprint, cycle, settings);
        if (content == null) return false;
        publishKpis(cycle, content, actor);
        cycle.put("status", "APPROVED");
        array(cycle, "approvalEvents").add(event(actor).put("action", "APPROVED")
                .put("source", "JD_ASSIGNMENT").put("version", approved(cycle).path("version").asInt()));
        return true;
    }

    private static ObjectNode version(ObjectNode track, JsonNode payload) {
        if (!(latest(track) instanceof ObjectNode v) || v.path("version").asInt() != payload.path("version").asInt(-1))
            throw invalid("Open the latest published version before acknowledging it.");
        return v;
    }

    private static boolean canDecide(PerformanceAccess.RecordAccess right, JsonNode cycle) {
        if (!cycle.path("draft").isObject() || cycle.path("review").has("status")
                || !"SUBMITTED".equals(cycle.path("status").asText()) || right.scope().user() == cycle.path("submittedBy").asLong(-1))
            return false;
        return switch (cycle.path("submittedRole").asText()) {
            case "HR" -> right.manages();
            case "MANAGER" -> right.calibrate();
            default -> false;
        };
    }

    private static void publishKpis(ObjectNode cycle, ObjectNode content, long actor) {
        ObjectNode track = child(cycle, "approved");
        ArrayNode history = array(track, "versions");
        ObjectNode version = event(actor).put("version", history.size() + 1);
        version.set("items", content.path("items").deepCopy());
        version.put("custom", content.path("custom").asBoolean());
        ArrayNode changes = version.putArray("deadlineChanges");
        for (JsonNode item : content.path("items")) {
            if (item.has("previousDeadline")) changes.addObject().put("id", item.path("id").asText())
                    .put("description", item.path("description").asText())
                    .put("from", item.path("previousDeadline").asText()).put("to", item.path("deadline").asText())
                    .put("reason", item.path("extensionReason").asText());
        }
        history.add(version);
    }

    private static void saveReview(ObjectNode cycle, JsonNode payload, JsonNode settings, long actor, boolean submit) {
        if (cycle.has("draft")) throw invalid("Approve or discard the proposed KPI revision before starting the formal review.");
        if (approved(cycle).isMissingNode()) throw invalid("Approve the KPI set before reviewing it.");
        ObjectNode review = child(cycle, "review");
        if (review.has("status") && !"DRAFT".equals(review.path("status").asText())) throw invalid("This review is already submitted.");
        if (!review.has("snapshot")) {
            review.set("snapshot", approved(cycle).deepCopy());
            review.set("scale", settings.path("scale").deepCopy());
            review.set("created", event(actor));
        }
        JsonNode snapshot = review.path("snapshot");
        boolean ratingsEnabled = settings.path("enableRatings").asBoolean(true);
        ObjectNode results = ratings(payload.path("ratings"), snapshot, submit && ratingsEnabled);
        review.set("ratings", results);
        BigDecimal calculated = score(snapshot.path("items"), results, snapshot.path("custom").asBoolean());
        if (calculated != null) review.put("score", calculated); else review.remove("score");
        int recommendation = rating(payload, "recommendation", false);
        if (recommendation > 0) review.put("recommendation", recommendation); else review.remove("recommendation");
        review.put("status", submit ? "SUBMITTED" : "DRAFT");
        if (submit) {
            review.put("submittedBy", actor);
            review.set("submission", event(actor));
        }
    }

    private static int rating(JsonNode body, String key, boolean required) {
        JsonNode value = body.path(key);
        if (!required && (value.isMissingNode() || value.isNull())) return 0;
        if (!value.isIntegralNumber() || value.intValue() < 1 || value.intValue() > 3)
            throw invalid("Select a rating from 1 to 3.");
        return value.intValue();
    }

    ObjectNode library(Authentication auth) {
        var scope = access.scope(auth);
        var options = roleOptions(scope);
        if (options.isEmpty() && !scope.hr() && !hasReports(scope)) throw PerformanceAccess.denied();
        var templates = store.list(scope.companyId(), "library");
        ObjectNode result = object();
        ArrayNode entries = result.putArray("roles");
        for (RoleOption option : options) {
            ObjectNode row = object().put("id", option.id()).put("name", option.name())
                    .put("department", option.department()).put("kind", option.kind());
            var saved = templates.get(option.id());
            row.put("revision", saved == null ? 0 : saved.revision());
            if (saved != null) {
                // Real manager sessions, not just UI previews, must receive published content only.
                ObjectNode visible = scope.hr() ? saved.data() : object();
                if (!scope.hr() && saved.data().path("versions").isArray())
                    visible.set("versions", saved.data().path("versions").deepCopy());
                row.set("document", visible);
            }
            entries.add(row);
        }
        ArrayNode depts = result.putArray("departments");
        try {
            departments.findByCompanyIdAndIsActiveTrue(scope.companyId()).forEach(d ->
                    depts.add(object().put("id", d.getId()).put("name", d.getName())));
        } catch (Exception ignored) {}
        ArrayNode mgrs = result.putArray("managers");
        try {
            employees.findByCompanyIdAndIsActiveTrue(scope.companyId()).stream()
                    .sorted(Comparator.comparing(Employee::getFirstName, Comparator.nullsLast(String.CASE_INSENSITIVE_ORDER)))
                    .forEach(emp -> {
                        String fullName = Stream.of(emp.getFirstName(), emp.getLastName())
                                .filter(s -> s != null && !s.isBlank()).collect(Collectors.joining(" "));
                        String designation = emp.getJobPosition() != null ? emp.getJobPosition().getName() : "";
                        String department = emp.getDepartment() != null ? emp.getDepartment().getName() : "";
                        mgrs.add(object()
                                .put("id", emp.getId())
                                .put("name", fullName)
                                .put("designation", designation)
                                .put("department", department));
                    });
        } catch (Exception ignored) {}
        return result;
    }

    @Transactional
    ObjectNode createRoleAndJobDescription(Authentication auth, JsonNode payload) {
        var scope = access.scope(auth);
        require(scope.hr());
        ObjectNode fields = payload.path("publish").asBoolean(false)
                ? publishableJd(scope, payload.path("fields")) : cleanJd(payload.path("fields"), false);
        if (fields.path("documentText").asText().isBlank() && JD_FIELDS.stream().noneMatch(key -> !fields.path(key).asText().isBlank()))
            throw invalid("Enter job description content before saving.");
        String title = text(payload, "title", 180, true).replaceAll("\\s+", " ");
        companies.lockForPerformanceSetup(scope.companyId()).orElseThrow(() -> invalid("Select an active company."));
        Long departmentId = payload.hasNonNull("departmentId") && !payload.path("departmentId").asText().isBlank()
                ? payload.path("departmentId").asLong() : null;
        Department dept = null;
        if (departmentId != null) {
            dept = departments.findById(departmentId).orElseThrow(() -> invalid("Select a valid department."));
            if (!Objects.equals(scope.companyId(), dept.getCompany().getId()) || !dept.isActive())
                throw invalid("Select an active department in the selected company.");
        } else {
            String name = text(payload, "departmentName", 180, true).replaceAll("\\s+", " ");
            var matches = departments.findByCompanyId(scope.companyId()).stream()
                    .filter(d -> sameSetupName(d.getName(), name)).toList();
            if (matches.size() > 1) throw invalid("Multiple departments have this name. Select an existing department.");
            if (!matches.isEmpty()) {
                dept = matches.getFirst();
                if (!dept.isActive()) throw invalid("This department is inactive. Contact HR to reactivate it.");
            } else {
                dept = new Department();dept.setName(name);dept.setCompany(scope.company());dept.setActive(true);
                dept = departments.save(dept);
            }
        }
        JobPosition position;
        if (payload.hasNonNull("positionId")) {
            position = positions.findById(payload.path("positionId").asLong()).orElseThrow(() -> invalid("Select a valid job position."));
            if (!Objects.equals(scope.companyId(), position.getCompany().getId()) || !position.isActive()
                    || !dept.getId().equals(position.getDepartment().getId()) || !sameSetupName(position.getName(), title))
                throw invalid("The selected position must belong to this company and department. Choose or enter a different position instead.");
        } else {
            final Long deptId = dept.getId();
            var matches = positions.findByCompanyId(scope.companyId()).stream()
                    .filter(p -> sameSetupName(p.getName(), title) && deptId.equals(p.getDepartment().getId())).toList();
            if (matches.size() > 1) throw invalid("Multiple positions have this name in the department. Select an existing position.");
            if (!matches.isEmpty()) {
                position = matches.getFirst();
                if (!position.isActive()) throw invalid("This job position is inactive. Contact HR to reactivate it.");
            } else {
                position = new JobPosition();position.setName(title);position.setDepartment(dept);
                position.setCompany(scope.company());position.setActive(true);position = positions.save(position);
            }
        }
        String roleKey = "position-" + position.getId();
        var existing = store.get(scope.companyId(), "library", roleKey);
        long revision = payload.path("revision").asLong(0);
        if (revision != existing.revision()) throw PerformanceStore.conflict();
        ObjectNode document = existing.data();
        if (payload.path("publish").asBoolean(false)) publishJd(document, fields, scope.user());
        else document.set("draft", fields);
        store.save(scope.companyId(), "library", roleKey, revision, document);
        ObjectNode res = library(auth);
        res.put("createdRoleId", roleKey);
        return res;
    }

    private ObjectNode assignableJdFields(PerformanceAccess.Scope scope, JsonNode masterFields,
                                          Employee employee, boolean preserveProfile) {
        ObjectNode fields = masterFields != null && masterFields.isObject()
                ? (ObjectNode) masterFields.deepCopy()
                : object();
        if (employee != null && employee.getReportingManager() != null) {
            Employee empManager = employee.getReportingManager();
            boolean activeInCompany = empManager.isActive()
                    && empManager.getCompany() != null
                    && Long.valueOf(scope.companyId()).equals(empManager.getCompany().getId())
                    && !empManager.getId().equals(employee.getId());
            JsonNode masterMgr = fields.path("reportingManagerId");
            boolean missingOrSelf = !masterMgr.isIntegralNumber()
                    || !masterMgr.canConvertToLong()
                    || masterMgr.asLong() <= 0
                    || masterMgr.asLong() == employee.getId().longValue();
            if (activeInCompany && (preserveProfile || missingOrSelf)) {
                fields.put("reportingManagerId", empManager.getId());
                fields.put("reportingTo", name(empManager));
            } else if (masterMgr.isIntegralNumber() && masterMgr.canConvertToLong()
                    && masterMgr.asLong() == employee.getId().longValue()) {
                fields.remove("reportingManagerId");
                fields.put("reportingTo", "Self");
            }
        } else if (employee != null) {
            JsonNode masterMgr = fields.path("reportingManagerId");
            if (masterMgr.isIntegralNumber() && masterMgr.canConvertToLong()
                    && masterMgr.asLong() == employee.getId().longValue()) {
                fields.remove("reportingManagerId");
                fields.put("reportingTo", "Self");
            }
        }
        return fields;
    }

    private static boolean hasReportingManagerId(JsonNode fields) {
        JsonNode selected = fields != null ? fields.path("reportingManagerId") : null;
        return selected != null && selected.isIntegralNumber() && selected.canConvertToLong() && selected.asLong() > 0;
    }

    private ObjectNode publishableJd(PerformanceAccess.Scope scope, JsonNode input) {
        return publishableJd(scope, input, null);
    }

    private ObjectNode publishableJd(PerformanceAccess.Scope scope, JsonNode input, Long employeeId) {
        boolean selfAssigningOwn = employeeId != null
                && ((scope.selfAssign() && scope.self() != null && scope.self().getId().equals(employeeId)) || scope.hr());
        JsonNode selected = input.path("reportingManagerId");
        boolean missingMgr = !selected.isIntegralNumber() || !selected.canConvertToLong() || selected.asLong() <= 0;
        boolean selfMgr = !missingMgr && employeeId != null && selected.asLong() == employeeId.longValue();
        if (missingMgr || selfMgr) {
            if (selfAssigningOwn) {
                ObjectNode fields = input.deepCopy();
                fields.remove("reportingManagerId");
                if (fields.path("reportingTo").asText("").isBlank()) fields.put("reportingTo", "Self");
                return cleanJd(fields, true);
            }
            if (missingMgr) throw invalid("Select a reporting manager before publishing the job description.");
            throw invalid("An employee cannot be their own reporting manager.");
        }
        Employee manager = employees.findById(selected.asLong())
                .filter(row -> row.isActive() && row.getCompany() != null
                        && Long.valueOf(scope.companyId()).equals(row.getCompany().getId()))
                .orElseThrow(() -> invalid("Select an active reporting manager from the selected company before publishing."));
        ObjectNode fields = input.deepCopy();
        fields.put("reportingTo", name(manager));
        return cleanJd(fields, true);
    }

    private static boolean sameSetupName(String left, String right) {
        return left != null && right != null && left.strip().replaceAll("\\s+", " ")
                .equalsIgnoreCase(right.strip().replaceAll("\\s+", " "));
    }

    @Transactional
    ObjectNode updateLibrary(Authentication auth, String role, long revision, boolean publish, JsonNode fields) {
        var scope = access.scope(auth);
        // Employee/team editing does not grant reusable master-template editing.
        require(scope.hr());
        require(roleOptions(scope).stream().anyMatch(option -> option.id().equals(role)));
        var existing = store.get(scope.companyId(), "library", role);
        if (revision != existing.revision()) throw PerformanceStore.conflict();
        var document = existing.data();
        if (publish) publishJd(document, publishableJd(scope, fields), scope.user());
        else document.set("draft", cleanJd(fields, false));
        store.save(scope.companyId(), "library", role, revision, document);
        return library(auth);
    }

    @Transactional
    ObjectNode deleteLibrary(Authentication auth, String role, long revision) {
        var scope = access.scope(auth);
        require(scope.hr());
        require(roleOptions(scope).stream().anyMatch(option -> option.id().equals(role)));
        var existing = store.get(scope.companyId(), "library", role);
        if (revision != existing.revision()) throw PerformanceStore.conflict();
        if (revision == 0 || (!existing.data().has("draft") && existing.data().path("versions").isEmpty()))
            throw invalid("There is no saved master job description to delete.");
        store.delete(scope.companyId(), "library", role, revision);
        return library(auth);
    }

    private List<RoleOption> roleOptions(PerformanceAccess.Scope scope) {
        Map<String, RoleOption> result = new TreeMap<>();
        if (scope.hr()) {
            positions.findByCompanyId(scope.companyId()).stream().filter(p -> p.isActive())
                    .forEach(p -> result.put("position-" + p.getId(), new RoleOption("position-" + p.getId(), p.getName(),
                            p.getDepartment() == null ? "" : p.getDepartment().getName(), "POSITION")));
            // Keep already-published JobRole templates accessible for history; new JDs are position-based.
            var savedTemplates = store.list(scope.companyId(), "library");
            roles.findByCompanyId(scope.companyId()).stream().filter(r -> r.isActive())
                    .filter(r -> savedTemplates.containsKey("role-" + r.getId()))
                    .forEach(r -> result.put("role-" + r.getId(), new RoleOption("role-" + r.getId(), r.getName(),
                            r.getJobPosition() == null || r.getJobPosition().getDepartment() == null ? "" : r.getJobPosition().getDepartment().getName(), "LEGACY_ROLE")));
        }
        access.staff(scope).stream().filter(e -> scope.hr() || access.access(scope, e).manages())
                .map(PerformanceService::role).filter(Objects::nonNull).forEach(r -> result.put(r.id(), r));
        return result.values().stream().sorted(Comparator.comparing(RoleOption::name, String.CASE_INSENSITIVE_ORDER)).toList();
    }

    private boolean hasReports(PerformanceAccess.Scope scope) {
        return access.staff(scope).stream().anyMatch(e -> access.access(scope, e).manages());
    }

    ObjectNode settings(Authentication auth) {
        var scope = access.scope(auth);
        require(scope.hr());
        var doc = store.get(scope.companyId(), "settings", "company");
        ObjectNode response = object().put("revision", doc.revision());
        response.set("settings", currentSettings(scope.companyId()));
        response.set("history", doc.data().path("history"));
        return response;
    }

    @Transactional
    ObjectNode updateSettings(Authentication auth, long revision, JsonNode body) {
        var scope = access.scope(auth);
        require(scope.hr());
        var existing = store.get(scope.companyId(), "settings", "company");
        if (existing.revision() != revision) throw PerformanceStore.conflict();
        ObjectNode previous = currentSettings(scope.companyId());
        String monitoring = text(body, "monitoring", 15, true);
        String review = text(body, "frequency", 15, true);
        if (!Set.of("MONTHLY", "QUARTERLY").contains(monitoring)
                || !Set.of("QUARTERLY", "HALF_YEARLY", "ANNUAL").contains(review)) throw invalid("Select supported frequencies.");
        LocalDate start = date(body, "start");
        LocalDate end = date(body, "end");
        LocalDate reviewDate = date(body, "reviewDate");
        LocalDate reviewEndDate = body.hasNonNull("reviewEndDate") && !body.path("reviewEndDate").asText("").isBlank()
                ? date(body, "reviewEndDate") : end;
        if (end.isBefore(start) || reviewDate.isBefore(start) || reviewDate.isAfter(end.plusMonths(6))
                || reviewEndDate.isBefore(reviewDate) || reviewEndDate.isAfter(end.plusMonths(6)))
            throw invalid("Set valid cycle and formal review dates.");
        boolean datesChanged = !start.equals(date(previous, "start")) || !end.equals(date(previous, "end"));
        if (datesChanged && existing.revision() > 0 && start.isBefore(LocalDate.now(ZONE)))
            throw invalid("A new cycle must start today or later.");
        String approvalMode = body.has("reviewApprovalMode")
                ? ("INDIVIDUAL".equalsIgnoreCase(body.path("reviewApprovalMode").asText()) ? "INDIVIDUAL" : "OVERALL")
                : previous.path("reviewApprovalMode").asText("OVERALL");
        String progressUpdateMode = body.has("progressUpdateMode")
                ? ("MANAGER_ONLY".equalsIgnoreCase(body.path("progressUpdateMode").asText()) ? "MANAGER_ONLY" : "EMPLOYEE_AND_MANAGER")
                : previous.path("progressUpdateMode").asText("EMPLOYEE_AND_MANAGER");
        int acceptDays = body.has("employeeAcceptDays")
                ? Math.max(1, Math.min(30, body.path("employeeAcceptDays").asInt(3)))
                : previous.path("employeeAcceptDays").asInt(3);
        int ackDays = body.has("employeeAckDays")
                ? Math.max(1, Math.min(30, body.path("employeeAckDays").asInt(3)))
                : previous.path("employeeAckDays").asInt(3);
        ObjectNode next = object().put("id", datesChanged ? uid() : previous.path("id").asText())
                .put("monitoring", monitoring).put("frequency", review).put("start", start.toString())
                .put("end", end.toString()).put("reviewDate", reviewDate.toString())
                .put("reviewEndDate", reviewEndDate.toString())
                .put("reviewApprovalMode", approvalMode)
                .put("progressUpdateMode", progressUpdateMode)
                .put("carryForwardUnresolvedKpis", body.has("carryForwardUnresolvedKpis")
                        ? body.path("carryForwardUnresolvedKpis").asBoolean(false)
                        : previous.path("carryForwardUnresolvedKpis").asBoolean(false))
                .put("enableRatings", body.has("enableRatings")
                        ? body.path("enableRatings").asBoolean(true)
                        : previous.path("enableRatings").asBoolean(true))
                .put("employeeAcceptDays", acceptDays)
                .put("employeeAckDays", ackDays)
                .put("showProgressPercentage", body.has("showProgressPercentage")
                        ? body.path("showProgressPercentage").asBoolean(true)
                        : previous.path("showProgressPercentage").asBoolean(true));
        if (body.has("progressStatuses")) {
            next.set("progressStatuses", cleanProgressStatuses(body.path("progressStatuses")));
        } else {
            next.set("progressStatuses", previous.path("progressStatuses").isArray() && !previous.path("progressStatuses").isEmpty()
                    ? previous.path("progressStatuses").deepCopy()
                    : defaultProgressStatuses());
        }
        ArrayNode scale = next.putArray("scale");
        JsonNode proposed = body.path("scale");
        if (!proposed.isArray() || proposed.size() != 3) throw invalid("Provide labels and definitions for the three fixed ratings.");
        for (int i = 0; i < 3; i++) scale.add(object().put("value", i + 1)
                .put("label", text(proposed.get(i), "label", 60, true))
                .put("definition", text(proposed.get(i), "definition", 700, true)));
        ObjectNode document = existing.data();
        array(document, "history").add(event(scope.user()).set("settings", previous));
        document.set("current", next);
        store.save(scope.companyId(), "settings", "company", revision, document);
        return settings(auth);
    }

    ObjectNode currentSettings(long company) {
        var existing = store.get(company, "settings", "company").data().path("current");
        if (existing instanceof ObjectNode node) {
            ObjectNode copy = node.deepCopy();
            if (copy.path("reviewEndDate").asText("").isBlank() && !copy.path("reviewDate").asText("").isBlank()) {
                try {
                    copy.put("reviewEndDate", LocalDate.parse(copy.path("reviewDate").asText()).plusDays(6).toString());
                } catch (DateTimeParseException ignored) {}
            }
            if (!copy.has("carryForwardUnresolvedKpis")) {
                copy.put("carryForwardUnresolvedKpis", false);
            }
            if (!copy.has("enableRatings")) {
                copy.put("enableRatings", true);
            }
            if (!copy.has("employeeAcceptDays")) {
                copy.put("employeeAcceptDays", 3);
            }
            if (!copy.has("employeeAckDays")) {
                copy.put("employeeAckDays", 3);
            }
            return ensureProgressSettings(copy);
        }
        LocalDate today = LocalDate.now(ZONE);
        LocalDate start = today.withMonth(((today.getMonthValue() - 1) / 3) * 3 + 1).withDayOfMonth(1);
        LocalDate end = start.plusMonths(3).minusDays(1);
        ObjectNode defaults = object().put("id", start.toString()).put("monitoring", "MONTHLY")
                .put("frequency", "QUARTERLY").put("start", start.toString()).put("end", end.toString())
                .put("reviewDate", end.minusDays(3).toString())
                .put("reviewEndDate", end.toString());
        defaults.putArray("scale")
                .add(object().put("value", 1).put("label", "Developing").put("definition", "Below agreed expectations; improvement required."))
                .add(object().put("value", 2).put("label", "Dependable").put("definition", "Consistently meets agreed expectations."))
                .add(object().put("value", 3).put("label", "High Impact").put("definition", "Exceeds expectations and creates measurable additional value."));
        return ensureProgressSettings(defaults);
    }

    ObjectNode kpiTemplates(Authentication auth) {
        var scope = access.scope(auth);
        require(scope.hr() || scope.selfAssign() || hasReports(scope));
        var options = roleOptions(scope);
        var savedTemplates = store.list(scope.companyId(), "kpi_template");
        ObjectNode result = object();
        ArrayNode list = result.putArray("templates");
        for (RoleOption option : options) {
            var doc = savedTemplates.get(option.id());
            if (doc == null || !doc.data().path("items").isArray() || doc.data().path("items").isEmpty()) continue;
            ObjectNode row = object()
                    .put("roleId", option.id())
                    .put("roleName", option.name())
                    .put("department", option.department())
                    .put("revision", doc.revision())
                    .put("custom", doc.data().path("custom").asBoolean(false))
                    .put("updatedAt", doc.data().path("updatedAt").asText(""));
            row.set("items", doc.data().path("items").deepCopy());
            list.add(row);
        }
        return result;
    }

    ObjectNode kpiTemplate(Authentication auth, String roleId) {
        var scope = access.scope(auth);
        require(scope.hr() || scope.selfAssign() || hasReports(scope));
        RoleOption option = roleOptions(scope).stream().filter(r -> r.id().equals(roleId)).findFirst()
                .orElseThrow(PerformanceAccess::denied);
        var doc = store.get(scope.companyId(), "kpi_template", roleId);
        ObjectNode row = object()
                .put("roleId", option.id())
                .put("roleName", option.name())
                .put("department", option.department())
                .put("revision", doc.revision())
                .put("custom", doc.data().path("custom").asBoolean(false))
                .put("updatedAt", doc.data().path("updatedAt").asText(""));
        if (doc.data().path("items").isArray()) row.set("items", doc.data().path("items").deepCopy());
        else row.putArray("items");
        return row;
    }

    @Transactional
    ObjectNode saveKpiTemplate(Authentication auth, String roleId, long revision, JsonNode payload) {
        var scope = access.scope(auth);
        require(scope.hr() || scope.selfAssign() || hasReports(scope));
        RoleOption option = roleOptions(scope).stream().filter(r -> r.id().equals(roleId)).findFirst()
                .orElseThrow(PerformanceAccess::denied);
        var existing = store.get(scope.companyId(), "kpi_template", roleId);
        if (revision >= 0 && revision != existing.revision()) throw PerformanceStore.conflict();
        boolean custom = payload.path("custom").asBoolean(false);
        ArrayNode items = templateItems(payload, custom);
        ObjectNode document = object()
                .put("custom", custom)
                .put("updatedAt", Instant.now().toString())
                .put("updatedBy", scope.user());
        document.set("items", items);
        var saved = store.save(scope.companyId(), "kpi_template", roleId, existing.revision(), document);
        ObjectNode res = object()
                .put("roleId", option.id())
                .put("roleName", option.name())
                .put("department", option.department())
                .put("revision", saved.revision())
                .put("custom", custom)
                .put("updatedAt", document.path("updatedAt").asText(""))
                .put("message", "Saved " + items.size() + " reusable KPI(s) for " + option.name() + ".");
        res.set("items", items.deepCopy());
        return res;
    }

    @Transactional
    ObjectNode deleteKpiTemplate(Authentication auth, String roleId, long revision) {
        var scope = access.scope(auth);
        require(scope.hr());
        roleOptions(scope).stream().filter(r -> r.id().equals(roleId)).findFirst()
                .orElseThrow(PerformanceAccess::denied);
        var existing = store.get(scope.companyId(), "kpi_template", roleId);
        if (existing.revision() == 0) return object().put("deleted", false);
        long expected = revision > 0 ? revision : existing.revision();
        store.delete(scope.companyId(), "kpi_template", roleId, expected);
        return object().put("deleted", true).put("roleId", roleId);
    }

    @Transactional
    public void reminders(long companyId, LocalDate today) {
        var settings = currentSettings(companyId);
        String cycleId = settings.path("id").asText();
        LocalDate cycleEnd = date(settings, "end");
        var candidates = store.list(companyId, "employee");
        if (candidates.isEmpty()) return;
        for (var row : candidates.entrySet()) {
            JsonNode cycle = row.getValue().data().path("cycles").path(cycleId);
            if (released(cycle.path("review"))) continue;
            long employeeId;
            try { employeeId = Long.parseLong(row.getKey()); }
            catch (NumberFormatException ignored) { continue; }
            var target = access.companyEmployeeForReminder(companyId, employeeId);
            if (target == null) continue;
            Employee emp = target.employee();
            Employee mgr = target.manager();

            // 1. Pending KPI approval escalation (after 2 days in SUBMITTED status)
            if ("SUBMITTED".equals(cycle.path("status").asText()) && cycle.path("draft").isObject()) {
                LocalDate submittedDate = lastApprovalEventDate(cycle, "SUBMITTED");
                if (submittedDate != null && !today.isBefore(submittedDate.plusDays(2))) {
                    String key = cycleId + ":approval-pending:" + submittedDate;
                    if (store.claimReminder(companyId, employeeId, key)) {
                        String submittedRole = cycle.path("submittedRole").asText("");
                        if ("HR".equals(submittedRole) && mgr != null && mgr.getUser() != null) {
                            notifications.send(mgr.getUser().getId(), "KPI approval awaiting your decision",
                                    name(emp) + "’s KPI plan has been awaiting your approval since " + submittedDate + ".",
                                    Notification.NotificationType.GENERAL, "SMART_PERFORMANCE", employeeId, emp.getCompany());
                            sendPerformanceAlertEmail(companyId, mgr,
                                    "Reminder: KPI Approval Needed — " + name(emp),
                                    "KPI Approval Pending",
                                    name(emp) + "’s KPI targets are awaiting your review and agreement.",
                                    "", "Submitted on " + submittedDate + ". Please review and approve or request changes.", employeeId);
                        }
                    }
                }
            }

            JsonNode currentApproved = approved(cycle);
            if (currentApproved.isMissingNode()) continue;

            // 2. Unacknowledged KPIs nudge to employee (after 3 days since approval)
            if (!currentApproved.has("acknowledgement") && emp.getUser() != null) {
                LocalDate approvedDate = parseEventDate(currentApproved.path("at").asText(""));
                if (approvedDate != null && !today.isBefore(approvedDate.plusDays(3))) {
                    String key = cycleId + ":kpi-ack:v" + currentApproved.path("version").asInt(1);
                    if (store.claimReminder(companyId, employeeId, key)) {
                        notifications.send(emp.getUser().getId(), "Please acknowledge your agreed KPIs",
                                "Your KPIs for this cycle were approved on " + approvedDate + ". Review and acknowledge them to start logging progress.",
                                Notification.NotificationType.GENERAL, "SMART_PERFORMANCE", employeeId, emp.getCompany());
                        sendPerformanceAlertEmail(companyId, emp,
                                "Reminder: Acknowledge Your KPIs",
                                "KPI Acknowledgement Pending",
                                "Your KPI targets for the current performance cycle are ready for your acknowledgement.",
                                "", "Once acknowledged, you can post progress updates and flag any blockers directly to your manager.", employeeId);
                    }
                }
            }

            // 3. Individual KPI approaching deadlines (7d & 3d) and overdue alerts
            int approvedVersion = currentApproved.path("version").asInt(-1);
            JsonNode progressLog = cycle.path("progress");
            for (JsonNode item : currentApproved.path("items")) {
                String itemId = item.path("id").asText("");
                String title = item.path("description").asText("KPI");
                JsonNode latestProg = PerformancePdfExport.latestProgressForItem(progressLog, itemId, approvedVersion);
                if (latestProg != null && "COMPLETED".equals(latestProg.path("status").asText())) continue;
                LocalDate deadline = scheduleDate(item, "deadline", cycleEnd);
                long daysLeft = java.time.temporal.ChronoUnit.DAYS.between(today, deadline);
                if (daysLeft == 7 || daysLeft == 3) {
                    String key = cycleId + ":deadline:" + itemId + ":" + deadline + ":d" + daysLeft;
                    if (store.claimReminder(companyId, employeeId, key) && emp.getUser() != null) {
                        notifications.send(emp.getUser().getId(), "KPI deadline in " + daysLeft + " days",
                                "\"" + title + "\" is due on " + deadline + ".",
                                Notification.NotificationType.GENERAL, "SMART_PERFORMANCE", employeeId, emp.getCompany());
                        sendPerformanceAlertEmail(companyId, emp,
                                "Reminder: KPI Due in " + daysLeft + " Days",
                                "Upcoming KPI Deadline",
                                "Your KPI is due in <strong>" + daysLeft + " days</strong> (" + deadline + ").",
                                title, "Post a progress update or flag any blockers if you need support.", employeeId);
                    }
                } else if (daysLeft < 0) {
                    String key = cycleId + ":deadline:" + itemId + ":" + deadline + ":overdue";
                    if (store.claimReminder(companyId, employeeId, key)) {
                        if (emp.getUser() != null) {
                            notifications.send(emp.getUser().getId(), "KPI deadline overdue",
                                    "\"" + title + "\" passed its deadline on " + deadline + ". Please update its status.",
                                    Notification.NotificationType.GENERAL, "SMART_PERFORMANCE", employeeId, emp.getCompany());
                            sendPerformanceAlertEmail(companyId, emp,
                                    "Action Needed: KPI Deadline Overdue",
                                    "Overdue KPI Target",
                                    "Your KPI passed its deadline on <strong>" + deadline + "</strong>.",
                                    title, "Please post a status update or coordinate with your manager.", employeeId);
                        }
                        if (mgr != null && mgr.getUser() != null) {
                            notifications.send(mgr.getUser().getId(), "Team KPI deadline overdue",
                                    name(emp) + "’s KPI \"" + title + "\" passed its deadline on " + deadline + ".",
                                    Notification.NotificationType.GENERAL, "SMART_PERFORMANCE", employeeId, emp.getCompany());
                        }
                    }
                }
            }

            // 4. Existing manager monitoring & formal review reminders
            if (mgr == null || mgr.getUser() == null) continue;
            LocalDate due = monitoringDue(settings, cycle);
            if (due != null && !today.isBefore(due)) {
                String key = cycleId + ":update:" + due + (today.isAfter(due) ? ":overdue" : ":due");
                if (store.claimReminder(companyId, employeeId, key)) {
                    notifications.send(mgr.getUser().getId(),
                            today.isAfter(due) ? "KPI progress update overdue" : "KPI progress update due",
                            "Update KPI progress for " + name(emp) + ".", Notification.NotificationType.GENERAL,
                            "SMART_PERFORMANCE", employeeId, emp.getCompany());
                    sendPerformanceAlertEmail(companyId, mgr,
                            (today.isAfter(due) ? "Overdue: " : "Reminder: ") + "KPI Progress Update — " + name(emp),
                            today.isAfter(due) ? "KPI Progress Update Overdue" : "KPI Progress Update Due",
                            "A periodic KPI progress check-in is due for <strong>" + escapeHtml(name(emp)) + "</strong>.",
                            "", "Open the employee's KPI plan to review their updates and record your feedback.", employeeId);
                }
            }
            LocalDate reviewDate = date(settings, "reviewDate");
            if (!today.isBefore(reviewDate) && !"SUBMITTED".equals(cycle.path("review").path("status").asText())
                    && store.claimReminder(companyId, employeeId, cycleId + ":review:" + reviewDate)) {
                notifications.send(mgr.getUser().getId(), "Performance review due",
                        "Complete the formal review for " + name(emp) + ".", Notification.NotificationType.GENERAL,
                        "SMART_PERFORMANCE", employeeId, emp.getCompany());
                sendPerformanceAlertEmail(companyId, mgr,
                        "Performance Review Open — " + name(emp),
                        "Formal Performance Review Due",
                        "The performance review window is now open for <strong>" + escapeHtml(name(emp)) + "</strong>.",
                        "", "Please complete ratings and submit the review for HR calibration.", employeeId);
            }
        }
    }

    private void sendPerformanceAlertEmail(Long companyId, Employee recipient, String subject, String heading,
                                           String leadHtml, String kpiTitle, String detailText, long employeeId) {
        if (recipient == null || recipient.getEmail() == null || recipient.getEmail().isBlank()) return;
        try {
            if (!emailService.hasActiveSmtpConfig(companyId)) return;
            String link = com.example.demo.base.service.BrandedEmailLayout.PORTAL_URL
                    + "/performance/employees/" + employeeId + "?tab=kpis";
            StringBuilder body = new StringBuilder();
            body.append("<h2 style=\"margin:0 0 12px;font-size:20px;line-height:1.3;color:#0F172A;\">")
                    .append(escapeHtml(heading)).append("</h2>");
            body.append("<p style=\"margin:0 0 14px;\">Hello ").append(escapeHtml(name(recipient))).append(",</p>");
            body.append("<p style=\"margin:0 0 16px;\">").append(leadHtml).append("</p>");
            if ((kpiTitle != null && !kpiTitle.isBlank()) || (detailText != null && !detailText.isBlank())) {
                body.append("<div style=\"margin:0 0 18px;padding:14px 16px;background:#F8FAFC;border:1px solid #E2E8F0;border-left:3px solid #2563EB;border-radius:0 10px 10px 0;\">");
                if (kpiTitle != null && !kpiTitle.isBlank()) {
                    body.append("<p style=\"margin:0 0 6px;font-size:13.5px;font-weight:700;color:#0F172A;\">KPI: ")
                            .append(escapeHtml(kpiTitle)).append("</p>");
                }
                if (detailText != null && !detailText.isBlank()) {
                    body.append("<p style=\"margin:0;font-size:13.5px;color:#334155;white-space:pre-wrap;\">")
                            .append(escapeHtml(detailText)).append("</p>");
                }
                body.append("</div>");
            }
            body.append(com.example.demo.base.service.BrandedEmailLayout.primaryButton(link, "Open KPI Plan"));
            emailService.sendEmail(companyId, recipient.getEmail(), subject, body.toString(), recipient);
        } catch (Exception ex) {
            log.debug("Non-fatal performance alert email failure for employee {}: {}", employeeId, ex.getMessage());
        }
    }

    private static LocalDate parseEventDate(String iso) {
        if (iso == null || iso.isBlank()) return null;
        try { return Instant.parse(iso).atZone(ZONE).toLocalDate(); }
        catch (RuntimeException ex) {
            try { return LocalDate.parse(iso.substring(0, Math.min(10, iso.length()))); }
            catch (RuntimeException ignored) { return null; }
        }
    }

    private static LocalDate lastApprovalEventDate(JsonNode cycle, String action) {
        JsonNode events = cycle.path("approvalEvents");
        LocalDate found = null;
        if (events.isArray()) {
            for (JsonNode e : events) {
                if (action.equals(e.path("action").asText(""))) {
                    LocalDate d = parseEventDate(e.path("at").asText(""));
                    if (d != null) found = d;
                }
            }
        }
        return found;
    }

    private static String escapeHtml(String value) {
        return org.springframework.web.util.HtmlUtils.htmlEscape(value == null ? "" : value);
    }

    static LocalDate monitoringDue(JsonNode settings, JsonNode cycle) {
        LocalDate start = date(settings, "start");
        LocalDate end = date(settings, "end");
        int months = "QUARTERLY".equals(settings.path("monitoring").asText()) ? 3 : 1;
        var currentKpis = approved(cycle);
        // Monitoring belongs to the active approved version, not to periods before
        // that version existed. Keep company cycle boundaries (monthly/quarterly).
        LocalDate effective = start;
        String approvedAt = currentKpis.path("at").asText("");
        if (!approvedAt.isBlank()) {
            try {
                LocalDate approvalDate = Instant.parse(approvedAt).atZone(ZONE).toLocalDate();
                if (approvalDate.isAfter(effective)) effective = approvalDate;
            } catch (DateTimeParseException ignored) {
                // Legacy records without a valid timestamp retain their existing schedule.
            }
        }
        if (effective.isAfter(end)) return null;
        int version = currentKpis.path("version").asInt();
        Map<String, String> latest = new HashMap<>();
        cycle.path("progress").forEach(entry -> {
            if (entry.path("version").asInt() == version && !"EMPLOYEE".equals(entry.path("actorRole").asText()))
                latest.put(entry.path("id").asText(), entry.path("date").asText());
        });
        LocalDate earliest = null;
        for (JsonNode item : currentKpis.path("items")) {
            LocalDate itemStart = scheduleDate(item, "startDate", start);
            LocalDate itemEnd = scheduleDate(item, "deadline", end);
            if (itemEnd.isAfter(end)) itemEnd = end;
            LocalDate begins = itemStart.isAfter(effective) ? itemStart : effective;
            // An already-expired target is genuinely overdue, but never backdate
            // monitoring to a period before this approved version became active.
            if (begins.isAfter(itemEnd)) itemEnd = begins.isAfter(end) ? end : begins;
            LocalDate period = start;
            while (!period.plusMonths(months).isAfter(begins)) period = period.plusMonths(months);
            while (!period.isAfter(itemEnd)) {
                LocalDate from = period.isBefore(begins) ? begins : period;
                LocalDate next = period.plusMonths(months);
                if (latest.getOrDefault(item.path("id").asText(), "").compareTo(from.toString()) < 0) {
                    LocalDate due = next.minusDays(1).isAfter(itemEnd) ? itemEnd : next.minusDays(1);
                    if (earliest == null || due.isBefore(earliest)) earliest = due;
                    break;
                }
                period = next;
            }
        }
        return earliest;
    }

    Object archive(Authentication auth, Long id, Long employeeId) {
        var scope = access.scope(auth);
        if (id != null) {
            var row = legacy.findByIdAndCompanyId(id, scope.companyId()).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
            var rights = access.record(scope, row.getEmployee().getId());
            if (rights.own() && row.getPublishedAt() == null) throw PerformanceAccess.denied();
            ObjectNode result = legacyRow(row);
            result.put("purpose", row.getPurpose()).put("reportingTo", row.getReportsToTitle())
                    .put("responsibleFor", row.getResponsibleFor());
            legacyResponsibilities.findByCarrIdOrderById(row.getId()).forEach(item ->
                    array(result, "responsibilities").add(item.getStatement()));
            legacyKpis.findByCarrIdOrderById(row.getId()).forEach(item -> array(result, "measures")
                    .add(object().put("description", item.getName()).put("measure", item.getMetricDefinition())
                            .put("target", item.getTargetValue()).put("actual", item.getActualValue())));
            return result;
        }
        if (employeeId != null) {
            var rights = access.record(scope, employeeId);
            return legacy.findByCompanyIdAndEmployeeIdOrderByUpdatedAtDesc(scope.companyId(), employeeId).stream()
                    .filter(row -> !rights.own() || row.getPublishedAt() != null).map(PerformanceService::legacyRow).toList();
        }
        require(scope.hr());
        return legacy.findByCompanyIdOrderByUpdatedAtDesc(scope.companyId()).stream()
                .map(PerformanceService::legacyRow).toList();
    }

    private static ObjectNode legacyRow(com.example.demo.carr.entity.CarrRecord record) {
        return object().put("id", record.getId()).put("employee", name(record.getEmployee()))
                .put("title", record.getTitle()).put("status", record.getStatus().name()).put("version", record.getVersion())
                .put("date", Objects.toString(record.getEffectiveFrom(), ""));
    }

    PerformanceAccess.RecordAccess generationAccess(Authentication auth, Long employee, String role) {
        var scope = access.scope(auth);
        if (employee == null) {
            if (scope.hr()) return new PerformanceAccess.RecordAccess(scope, null, null, false, false);
            require(roleOptions(scope).stream().anyMatch(option -> option.id().equals(role)));
            return new PerformanceAccess.RecordAccess(scope, null, null, false, false);
        }
        var right = access.record(scope, employee);
        require(right.edit());
        return right;
    }

    ObjectNode generationContext(Authentication auth, Long employeeId, String roleId, boolean kpi) {
        var right = generationAccess(auth, employeeId, roleId);
        var employee = right.employee();
        ObjectNode result = object().put("company", right.scope().company().getName());
        if (right.scope().company().getOrganization() != null
                && right.scope().company().getOrganization().getIndustry() != null
                && !right.scope().company().getOrganization().getIndustry().isBlank()) {
            result.put("orgIndustry", com.example.demo.base.service.IndustryTemplateCatalog
                    .labelFor(right.scope().company().getOrganization().getIndustry()));
        }
        if (employee == null) {
            String roleName = roleOptions(right.scope()).stream()
                    .filter(r -> r.id().equals(roleId))
                    .map(RoleOption::name)
                    .findFirst()
                    .orElse(roleId != null && !roleId.isBlank() && !roleId.startsWith("position-") && !roleId.startsWith("role-") ? roleId : "New Role");
            result.put("role", roleName);
            return result;
        }
        var designation = role(employee);
        result.put("role", designation != null ? designation.name() : "Employee");
        if (employee.getDepartment() != null) result.put("department", employee.getDepartment().getName());
        if (right.manager() != null && role(right.manager()) != null) result.put("reportingLine", role(right.manager()).name());
        if (kpi) {
            var document = store.get(right.scope().companyId(), "employee", employeeId.toString()).data();
            var published = latest(document.path("jd"));
            if (published.isMissingNode()) throw invalid("Publish the employee job description before generating KPIs.");
            // Do not send personal names or additional employee records to the generation provider.
            var roleJd = (ObjectNode) published.path("fields").deepCopy();
            roleJd.put("reportingTo", result.path("reportingLine").asText());
            result.set("publishedJobDescription", roleJd);
            if (employee.getDepartment() != null) {
                Employee head = employee.getDepartment().getManager();
                if (head != null && head.getCompany() != null && head.getCompany().getId().equals(right.scope().company().getId())) {
                    String current = currentSettings(right.scope().companyId()).path("id").asText();
                    JsonNode items = approved(store.get(right.scope().companyId(), "employee", head.getId().toString()).data()
                            .path("cycles").path(current)).path("items");
                    ArrayNode headMeasures = result.putArray("departmentMeasures");
                    items.forEach(item -> headMeasures.add(object().put("description", item.path("description").asText())));
                }
            }
        }
        return result;
    }

    private static RoleOption role(Employee employee) {
        if (employee.getJobPosition() != null)
            return new RoleOption("position-" + employee.getJobPosition().getId(), employee.getJobPosition().getName(),
                    employee.getJobPosition().getDepartment() == null ? "" : employee.getJobPosition().getDepartment().getName(), "POSITION");
        if (employee.getJobRole() != null) return new RoleOption("role-" + employee.getJobRole().getId(), employee.getJobRole().getName(),
                employee.getJobRole().getJobPosition() == null || employee.getJobRole().getJobPosition().getDepartment() == null ? "" : employee.getJobRole().getJobPosition().getDepartment().getName(), "LEGACY_ROLE");
        return null;
    }

    private static ObjectNode identity(PerformanceAccess.RecordAccess right) {
        Employee employee = right.employee();
        RoleOption role = role(employee);
        return object().put("id", employee.getId()).put("name", name(employee))
                .put("photoPath", Objects.toString(employee.getPhotoPath(), ""))
                .put("employeeCode", Objects.toString(employee.getBadgeId(), ""))
                .put("email", Objects.toString(employee.getEmail(), ""))
                .put("company", right.scope().company().getName())
                .put("joined", Objects.toString(employee.getDateJoining(), ""))
                .put("department", employee.getDepartment() != null ? employee.getDepartment().getName() : "")
                .put("designation", role == null ? "" : role.name()).put("roleId", role == null ? "" : role.id())
                .put("manager", name(right.manager())).put("managerId", right.manager() == null ? null : right.manager().getId())
                .put("own", right.own()).put("editor", right.edit())
                .put("managerEdit", right.manages()).put("hr", right.calibrate());
    }

    private static String name(Employee employee) {
        if (employee == null) return "";
        return (Objects.toString(employee.getFirstName(), "") + " " + Objects.toString(employee.getLastName(), "")).strip();
    }

    private static JsonNode approved(JsonNode cycle) { return latest(cycle.path("approved")); }
    private static boolean released(JsonNode review) { return "RELEASED".equals(review.path("status").asText()); }

    private static String jdStatus(JsonNode jd, boolean own) {
        var version = latest(jd);
        if (!version.isMissingNode()) return "PUBLISHED";
        return !own && jd.has("draft") ? "DRAFT" : "NOT_ASSIGNED";
    }

    private static String kpiStatus(JsonNode cycle, boolean own) {
        var version = approved(cycle);
        if (!version.isMissingNode()) return version.has("acknowledgement") ? "ACKNOWLEDGED" : "APPROVED";
        return own ? "NOT_ASSIGNED" : cycle.path("status").asText("NOT_ASSIGNED");
    }

    private static LocalDate date(JsonNode node, String field) {
        try { return LocalDate.parse(node.path(field).asText()); }
        catch (DateTimeParseException e) { throw invalid("Choose a valid " + field + "."); }
    }

    private void syncReportingManagerFromJd(Employee employee, JsonNode fields, Long companyId) {
        if (employee == null || fields == null) return;
        Long managerId = null;
        if (fields.hasNonNull("reportingManagerId") && fields.path("reportingManagerId").asLong() > 0) {
            managerId = fields.path("reportingManagerId").asLong();
        } else if (fields.hasNonNull("reportingTo")) {
            String reportingTo = fields.path("reportingTo").asText("").trim();
            managerId = resolveManagerId(companyId, reportingTo);
        }
        if (managerId != null && !managerId.equals(employee.getId())) {
            try {
                reportingManagers.assign(employee, managerId);
                log.info("Synced reporting manager of employee {} to {} based on assigned/published JD", employee.getId(), managerId);
            } catch (Exception ex) {
                log.warn("Could not sync reporting manager for employee {}: {}", employee.getId(), ex.getMessage());
            }
        }
    }

    private Long resolveManagerId(Long companyId, String reportingTo) {
        if (reportingTo == null || reportingTo.isBlank()) return null;
        String clean = reportingTo.trim().toLowerCase();
        try {
            long id = Long.parseLong(clean);
            if (employees.findById(id).filter(e -> e.isActive() && Objects.equals(e.getCompany().getId(), companyId)).isPresent()) {
                return id;
            }
        } catch (NumberFormatException ignored) {}

        List<Employee> companyStaff = employees.findByCompanyIdAndIsActiveTrue(companyId);
        for (Employee emp : companyStaff) {
            String fullName = java.util.stream.Stream.of(emp.getFirstName(), emp.getLastName())
                    .filter(s -> s != null && !s.isBlank()).collect(java.util.stream.Collectors.joining(" ")).toLowerCase();
            if (!fullName.isBlank() && (clean.equals(fullName) || clean.startsWith(fullName) || fullName.startsWith(clean))) {
                return emp.getId();
            }
            if (emp.getEmail() != null && clean.equalsIgnoreCase(emp.getEmail().trim())) {
                return emp.getId();
            }
        }
        for (Employee emp : companyStaff) {
            if (emp.getJobPosition() != null) {
                String posName = emp.getJobPosition().getName().trim().toLowerCase();
                if (!posName.isBlank() && (clean.contains(posName) || posName.contains(clean))) {
                    return emp.getId();
                }
            }
        }
        return null;
    }

    private void carryForwardKpisToNextCycle(ObjectNode cycles, String fromCycleId, JsonNode cycleSettings,
                                             JsonNode snapItems, boolean customWeights, Set<String> carryForwardIds, long actor) {
        LocalDate curStart = date(cycleSettings, "start");
        String freq = cycleSettings.path("frequency").asText("QUARTERLY");
        int stepMonths = "HALF_YEARLY".equalsIgnoreCase(freq) ? 6 : 3;
        LocalDate nextStart = curStart.plusMonths(stepMonths);
        LocalDate nextEnd = nextStart.plusMonths(stepMonths).minusDays(1);
        LocalDate nextReviewDate = nextEnd.minusDays(3);
        LocalDate nextReviewEnd = nextEnd;

        String nextCycleId = nextStart.toString();
        for (var entry : cycles.properties()) {
            String s = entry.getValue().path("settings").path("start").asText("");
            if (nextStart.toString().equals(s)) {
                nextCycleId = entry.getKey();
                break;
            }
        }
        ObjectNode nextCycle = child(cycles, nextCycleId);
        if (!nextCycle.has("settings") || !nextCycle.path("settings").isObject()) {
            ObjectNode nextSettings = cycleSettings.deepCopy();
            nextSettings.put("id", nextCycleId)
                    .put("start", nextStart.toString())
                    .put("end", nextEnd.toString())
                    .put("reviewDate", nextReviewDate.toString())
                    .put("reviewEndDate", nextReviewEnd.toString());
            nextCycle.set("settings", nextSettings);
        }

        boolean hasApproved = !approved(nextCycle).isMissingNode();
        boolean hasDraft = nextCycle.has("draft") && nextCycle.path("draft").isObject();

        ObjectNode content = object().put("custom", false);
        ArrayNode carriedCopies = content.putArray("items");
        Set<String> existingCarriedIds = new HashSet<>();
        if (hasApproved) {
            for (JsonNode ex : approved(nextCycle).path("items")) {
                String orig = ex.path("carriedFromKpiId").asText("");
                if (!orig.isEmpty()) existingCarriedIds.add(orig);
            }
        }
        if (hasDraft) {
            for (JsonNode ex : nextCycle.path("draft").path("items")) {
                String orig = ex.path("carriedFromKpiId").asText("");
                if (!orig.isEmpty()) existingCarriedIds.add(orig);
            }
        }
        for (JsonNode item : snapItems) {
            String origId = item.path("id").asText("");
            if (!carryForwardIds.contains(origId) || existingCarriedIds.contains(origId)) continue;
            ObjectNode copy = object()
                    .put("id", uid())
                    .put("description", item.path("description").asText(""))
                    .put("target", item.path("target").asText(""))
                    .put("startDate", nextStart.toString())
                    .put("deadline", nextEnd.toString())
                    .put("carriedFromCycleId", fromCycleId)
                    .put("carriedFromKpiId", origId);
            if (customWeights && item.has("weight")) {
                copy.put("weight", item.path("weight").asDouble());
            }
            carriedCopies.add(copy);
        }
        if (carriedCopies.isEmpty()) return;

        if (!hasApproved && !hasDraft) {
            // Auto-publish directly into next cycle so unresolved KPIs open immediately in Q2
            publishKpis(nextCycle, content, actor);
            nextCycle.put("status", "APPROVED");
            array(nextCycle, "approvalEvents").add(event(actor).put("action", "APPROVED")
                    .put("source", "CARRY_FORWARD").put("version", approved(nextCycle).path("version").asInt()));
        } else {
            ObjectNode nextDraft = child(nextCycle, "draft");
            if (!nextDraft.has("custom")) nextDraft.put("custom", customWeights);
            ArrayNode draftItems = nextDraft.has("items") && nextDraft.get("items").isArray()
                    ? (ArrayNode) nextDraft.get("items")
                    : nextDraft.putArray("items");
            carriedCopies.forEach(draftItems::add);
            String nextStatus = nextCycle.path("status").asText("");
            if (nextStatus.isBlank() || "NOT_ASSIGNED".equals(nextStatus)) {
                nextCycle.put("status", "DRAFT");
            }
        }
    }

    private static void require(boolean allowed) { if (!allowed) throw PerformanceAccess.denied(); }

    private void notifyHr(PerformanceAccess.Scope scope, String title, String message, long employeeId) {
        LocalDate today = LocalDate.now(ZONE);
        Long parent = scope.company().getParentCompanyId();
        var companyIds = parent == null ? List.of(scope.companyId()) : List.of(scope.companyId(), parent);
        assignments.findByCompanyIdIn(companyIds).stream()
                .filter(role -> role.isEffectiveOn(today) && role.getUser() != null && role.getUser().isActive()
                        && role.getRole() != null && PerformanceAccess.HR.contains("ROLE_" + role.getRole().getName())
                        && role.getAccessScope() != UserRole.AccessScope.SELF
                        && role.getAccessScope() != UserRole.AccessScope.DEPARTMENT
                        && (role.getCompany() != null && (role.getCompany().getId().equals(scope.companyId())
                            || role.getAccessScope() == UserRole.AccessScope.ENTERPRISE
                            || role.getAccessScope() == UserRole.AccessScope.HEAD_OFFICE)))
                .map(role -> role.getUser().getId()).filter(user -> user != scope.user()).distinct()
                .forEach(user -> notifyUser(user, scope, title, message, employeeId));
    }

    private void notify(Employee recipient, PerformanceAccess.Scope scope, String title, String message, long id) {
        if (recipient != null && recipient.getUser() != null) notifyUser(recipient.getUser().getId(), scope, title, message, id);
    }

    private void notifyUser(long userId, PerformanceAccess.Scope scope, String title, String message, long id) {
        if (userId > 0) notifications.send(userId, title, message, Notification.NotificationType.GENERAL,
                "SMART_PERFORMANCE", id, scope.company());
    }

    private static List<ObjectNode> buildYearCycles(int year, String freq, JsonNode settings, LocalDate today) {
        List<ObjectNode> list = new ArrayList<>();
        String activeId = settings.path("id").asText();
        LocalDate activeStart = date(settings, "start");
        LocalDate activeEnd = date(settings, "end");
        LocalDate anchor = activeStart != null ? activeStart : LocalDate.of(year, 1, 1);

        if ("ANNUAL".equalsIgnoreCase(freq)) {
            LocalDate end = activeEnd != null ? activeEnd : anchor.plusYears(1).minusDays(1);
            list.add(object().put("id", activeId).put("shortLabel", "FY").put("label", "Annual " + anchor.getYear())
                    .put("start", anchor.toString())
                    .put("end", end.toString())
                    .put("state", "CURRENT").put("annual", true));
            return list;
        }

        int stepMonths = "HALF_YEARLY".equalsIgnoreCase(freq) ? 6 : 3;
        int count = "HALF_YEARLY".equalsIgnoreCase(freq) ? 2 : 4;
        String prefix = "HALF_YEARLY".equalsIgnoreCase(freq) ? "H" : "Q";
        // Find the start of the cycle-year containing the anchor (anchor itself is Q1/H1 if it's the configured start)
        LocalDate yearStart = anchor;
        var fmt = java.time.format.DateTimeFormatter.ofPattern("MMM", Locale.ENGLISH);

        for (int i = 0; i < count; i++) {
            LocalDate s = yearStart.plusMonths((long) i * stepMonths);
            LocalDate e = s.plusMonths(stepMonths).minusDays(1);
            boolean isCur = activeStart != null && !activeStart.isAfter(e) && !activeEnd.isBefore(s);
            LocalDate rs = isCur ? activeStart : s;
            LocalDate re = isCur && activeEnd != null ? activeEnd : e;
            String id = isCur ? activeId : s.toString();
            String state = isCur ? "CURRENT" : (today.isAfter(re) ? "DONE" : "FUTURE");
            String shortLabel = prefix + (i + 1);
            String label = shortLabel + " " + rs.getYear() + " (" + rs.format(fmt) + "–" + re.format(fmt) + ")";
            list.add(object().put("id", id).put("shortLabel", shortLabel).put("label", label)
                    .put("start", rs.toString())
                    .put("end", re.toString())
                    .put("state", state).put("annual", false));
        }

        LocalDate annualEnd = yearStart.plusYears(1).minusDays(1);
        list.add(object().put("id", "ANNUAL_" + yearStart.getYear())
                .put("shortLabel", "Annual")
                .put("label", "Annual " + yearStart.getYear() + " (" + yearStart.format(fmt) + "–" + annualEnd.format(fmt) + ")")
                .put("start", yearStart.toString())
                .put("end", annualEnd.toString())
                .put("state", today.isAfter(annualEnd) ? "DONE" : "FUTURE")
                .put("annual", true));
        return list;
    }

    @Transactional
    ObjectNode sendReminder(Authentication auth, long employeeId, String target, String customMessage) {
        var scope = access.scope(auth);
        var right = access.record(scope, employeeId);
        require(right.edit());
        Employee recipient = "MANAGER".equalsIgnoreCase(target) ? right.manager() : right.employee();
        if (recipient == null) throw invalid("No " + target.toLowerCase() + " assigned to send a reminder to.");
        String msg = (customMessage != null && !customMessage.isBlank())
                ? customMessage.trim()
                : ("MANAGER".equalsIgnoreCase(target)
                    ? "Reminder: Please complete the pending performance review for " + name(right.employee()) + "."
                    : "Reminder: Please review and accept/acknowledge your pending KPIs or performance review.");
        notify(recipient, scope, "Performance action reminder", msg, employeeId);
        return object().put("sent", true).put("recipient", name(recipient));
    }

    @Transactional
    public Object getSelfAssignSettings(Authentication auth) {
        var scope = access.scope(auth);
        if (!scope.hr()) throw PerformanceAccess.denied();
        var doc = store.get(scope.companyId(), "settings", "self-assign");
        var cfg = doc.data();
        boolean enabled = !cfg.has("enabled") || cfg.path("enabled").asBoolean(true);
        boolean allowHigherRoles = !cfg.has("allowHigherRoles") || cfg.path("allowHigherRoles").asBoolean(true);
        List<Long> posIds = new ArrayList<>();
        if (cfg.path("positionIds").isArray()) {
            for (var n : cfg.path("positionIds")) {
                if (n.isIntegralNumber()) posIds.add(n.asLong());
            }
        }
        List<Map<String, Object>> available = positions.findByCompanyId(scope.companyId()).stream()
                .filter(JobPosition::isActive)
                .sorted(Comparator.comparing(JobPosition::getName, String.CASE_INSENSITIVE_ORDER))
                .map(p -> {
                    Map<String, Object> m = new LinkedHashMap<>();
                    m.put("id", p.getId());
                    m.put("name", p.getName());
                    m.put("department", p.getDepartment() != null ? p.getDepartment().getName() : "");
                    return m;
                })
                .toList();
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("enabled", enabled);
        out.put("allowHigherRoles", allowHigherRoles);
        out.put("positionIds", posIds);
        out.put("availablePositions", available);
        return out;
    }

    @Transactional
    public Object saveSelfAssignSettings(Authentication auth, JsonNode body) {
        var scope = access.scope(auth);
        if (!scope.hr()) throw PerformanceAccess.denied();
        var doc = store.get(scope.companyId(), "settings", "self-assign");
        boolean enabled = body.path("enabled").asBoolean(true);
        boolean allowHigherRoles = body.path("allowHigherRoles").asBoolean(true);
        ObjectNode next = object()
                .put("enabled", enabled)
                .put("allowHigherRoles", allowHigherRoles);
        var arr = next.putArray("positionIds");
        if (body.path("positionIds").isArray()) {
            for (var n : body.path("positionIds")) {
                if (n.isIntegralNumber()) arr.add(n.asLong());
            }
        }
        store.save(scope.companyId(), "settings", "self-assign", doc.revision(), next);
        return getSelfAssignSettings(auth);
    }
}
