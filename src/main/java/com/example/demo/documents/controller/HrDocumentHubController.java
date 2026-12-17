package com.example.demo.documents.controller;

import com.example.demo.common.context.AccessScopeContext;
import com.example.demo.common.context.CompanyContext;
import com.example.demo.documents.service.DocumentExpiryService;
import com.example.demo.documents.service.HrLetterPdfService;
import com.example.demo.documents.service.HrSignatureService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.http.CacheControl;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/documents/hub")
@RequiredArgsConstructor
@Tag(name = "HR Documents & Expiry Hub")
public class HrDocumentHubController {

    private final DocumentExpiryService expiryService;
    private final HrLetterPdfService letterService;
    private final HrSignatureService signatureService;

    @GetMapping("/expiry")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN', 'ENTERPRISE_ADMIN', 'BRANCH_ADMIN', 'HR_MANAGER', 'DEPARTMENT_MANAGER')")
    @Operation(summary = "UAE & Compliance Document Expiry Tracker dashboard")
    public ResponseEntity<DocumentExpiryService.ExpiryDashboard> expiryDashboard(
            @RequestParam(defaultValue = "90") int windowDays) {
        return ResponseEntity.ok(expiryService.getDashboard(windowDays));
    }

    @PostMapping("/expiry/quick-add")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN', 'ENTERPRISE_ADMIN', 'BRANCH_ADMIN', 'HR_MANAGER')")
    @Operation(summary = "Track a new employee compliance document with expiry date")
    public ResponseEntity<DocumentExpiryService.ExpiryItem> quickAddDocument(
            @RequestBody DocumentExpiryService.QuickAddRequest request) {
        return ResponseEntity.ok(expiryService.quickAdd(request));
    }

    @PostMapping("/expiry/{documentId}/remind")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN', 'ENTERPRISE_ADMIN', 'BRANCH_ADMIN', 'HR_MANAGER')")
    @Operation(summary = "Send immediate in-app and branded email expiry alert to HR and the employee")
    public ResponseEntity<Map<String, Object>> sendReminder(@PathVariable Long documentId) {
        return ResponseEntity.ok(expiryService.sendManualReminder(documentId));
    }

    @PostMapping("/expiry/run-reminders")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN', 'ENTERPRISE_ADMIN', 'BRANCH_ADMIN', 'HR_MANAGER')")
    @Operation(summary = "Run due document expiry reminders immediately for the active company")
    public ResponseEntity<Map<String, Object>> runDueReminders() {
        Long companyId = activeCompanyId();
        int alerted = companyId != null ? expiryService.runDailyRemindersForCompany(companyId) : 0;
        return ResponseEntity.ok(Map.of("alerted", alerted, "message", "Processed " + alerted + " due document reminder(s)."));
    }

    @GetMapping("/signatories")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN', 'ENTERPRISE_ADMIN', 'BRANCH_ADMIN', 'HR_MANAGER')")
    @Operation(summary = "List HR signatories available in the active company")
    public ResponseEntity<List<HrSignatureService.HrSignatoryOption>> listSignatories() {
        return ResponseEntity.ok(signatureService.listHrSignatories(activeCompanyId()));
    }

    @GetMapping("/signatories/{hrEmployeeId}/readiness")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN', 'ENTERPRISE_ADMIN', 'BRANCH_ADMIN', 'HR_MANAGER')")
    @Operation(summary = "Verify Organization Logo and selected HR's Signature Document before letter generation")
    public ResponseEntity<HrSignatureService.SignatoryReadiness> checkSignatoryReadiness(
            @PathVariable Long hrEmployeeId) {
        return ResponseEntity.ok(signatureService.checkReadiness(hrEmployeeId, activeCompanyId()));
    }

    @PostMapping("/letters/generate")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN', 'ENTERPRISE_ADMIN', 'BRANCH_ADMIN', 'HR_MANAGER')")
    @Operation(summary = "Generate a branded PDF HR letter (Offer Letter, Salary Certificate, NOC, Experience Letter)")
    public ResponseEntity<byte[]> generateLetter(
            @RequestBody HrLetterPdfService.LetterRequest request) {
        HrLetterPdfService.GeneratedLetter result = letterService.generate(request);
        return ResponseEntity.ok()
                .contentType(MediaType.APPLICATION_PDF)
                .cacheControl(CacheControl.noStore())
                .header("X-Content-Type-Options", "nosniff")
                .header(HttpHeaders.CONTENT_DISPOSITION,
                        ContentDisposition.attachment().filename(result.filename()).build().toString())
                .body(result.pdfBytes());
    }

    @PostMapping("/letters/email")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN', 'ENTERPRISE_ADMIN', 'BRANCH_ADMIN', 'HR_MANAGER')")
    @Operation(summary = "Generate a branded PDF HR letter and email it directly to the employee")
    public ResponseEntity<Map<String, Object>> emailLetter(
            @RequestBody HrLetterPdfService.EmailLetterRequest request) {
        return ResponseEntity.ok(letterService.emailToEmployee(request));
    }

    private static Long activeCompanyId() {
        AccessScopeContext.ScopeData scope = AccessScopeContext.get();
        if (scope != null && scope.getFilterCompanyId() != null) {
            return scope.getFilterCompanyId();
        }
        return CompanyContext.get();
    }
}
