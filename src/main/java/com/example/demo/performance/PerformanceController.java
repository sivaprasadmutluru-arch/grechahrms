package com.example.demo.performance;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import lombok.RequiredArgsConstructor;
import org.springframework.http.*;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/smart-performance")
@PreAuthorize("isAuthenticated()")
@RequiredArgsConstructor
public class PerformanceController {
    private final PerformanceService service;
    private final PerformanceDrafts drafts;

    record Change(long revision, JsonNode values) {}
    record LibraryChange(long revision, boolean publish, JsonNode fields) {}
    record DeleteLibrary(long revision) {}
    record EmailJd(String to, String note, String recipientName, Integer version) {}
    record AssignJd(java.util.List<Long> employeeIds, Boolean publish, Boolean sendEmail, String note, Integer version) {}

    @PutMapping("/employees/{employeeId}/manager") public Object assignManager(Authentication authentication,
            @PathVariable long employeeId, @RequestBody JsonNode request) {
        Long managerId = request.hasNonNull("managerId") ? request.path("managerId").asLong() : null;
        return service.assignManager(authentication, employeeId, managerId);
    }

    @GetMapping("/overview") public Object overview(Authentication authentication,
            @RequestParam(required = false) String cycleId) {
        return service.overview(authentication, cycleId);
    }

    @PostMapping("/employees/{employeeId}/remind") public Object remind(Authentication authentication,
            @PathVariable long employeeId, @RequestBody(required = false) JsonNode body) {
        String target = body != null ? body.path("target").asText("EMPLOYEE") : "EMPLOYEE";
        String message = body != null ? body.path("message").asText("") : "";
        return service.sendReminder(authentication, employeeId, target, message);
    }

    @GetMapping("/approvals") public Object approvals(Authentication authentication) {
        return service.approvals(authentication);
    }

    @GetMapping("/employees/{employeeId}") public Object record(Authentication authentication,
            @PathVariable long employeeId, @RequestParam(required = false) String cycleId) {
        return service.record(authentication, employeeId, cycleId);
    }

    @GetMapping("/employees/{employeeId}/kpis.xlsx") public ResponseEntity<byte[]> exportKpis(Authentication authentication,
            @PathVariable long employeeId, @RequestParam(required = false) String cycleId) throws java.io.IOException {
        JsonNode record = service.record(authentication, employeeId, cycleId);
        String slug = PerformancePdfExport.safeFileSlug(record.path("name").asText(""), "employee-" + employeeId);
        return binary("kpis-" + slug + ".xlsx",
                MediaType.parseMediaType("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"),
                PerformanceKpiExport.workbook(record));
    }

    @PostMapping("/employees/{employeeId}/jd-email") public Object emailJobDescription(Authentication authentication,
            @PathVariable long employeeId, @RequestBody EmailJd request) {
        return service.emailJobDescription(authentication, employeeId, request.to(), request.note(), request.recipientName(), request.version());
    }

    @PostMapping("/employees/{employeeId}/{action}") public Object action(Authentication authentication,
            @PathVariable long employeeId, @PathVariable String action, @RequestBody Change change) {
        ObjectNode result = service.act(authentication, employeeId, action, change.revision(), required(change.values()));
        boolean isPublished = "jd-publish".equals(action) || ("jd-assign".equals(action) && change.values().path("publish").asBoolean(true));
        if (!isPublished) return result;

        if (!PerformanceWorkflow.latest(result.path("jd")).path("fields").path("documentText").asText().isBlank())
            return result.put("kpiAutoGeneration", "SKIPPED")
                    .put("kpiAutoMessage", "The uploaded JD was published without AI. Create or generate the KPI plan separately when needed.");

        JsonNode cycle = result.path("cycle");
        if (!result.path("currentCycle").asBoolean())
            return result.put("kpiAutoGeneration", "SKIPPED")
                    .put("kpiAutoMessage", "The JD was published. KPI drafts are generated for the current cycle only.");
        if (cycle.path("draft").isObject() || !PerformanceWorkflow.latest(cycle.path("approved")).isMissingNode()
                || "SUBMITTED".equals(cycle.path("status").asText()))
            return result.put("kpiAutoGeneration", "SKIPPED")
                    .put("kpiAutoMessage", "The JD was published. An existing KPI draft or approved set was kept unchanged.");

        try {
            ObjectNode kpiDraft = (ObjectNode) drafts.generate(authentication, employeeId, null, "kpi",
                    PerformanceWorkflow.object());
            kpiDraft.put("custom", false);
            ObjectNode saved = service.act(authentication, employeeId, "kpi-save",
                    result.path("revision").asLong(), kpiDraft);
            return saved.put("kpiAutoGeneration", "GENERATED")
                    .put("kpiAutoMessage", "A KPI draft was generated for this cycle. Review the measures and confirm targets before submitting it.");
        } catch (org.springframework.web.server.ResponseStatusException exception) {
            String reason = exception.getReason() == null ? "AI KPI generation is unavailable." : exception.getReason();
            return result.put("kpiAutoGeneration", "FAILED")
                    .put("kpiAutoMessage", "The JD was published, but KPI generation failed: " + reason);
        }
    }

