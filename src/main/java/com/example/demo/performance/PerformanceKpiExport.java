package com.example.demo.performance;

import com.fasterxml.jackson.databind.JsonNode;
import org.apache.poi.ss.usermodel.*;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import java.io.ByteArrayOutputStream;
import java.io.IOException;

/** Uses only the permission-filtered record; employee drafts are never reloaded for exports. */
final class PerformanceKpiExport {
    private PerformanceKpiExport() {}

    static byte[] workbook(JsonNode record) throws IOException {
        JsonNode cycle=record.path("cycle");
        JsonNode approved=PerformanceWorkflow.latest(cycle.path("approved"));
        boolean isApproved=!approved.isMissingNode();
        JsonNode plan=isApproved?approved:cycle.path("draft");
        if (!plan.path("items").isArray() || plan.path("items").isEmpty())
            throw PerformanceWorkflow.invalid("No KPIs are available to export for this employee and cycle.");
        try (var book=new XSSFWorkbook();var output=new ByteArrayOutputStream()) {
            Sheet sheet=book.createSheet("KPIs");
            Font bold=book.createFont();bold.setBold(true);
            CellStyle heading=book.createCellStyle();heading.setFont(bold);
            heading.setFillForegroundColor(IndexedColors.LIGHT_CORNFLOWER_BLUE.getIndex());heading.setFillPattern(FillPatternType.SOLID_FOREGROUND);
            CellStyle wrapped=book.createCellStyle();wrapped.setWrapText(true);wrapped.setVerticalAlignment(VerticalAlignment.TOP);
            String status=isApproved?"APPROVED":cycle.path("status").asText("DRAFT")+" (not approved)";
            String[][] metadata={{"Employee KPIs",record.path("name").asText()},
                    {"Company",record.path("company").asText()},{"Employee ID",record.path("employeeCode").asText()},
                    {"Job position",record.path("designation").asText()},{"Department",record.path("department").asText()},
                    {"Reporting manager",record.path("manager").asText()},
                    {"Cycle",record.path("settings").path("start").asText()+" to "+record.path("settings").path("end").asText()},
                    {"KPI status",status},{"Approved version",isApproved?plan.path("version").asText():"Not approved"}};
            int index=0;
            for(String[] values:metadata){Row row=sheet.createRow(index++);row.createCell(0).setCellValue(values[0]);row.getCell(0).setCellStyle(heading);row.createCell(1).setCellValue(values[1]);}
            Row header=sheet.createRow(++index);
            String[] names={"#","KPI","Target / measure","Weight (%)","Start date","Deadline","Original deadline","Extended from","Extension reason"};
            for(int column=0;column<names.length;column++){Cell cell=header.createCell(column);cell.setCellValue(names[column]);cell.setCellStyle(heading);}
            int number=0;
            for(JsonNode item:plan.path("items")){
                Row row=sheet.createRow(++index);row.setHeightInPoints(60);
                row.createCell(0).setCellValue(++number);
                // Explicit string cells keep user content literal, including text starting with '='.
                row.createCell(1).setCellValue(item.path("description").asText());
                row.createCell(2).setCellValue(item.path("target").asText());
                row.createCell(3).setCellValue(plan.path("custom").asBoolean()?item.path("weight").asText():"Not weighted");
                row.createCell(4).setCellValue(item.path("startDate").asText(record.path("settings").path("start").asText()));
                row.createCell(5).setCellValue(item.path("deadline").asText(record.path("settings").path("end").asText()));
                row.createCell(6).setCellValue(item.path("originalDeadline").asText(row.getCell(5).getStringCellValue()));
                row.createCell(7).setCellValue(item.path("previousDeadline").asText());
                row.createCell(8).setCellValue(item.path("extensionReason").asText());
                for(int column=1;column<9;column++)row.getCell(column).setCellStyle(wrapped);
            }
            sheet.setColumnWidth(0,24*256);sheet.setColumnWidth(1,55*256);sheet.setColumnWidth(2,60*256);sheet.setColumnWidth(3,18*256);
            for(int column=4;column<8;column++)sheet.setColumnWidth(column,18*256);
            sheet.setColumnWidth(8,55*256);
            sheet.createFreezePane(0,11);sheet.setAutobreaks(true);
            sheet.getPrintSetup().setLandscape(true);sheet.getPrintSetup().setFitWidth((short)1);sheet.setFitToPage(true);
            book.write(output);return output.toByteArray();
        }
    }
}
