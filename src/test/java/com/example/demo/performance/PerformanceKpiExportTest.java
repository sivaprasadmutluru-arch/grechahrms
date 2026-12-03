package com.example.demo.performance;

import com.fasterxml.jackson.databind.node.ObjectNode;
import org.apache.poi.ss.usermodel.CellType;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.junit.jupiter.api.Test;
import org.springframework.security.core.Authentication;
import org.springframework.web.server.ResponseStatusException;
import java.io.ByteArrayInputStream;
import static com.example.demo.performance.PerformanceWorkflow.object;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class PerformanceKpiExportTest {
 ObjectNode record(){
  var r=object().put("name","Test Employee").put("company","Test Company").put("employeeCode","E-101")
    .put("designation","HR Manager").put("department","HR").put("manager","HR Director");
  r.putObject("settings").put("id","cycle-2026").put("start","2026-10-01").put("end","2026-12-31");
  r.putObject("cycle").put("status","DRAFT");r.putObject("jd").put("purpose","Private JD content must not be exported");
  return r;
 }
 ObjectNode plan(String description){var p=object().put("custom",true);p.putArray("items").addObject().put("description",description).put("target","Agreed target").put("weight",100);return p;}
 @Test void draftExportLabelsUnapprovedContentAndUsesLiteralCells() throws Exception {
  var r=record();((ObjectNode)r.path("cycle")).set("draft",plan("=1+1"));
  try(var book=new XSSFWorkbook(new ByteArrayInputStream(PerformanceKpiExport.workbook(r)))){
   var sheet=book.getSheet("KPIs");assertEquals("Test Employee",sheet.getRow(0).getCell(1).getStringCellValue());
   assertEquals("DRAFT (not approved)",sheet.getRow(7).getCell(1).getStringCellValue());
   assertEquals("=1+1",sheet.getRow(11).getCell(1).getStringCellValue());assertEquals(CellType.STRING,sheet.getRow(11).getCell(1).getCellType());
   StringBuilder text=new StringBuilder();sheet.forEach(row->row.forEach(cell->text.append(cell.toString())));
   assertFalse(text.toString().contains("Private JD content"));
  }
 }
 @Test void approvedVersionTakesPriorityOverDraft() throws Exception {
  var r=record();var cycle=(ObjectNode)r.path("cycle");cycle.set("draft",plan("Unapproved change"));
  cycle.putObject("approved").putArray("versions").add(plan("Approved KPI").put("version",3));
  try(var book=new XSSFWorkbook(new ByteArrayInputStream(PerformanceKpiExport.workbook(r)))){
   var sheet=book.getSheetAt(0);assertEquals("APPROVED",sheet.getRow(7).getCell(1).getStringCellValue());
   assertEquals("3",sheet.getRow(8).getCell(1).getStringCellValue());assertEquals("Approved KPI",sheet.getRow(11).getCell(1).getStringCellValue());
  }
 }
 @Test void noVisibleKpisCannotExport(){assertThrows(ResponseStatusException.class,()->PerformanceKpiExport.workbook(record()));}
 @Test void scheduleAndExtensionAuditAreExportedAsLiteralText() throws Exception {
  var r=record();var p=plan("Delivery");((ObjectNode)p.path("items").get(0))
    .put("startDate","2026-11-01").put("deadline","2026-12-20").put("originalDeadline","2026-11-10")
    .put("previousDeadline","2026-12-01").put("extensionReason","=not a formula");
  ((ObjectNode)r.path("cycle")).set("draft",p);
  try(var book=new XSSFWorkbook(new ByteArrayInputStream(PerformanceKpiExport.workbook(r)))){
   var row=book.getSheetAt(0).getRow(11);
   assertEquals("2026-11-01",row.getCell(4).getStringCellValue());assertEquals("2026-12-20",row.getCell(5).getStringCellValue());
   assertEquals("2026-11-10",row.getCell(6).getStringCellValue());assertEquals("2026-12-01",row.getCell(7).getStringCellValue());
   assertEquals("=not a formula",row.getCell(8).getStringCellValue());assertEquals(CellType.STRING,row.getCell(8).getCellType());
  }
 }
 @Test void endpointUsesPermissionFilteredRecordAndSelectedCycle() throws Exception {
  var service=mock(PerformanceService.class);var auth=mock(Authentication.class);var r=record();((ObjectNode)r.path("cycle")).set("draft",plan("Visible KPI"));
  when(service.record(auth,101L,"cycle-2026")).thenReturn(r);
  var response=new PerformanceController(service,mock(PerformanceDrafts.class)).exportKpis(auth,101L,"cycle-2026");
  verify(service).record(auth,101L,"cycle-2026");assertTrue(response.getHeaders().getCacheControl().contains("no-store"));
  assertTrue(response.getHeaders().getContentType().toString().contains("spreadsheetml.sheet"));assertTrue(response.getBody().length>0);
 }
 @Test void unauthorizedRecordCannotExport() {
  var service=mock(PerformanceService.class);var auth=mock(Authentication.class);
  when(service.record(auth,101L,null)).thenThrow(PerformanceAccess.denied());
  assertThrows(ResponseStatusException.class,()->new PerformanceController(service,mock(PerformanceDrafts.class)).exportKpis(auth,101L,null));
 }
}