    @GetMapping("/library") public Object library(Authentication authentication) {
        return service.library(authentication);
    }

    @PutMapping("/library/{roleId}") public Object library(Authentication authentication,
            @PathVariable String roleId, @RequestBody LibraryChange change) {
        return service.updateLibrary(authentication, roleId, change.revision(), change.publish(), required(change.fields()));
    }

    @PostMapping("/library/{roleId}/email") public Object emailMasterJobDescription(Authentication authentication,
            @PathVariable String roleId, @RequestBody EmailJd request) {
        return service.emailMasterJobDescription(authentication, roleId, request.to(), request.note(), request.recipientName(), request.version());
    }

    @PostMapping("/library/create-role") public Object createRole(Authentication authentication,
            @RequestBody JsonNode request) {
        return service.createRoleAndJobDescription(authentication, required(request));
    }

    @PostMapping("/library/{roleId}/assign") public Object assignMasterJobDescription(Authentication authentication,
            @PathVariable String roleId, @RequestBody AssignJd request) {
        return service.assignMasterJobDescription(authentication, roleId, request.employeeIds(),
                request.publish() == null || Boolean.TRUE.equals(request.publish()),
                Boolean.TRUE.equals(request.sendEmail()), request.note(), request.version());
    }

    @DeleteMapping("/library/{roleId}") public Object deleteLibrary(Authentication authentication,
            @PathVariable String roleId, @RequestBody DeleteLibrary request) {
        return service.deleteLibrary(authentication, roleId, request.revision());
    }

    @GetMapping("/kpi-templates") public Object kpiTemplates(Authentication authentication) {
        return service.kpiTemplates(authentication);
    }

    @GetMapping("/kpi-templates/{roleId}") public Object kpiTemplate(Authentication authentication,
            @PathVariable String roleId) {
        return service.kpiTemplate(authentication, roleId);
    }

    @PutMapping("/kpi-templates/{roleId}") public Object saveKpiTemplate(Authentication authentication,
            @PathVariable String roleId, @RequestBody JsonNode request) {
        JsonNode body = required(request);
        long revision = body.hasNonNull("revision") ? body.path("revision").asLong(-1) : -1;
        return service.saveKpiTemplate(authentication, roleId, revision, body);
    }

    @DeleteMapping("/kpi-templates/{roleId}") public Object deleteKpiTemplate(Authentication authentication,
            @PathVariable String roleId, @RequestParam(defaultValue = "0") long revision) {
        return service.deleteKpiTemplate(authentication, roleId, revision);
    }

    @GetMapping("/settings") public Object settings(Authentication authentication) {
        return service.settings(authentication);
    }

    @PutMapping("/settings") public Object settings(Authentication authentication, @RequestBody Change change) {
        return service.updateSettings(authentication, change.revision(), required(change.values()));
    }

    @GetMapping("/archive") public Object archive(Authentication authentication,
            @RequestParam(required = false) Long id, @RequestParam(required = false) Long employeeId) {
        return service.archive(authentication, id, employeeId);
    }

    @PostMapping("/draft/{type}") public Object generate(Authentication authentication, @PathVariable String type,
            @RequestParam(required = false) Long employeeId, @RequestParam(required = false) String roleId,
            @RequestBody JsonNode body) {
        return drafts.generate(authentication, employeeId, roleId, type, required(body));
    }

