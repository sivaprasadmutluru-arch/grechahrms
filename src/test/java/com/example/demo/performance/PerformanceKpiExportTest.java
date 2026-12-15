package com.example.demo.performance;

import com.example.demo.base.service.BrandedEmailLayout;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.apache.poi.ss.usermodel.CellType;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.junit.jupiter.api.Test;
import org.springframework.security.core.Authentication;
import org.springframework.web.server.ResponseStatusException;

import java.io.ByteArrayInputStream;
import java.nio.charset.StandardCharsets;

import static com.example.demo.performance.PerformanceWorkflow.object;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class PerformanceKpiExportTest {

    ObjectNode record() {
        var r = object().put("name", "Test Employee").put("company", "Test Company").put("employeeCode", "E-101")
                .put("designation", "HR Manager").put("department", "HR").put("manager", "HR Director");
        r.putObject("settings").put("id", "cycle-2026").put("start", "2026-10-01").put("end", "2026-12-31");
        r.putObject("cycle").put("status", "DRAFT");
        r.putObject("jd").put("purpose", "Private JD content must not be exported");
        return r;
    }

    ObjectNode plan(String description) {
        var p = object().put("custom", true);
        p.putArray("items").addObject()
                .put("id", "kpi-1")
                .put("description", description)
                .put("target", "Agreed target")
                .put("weight", 100);
        return p;
    }

    @Test
    void draftExportLabelsUnapprovedContentAndUsesLiteralCells() throws Exception {
        var r = record();
        ((ObjectNode) r.path("cycle")).set("draft", plan("=1+1"));
        try (var book = new XSSFWorkbook(new ByteArrayInputStream(PerformanceKpiExport.workbook(r)))) {
            var sheet = book.getSheet("KPIs");
            assertTrue(sheet.getRow(0).getCell(0).getStringCellValue().contains("Test Company"));
            assertEquals("Test Employee", sheet.getRow(2).getCell(1).getStringCellValue());
            assertEquals("DRAFT (not approved)", sheet.getRow(5).getCell(5).getStringCellValue());
            // Row 8 = table header, Row 9 = first KPI row
            assertEquals("=1+1", sheet.getRow(9).getCell(1).getStringCellValue());
            assertEquals(CellType.STRING, sheet.getRow(9).getCell(1).getCellType());
            StringBuilder text = new StringBuilder();
            sheet.forEach(row -> row.forEach(cell -> text.append(cell.toString())));
            assertFalse(text.toString().contains("Private JD content"));
        }
    }

    @Test
    void approvedVersionTakesPriorityOverDraftAndIncludesLatestProgress() throws Exception {
        var r = record();
        var cycle = (ObjectNode) r.path("cycle");
        cycle.set("draft", plan("Unapproved change"));
        cycle.putObject("approved").putArray("versions").add(plan("Approved KPI").put("version", 3));
        cycle.putArray("progress").addObject()
                .put("id", "kpi-1")
                .put("version", 3)
                .put("status", "BLOCKED")
                .put("comment", "Waiting on vendor access")
                .put("actorRole", "EMPLOYEE")
                .put("actorName", "Test Employee")
                .put("date", "2026-11-15");

        try (var book = new XSSFWorkbook(new ByteArrayInputStream(PerformanceKpiExport.workbook(r)))) {
            var sheet = book.getSheetAt(0);
            assertEquals("APPROVED", sheet.getRow(5).getCell(5).getStringCellValue());
            assertEquals("3", sheet.getRow(6).getCell(1).getStringCellValue());
            assertEquals("Approved KPI", sheet.getRow(9).getCell(1).getStringCellValue());
            assertEquals("Blocked", sheet.getRow(9).getCell(6).getStringCellValue());
            assertTrue(sheet.getRow(9).getCell(7).getStringCellValue().contains("Waiting on vendor access"));
        }
    }

    @Test
    void noVisibleKpisCannotExport() {
        assertThrows(ResponseStatusException.class, () -> PerformanceKpiExport.workbook(record()));
    }

    @Test
    void scheduleAndExtensionAuditAreExportedAsLiteralText() throws Exception {
        var r = record();
        var p = plan("Delivery");
        ((ObjectNode) p.path("items").get(0))
                .put("startDate", "2026-11-01").put("deadline", "2026-12-20").put("originalDeadline", "2026-11-10")
                .put("previousDeadline", "2026-12-01").put("extensionReason", "=not a formula");
        ((ObjectNode) r.path("cycle")).set("draft", p);
        try (var book = new XSSFWorkbook(new ByteArrayInputStream(PerformanceKpiExport.workbook(r)))) {
            var row = book.getSheetAt(0).getRow(9);
            assertEquals("2026-11-01", row.getCell(4).getStringCellValue());
            assertEquals("2026-12-20", row.getCell(5).getStringCellValue());
            assertEquals("2026-11-10", row.getCell(8).getStringCellValue());
            assertEquals("2026-12-01", row.getCell(9).getStringCellValue());
            assertEquals("=not a formula", row.getCell(10).getStringCellValue());
            assertEquals(CellType.STRING, row.getCell(10).getCellType());
        }
    }

    @Test
    void overviewExcelExportsFormattedSummaryAndRows() throws Exception {
        var overview = object().put("company", "The Greater Change");
        overview.putObject("settings").put("start", "2026-10-01").put("end", "2026-12-31").put("reviewDate", "2026-12-15");
        overview.putArray("employees").addObject()
                .put("name", "Lakshmi Ravindrakumar")
                .put("employeeCode", "TGC06")
                .put("designation", "Client HR Manager")
                .put("department", "HR Department")
                .put("manager", "Poonam Dabur")
                .put("jdStatus", "PUBLISHED")
                .put("kpiStatus", "ACKNOWLEDGED")
                .put("nextUpdate", "2026-12-20")
                .put("overdue", false)
                .put("reviewStatus", "RELEASED")
                .put("finalRating", 3)
                .put("score", 2.85);

        try (var book = new XSSFWorkbook(new ByteArrayInputStream(PerformanceKpiExport.overviewWorkbook(overview)))) {
            var sheet = book.getSheet("Performance Overview");
            assertNotNull(sheet);
            assertTrue(sheet.getRow(0).getCell(0).getStringCellValue().contains("The Greater Change"));
            assertEquals("Lakshmi Ravindrakumar", sheet.getRow(5).getCell(1).getStringCellValue());
            assertEquals("Published", sheet.getRow(5).getCell(6).getStringCellValue());
            assertEquals("Acknowledged", sheet.getRow(5).getCell(7).getStringCellValue());
            assertEquals("3 / 3", sheet.getRow(5).getCell(11).getStringCellValue());
        }
    }

    @Test
    void employeeAndMasterPdfExportsProduceValidPdfDocuments() {
        var r = record();
        var jdVersion = object().put("version", 2).put("at", "2026-12-01T10:00:00Z");
        jdVersion.putObject("fields")
                .put("purpose", "Lead HR operations and partner with client leadership.")
                .put("reportingTo", "Poonam Dabur")
                .put("responsibilities", "1. Manage employee lifecycle\n2. Drive quarterly KPI cycles");
        ((ObjectNode) r.path("jd")).putArray("versions").add(jdVersion);
        ((ObjectNode) r.path("cycle")).putObject("approved").putArray("versions").add(plan("Deliver onboarding SLA").put("version", 1));

        byte[] empPdf = PerformancePdfExport.employeePerformancePdf(r, BrandedEmailLayout.simpleBranding("The Greater Change"));
        assertTrue(empPdf.length > 500);
        assertEquals("%PDF-", new String(empPdf, 0, 5, StandardCharsets.US_ASCII));

        var master = object().put("company", "The Greater Change").put("roleName", "Client HR Manager")
                .put("department", "HR Department").put("draft", false).put("version", 1).put("publishedAt", "2026-12-01T10:00:00Z");
        master.set("fields", jdVersion.path("fields"));
        byte[] masterPdf = PerformancePdfExport.masterJdPdf(master, BrandedEmailLayout.simpleBranding("The Greater Change"));
        assertTrue(masterPdf.length > 500);
        assertEquals("%PDF-", new String(masterPdf, 0, 5, StandardCharsets.US_ASCII));
    }

    @Test
    void endpointUsesPermissionFilteredRecordAndSelectedCycle() throws Exception {
        var service = mock(PerformanceService.class);
        var auth = mock(Authentication.class);
        var r = record();
        ((ObjectNode) r.path("cycle")).set("draft", plan("Visible KPI"));
        when(service.record(auth, 101L, "cycle-2026")).thenReturn(r);
        when(service.branding(auth)).thenReturn(BrandedEmailLayout.simpleBranding("Test Company"));

        var controller = new PerformanceController(service, mock(PerformanceDrafts.class));
        var response = controller.exportKpis(auth, 101L, "cycle-2026");
        verify(service).record(auth, 101L, "cycle-2026");
        assertTrue(response.getHeaders().getCacheControl().contains("no-store"));
        assertTrue(response.getHeaders().getContentType().toString().contains("spreadsheetml.sheet"));
        assertTrue(response.getBody().length > 0);

        var pdfResponse = controller.document(auth, 101L, "cycle-2026");
        assertEquals("application/pdf", pdfResponse.getHeaders().getContentType().toString());
        assertEquals("%PDF-", new String(pdfResponse.getBody(), 0, 5, StandardCharsets.US_ASCII));
    }

    @Test
    void unauthorizedRecordCannotExport() {
        var service = mock(PerformanceService.class);
        var auth = mock(Authentication.class);
        when(service.record(auth, 101L, null)).thenThrow(PerformanceAccess.denied());
        assertThrows(ResponseStatusException.class,
                () -> new PerformanceController(service, mock(PerformanceDrafts.class)).exportKpis(auth, 101L, null));
    }
}