    @PostMapping(value = "/upload", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public Map<String, String> upload(Authentication authentication, @RequestPart MultipartFile file,
                                      @RequestParam(required = false) Long employeeId,
                                      @RequestParam(required = false) String roleId) {
        return Map.of("text", drafts.extract(authentication, employeeId, roleId, file));
    }

    @GetMapping("/library/{roleId}/pdf") public ResponseEntity<byte[]> exportMasterJdPdf(Authentication authentication,
            @PathVariable String roleId, @RequestParam(required = false) Integer version,
            @RequestParam(defaultValue = "false") boolean draft) {
        JsonNode master = service.masterJdDocument(authentication, roleId, version, draft);
        String slug = PerformancePdfExport.safeFileSlug(master.path("roleName").asText(""), roleId);
        String suffix = draft ? "-draft" : "-v" + master.path("version").asText("1");
        return binary("jd-" + slug + suffix + ".pdf", MediaType.APPLICATION_PDF,
                PerformancePdfExport.masterJdPdf(master, service.branding(authentication)));
    }

    @GetMapping("/report.xlsx") public ResponseEntity<byte[]> reportExcel(Authentication authentication) throws java.io.IOException {
        JsonNode data = service.overview(authentication);
        String slug = PerformancePdfExport.safeFileSlug(data.path("company").asText(""), "performance");
        return binary("performance-overview-" + slug + ".xlsx",
                MediaType.parseMediaType("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"),
                PerformanceKpiExport.overviewWorkbook(data));
    }

    @GetMapping("/report.csv") public ResponseEntity<byte[]> report(Authentication authentication) {
        JsonNode data = service.overview(authentication);
        StringBuilder csv = new StringBuilder("Employee,Department,JD status,KPI status,Next update,Overdue,Review status,Final rating\r\n");
        for (JsonNode row : data.path("employees")) {
            csv.append(String.join(",", List.of("name", "department", "jdStatus", "kpiStatus", "nextUpdate",
                    "overdue", "reviewStatus", "finalRating").stream().map(k -> csv(row.path(k).asText())).toList()));
            csv.append("\r\n");
        }
        return file("performance-overview.csv", MediaType.parseMediaType("text/csv;charset=UTF-8"), csv.toString());
    }

    @GetMapping("/employees/{employeeId}/document") public ResponseEntity<byte[]> document(
            Authentication authentication, @PathVariable long employeeId, @RequestParam(required = false) String cycleId) {
        JsonNode record = service.record(authentication, employeeId, cycleId);
        String slug = PerformancePdfExport.safeFileSlug(record.path("name").asText(""), "employee-" + employeeId);
        return binary("performance-" + slug + ".pdf", MediaType.APPLICATION_PDF,
                PerformancePdfExport.employeePerformancePdf(record, service.branding(authentication)));
    }

    @GetMapping("/self-assign-settings")
    public Object getSelfAssignSettings(Authentication authentication) {
        return service.getSelfAssignSettings(authentication);
    }

    @PutMapping("/self-assign-settings")
    public Object saveSelfAssignSettings(Authentication authentication, @RequestBody JsonNode body) {
        return service.saveSelfAssignSettings(authentication, required(body));
    }

    private static JsonNode required(JsonNode node) {
        if (node == null || !node.isObject()) throw PerformanceWorkflow.invalid("A request object is required.");
        return node;
    }

    private static String csv(String input) {
        String safe = input;
        String leading = input.stripLeading();
        if (!leading.isEmpty() && "=+-@".indexOf(leading.charAt(0)) >= 0) safe = "'" + safe;
        return "\"" + safe.replace("\"", "\"\"") + "\"";
    }

    private static ResponseEntity<byte[]> file(String name, MediaType type, String value) {
        return binary(name, type, value.getBytes(StandardCharsets.UTF_8));
    }

    private static ResponseEntity<byte[]> binary(String name, MediaType type, byte[] bytes) {
        return ResponseEntity.ok().contentType(type).cacheControl(CacheControl.noStore())
                .header(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.attachment().filename(name).build().toString())
                .header("X-Content-Type-Options", "nosniff")
                .body(bytes);
    }
}
