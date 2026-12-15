package com.example.demo.performance;

import com.fasterxml.jackson.databind.JsonNode;
import org.apache.poi.ss.usermodel.BorderStyle;
import org.apache.poi.ss.usermodel.Cell;
import org.apache.poi.ss.usermodel.FillPatternType;
import org.apache.poi.ss.usermodel.HorizontalAlignment;
import org.apache.poi.ss.usermodel.Row;
import org.apache.poi.ss.usermodel.VerticalAlignment;
import org.apache.poi.ss.util.CellRangeAddress;
import org.apache.poi.xssf.usermodel.XSSFCellStyle;
import org.apache.poi.xssf.usermodel.XSSFColor;
import org.apache.poi.xssf.usermodel.XSSFFont;
import org.apache.poi.xssf.usermodel.XSSFSheet;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.Locale;

/**
 * Generates executive-formatted branded Excel (.xlsx) exports for Employee KPIs and Performance Overview.
 * Uses only permission-filtered JSON records; employee drafts and JDs are never leaked across scopes.
 */
final class PerformanceKpiExport {

    private static final DateTimeFormatter DISPLAY_DATE = DateTimeFormatter.ofPattern("d MMM yyyy", Locale.ENGLISH);

    private PerformanceKpiExport() {}

    static byte[] workbook(JsonNode record) throws IOException {
        JsonNode cycle = record.path("cycle");
        JsonNode approved = PerformanceWorkflow.latest(cycle.path("approved"));
        boolean isApproved = !approved.isMissingNode();
        JsonNode plan = isApproved ? approved : cycle.path("draft");
        if (!plan.path("items").isArray() || plan.path("items").isEmpty()) {
            throw PerformanceWorkflow.invalid("No KPIs are available to export for this employee and cycle.");
        }

        try (var book = new XSSFWorkbook(); var output = new ByteArrayOutputStream()) {
            Palette p = new Palette(book);
            XSSFSheet sheet = book.createSheet("KPIs");
            sheet.setDisplayGridlines(true);

            String company = textOr(record.path("company").asText(""), "GrechaHR");
            String empName = textOr(record.path("name").asText(""), "Employee");
            String cycleStart = record.path("settings").path("start").asText("");
            String cycleEnd = record.path("settings").path("end").asText("");
            String cycleLabel = cycleStart + " to " + cycleEnd;
            String kpiStatus = isApproved
                    ? (approved.has("acknowledgement") ? "ACKNOWLEDGED" : "APPROVED")
                    : cycle.path("status").asText("DRAFT") + " (not approved)";
            String approvedVersion = isApproved ? plan.path("version").asText("1") : "Not approved";

            JsonNode review = cycle.path("review");
            boolean reviewVisible = review.isObject() && review.hasNonNull("status") && !review.path("status").asText("").isBlank();
            String finalRatingSummary = reviewVisible && review.hasNonNull("finalRating")
                    ? review.path("finalRating").asText() + " / 3"
                    + (review.hasNonNull("score") ? String.format(Locale.ENGLISH, " (Score %.2f)", review.path("score").asDouble()) : "")
                    : (reviewVisible ? PerformancePdfExport.friendlyStatus(review.path("status").asText("")) : "Pending");

            int totalCols = 12;

            // Row 0: Navy Branded Title Banner
            Row bannerRow = sheet.createRow(0);
            bannerRow.setHeightInPoints(30);
            for (int c = 0; c < totalCols; c++) {
                Cell cell = bannerRow.createCell(c);
                cell.setCellStyle(p.banner);
            }
            bannerRow.getCell(0).setCellValue(company + "  |  Employee KPI Plan — " + empName);
            sheet.addMergedRegion(new CellRangeAddress(0, 0, 0, totalCols - 1));

            // Row 1: Subtitle strip
            Row subRow = sheet.createRow(1);
            subRow.setHeightInPoints(20);
            for (int c = 0; c < totalCols; c++) {
                Cell cell = subRow.createCell(c);
                cell.setCellStyle(p.subtitle);
            }
            subRow.getCell(0).setCellValue("Performance Cycle: " + cycleLabel
                    + "   ·   Generated: " + DISPLAY_DATE.format(LocalDate.now(PerformanceWorkflow.ZONE))
                    + "   ·   GrechaHR");
            sheet.addMergedRegion(new CellRangeAddress(1, 1, 0, totalCols - 1));

            // Rows 2..6: Clean 2-column-pair Metadata Card (Label | Value | Label | Value)
            String[][] metaRows = {
                    {"Employee", empName, "Employee ID", textOr(record.path("employeeCode").asText(""), "—")},
                    {"Company", company, "Department", textOr(record.path("department").asText(""), "—")},
                    {"Job Position", textOr(record.path("designation").asText(""), "—"), "Reporting Manager", textOr(record.path("manager").asText(""), "Unassigned")},
                    {"Performance Cycle", cycleLabel, "KPI Status", kpiStatus},
                    {"Approved Version", approvedVersion, "Final Review", finalRatingSummary}
            };
            int rowIdx = 2;
            for (String[] pair : metaRows) {
                Row r = sheet.createRow(rowIdx);
                r.setHeightInPoints(22);
                setMetaPair(sheet, r, 0, 1, 3, pair[0], pair[1], p, false);
                boolean isStatusCell = "KPI Status".equals(pair[2]);
                setMetaPair(sheet, r, 4, 5, totalCols - 1, pair[2], pair[3], p, isStatusCell);
                rowIdx++;
            }

            // Row 7: Blank spacer
            Row spacer = sheet.createRow(rowIdx++);
            spacer.setHeightInPoints(10);

            // Row 8: Table Header
            int headerRowIdx = rowIdx++;
            Row header = sheet.createRow(headerRowIdx);
            header.setHeightInPoints(26);
            String[] columns = {
                    "#",
                    "KPI Description",
                    "Target / Measure",
                    "Weight (%)",
                    "Start Date",
                    "Deadline",
                    "Latest Progress",
                    "Latest Update / Blocker",
                    "Original Deadline",
                    "Extended From",
                    "Extension Reason",
                    "Review Rating"
            };
            for (int c = 0; c < columns.length; c++) {
                Cell cell = header.createCell(c);
                cell.setCellValue(columns[c]);
                cell.setCellStyle(c == 0 || c == 3 || c == 4 || c == 5 || c == 6 || c == 8 || c == 9 || c == 11
                        ? p.tableHeaderCenter : p.tableHeaderLeft);
            }

            JsonNode progressLog = cycle.path("progress");
            int planVersion = isApproved ? plan.path("version").asInt(-1) : -1;
            JsonNode reviewRatings = reviewVisible ? review.path("ratings") : PerformanceWorkflow.object();

            int number = 0;
            for (JsonNode item : plan.path("items")) {
                number++;
                Row row = sheet.createRow(rowIdx++);
                boolean zebra = (number % 2 == 0);
                XSSFCellStyle textStyle = zebra ? p.bodyWrapZebra : p.bodyWrap;
                XSSFCellStyle centerStyle = zebra ? p.bodyCenterZebra : p.bodyCenter;

                String description = item.path("description").asText("");
                String target = item.path("target").asText("");
                String weight = plan.path("custom").asBoolean() ? item.path("weight").asText("") : "Equal";
                String startDate = item.path("startDate").asText(cycleStart);
                String deadline = item.path("deadline").asText(cycleEnd);
                String originalDeadline = item.path("originalDeadline").asText(deadline);
                String previousDeadline = item.path("previousDeadline").asText("");
                String extensionReason = item.path("extensionReason").asText("");

                JsonNode latestProg = PerformancePdfExport.latestProgressForItem(progressLog, item.path("id").asText(""), planVersion);
                String progressStatusCode = latestProg != null ? latestProg.path("status").asText("") : "";
                boolean showPct = record.path("settings").path("showProgressPercentage").asBoolean(true);
                String customLabel = latestProg != null ? latestProg.path("statusLabel").asText("") : "";
                if (customLabel.isBlank() && latestProg != null) {
                    customLabel = PerformanceWorkflow.progressStatusLabel(record.path("settings"), progressStatusCode);
                }
                String pctSuffix = !showPct ? "" : ((latestProg != null && latestProg.hasNonNull("progressPercent"))
                        ? " (" + latestProg.path("progressPercent").asInt() + "%)"
                        : ("COMPLETED".equals(progressStatusCode) ? " (100%)" : ""));
                String progressLabel = latestProg != null
                        ? (customLabel.isBlank() ? PerformancePdfExport.friendlyStatus(progressStatusCode) : customLabel) + pctSuffix
                        : (isApproved ? "No updates yet" : "Draft");
                String latestUpdateText = "";
                if (latestProg != null) {
                    String comment = latestProg.path("comment").asText("").strip();
                    String actorTag = PerformancePdfExport.formatActorTag(latestProg);
                    latestUpdateText = comment.isBlank() ? actorTag : (actorTag.isBlank() ? comment : comment + "\n[" + actorTag + "]");
                }

                JsonNode ratingNode = reviewRatings.path(item.path("id").asText(""));
                String ratingCellVal = ratingNode.hasNonNull("rating")
                        ? ratingNode.path("rating").asText() + " / 3"
                        : "—";

                // Explicit string cells keep user content literal, including values starting with '='.
                Cell c0 = row.createCell(0);
                c0.setCellValue(number);
                c0.setCellStyle(centerStyle);

                setTextCell(row, 1, description, textStyle);
                setTextCell(row, 2, target, textStyle);
                setTextCell(row, 3, weight, centerStyle);
                setTextCell(row, 4, startDate, centerStyle);
                setTextCell(row, 5, deadline, centerStyle);

                Cell c6 = row.createCell(6);
                c6.setCellValue(progressLabel);
                c6.setCellStyle(latestProg != null ? p.statusStyle(progressStatusCode) : centerStyle);

                setTextCell(row, 7, latestUpdateText.isBlank() ? "—" : latestUpdateText, textStyle);
                setTextCell(row, 8, originalDeadline, centerStyle);
                setTextCell(row, 9, previousDeadline, centerStyle);
                setTextCell(row, 10, extensionReason, textStyle);
                setTextCell(row, 11, ratingCellVal, centerStyle);

                row.setHeightInPoints(estimateRowHeight(
                        new String[]{description, target, latestUpdateText, extensionReason},
                        new int[]{42, 46, 38, 34}
                ));
            }

            // Column widths
            int[] widths = {6, 44, 48, 13, 14, 14, 18, 40, 16, 15, 36, 14};
            for (int c = 0; c < widths.length; c++) {
                sheet.setColumnWidth(c, widths[c] * 256);
            }

            sheet.setAutoFilter(new CellRangeAddress(headerRowIdx, Math.max(headerRowIdx, rowIdx - 1), 0, totalCols - 1));
            sheet.createFreezePane(0, headerRowIdx + 1);
            sheet.setAutobreaks(true);
            sheet.getPrintSetup().setLandscape(true);
            sheet.getPrintSetup().setFitWidth((short) 1);
            sheet.getPrintSetup().setFitHeight((short) 0);
            sheet.setFitToPage(true);

            book.write(output);
            return output.toByteArray();
        }
    }

    static byte[] overviewWorkbook(JsonNode overview) throws IOException {
        try (var book = new XSSFWorkbook(); var output = new ByteArrayOutputStream()) {
            Palette p = new Palette(book);
            XSSFSheet sheet = book.createSheet("Performance Overview");
            sheet.setDisplayGridlines(true);

            String company = textOr(overview.path("company").asText(""), "GrechaHR");
            JsonNode settings = overview.path("settings");
            String cycleLabel = settings.path("start").asText("") + " to " + settings.path("end").asText("");
            String reviewDate = settings.path("reviewDate").asText("");
            JsonNode employees = overview.path("employees");

            int total = 0, publishedJds = 0, agreedKpis = 0, overdueCount = 0, releasedReviews = 0;
            for (JsonNode row : employees) {
                total++;
                if ("PUBLISHED".equals(row.path("jdStatus").asText())) publishedJds++;
                String ks = row.path("kpiStatus").asText();
                if ("APPROVED".equals(ks) || "ACKNOWLEDGED".equals(ks)) agreedKpis++;
                if (row.path("overdue").asBoolean(false)) overdueCount++;
                if ("RELEASED".equals(row.path("reviewStatus").asText())) releasedReviews++;
            }

            int totalCols = 13;

            // Row 0: Branded Title Banner
            Row bannerRow = sheet.createRow(0);
            bannerRow.setHeightInPoints(30);
            for (int c = 0; c < totalCols; c++) bannerRow.createCell(c).setCellStyle(p.banner);
            bannerRow.getCell(0).setCellValue(company + "  |  Performance Overview Report");
            sheet.addMergedRegion(new CellRangeAddress(0, 0, 0, totalCols - 1));

            // Row 1: Subtitle
            Row subRow = sheet.createRow(1);
            subRow.setHeightInPoints(20);
            for (int c = 0; c < totalCols; c++) subRow.createCell(c).setCellStyle(p.subtitle);
            subRow.getCell(0).setCellValue("Cycle: " + cycleLabel
                    + (reviewDate.isBlank() ? "" : "   ·   Review Opens: " + reviewDate)
                    + "   ·   Generated: " + DISPLAY_DATE.format(LocalDate.now(PerformanceWorkflow.ZONE))
                    + "   ·   GrechaHR");
            sheet.addMergedRegion(new CellRangeAddress(1, 1, 0, totalCols - 1));

            // Row 2: Summary Metrics Bar
            Row summaryRow = sheet.createRow(2);
            summaryRow.setHeightInPoints(24);
            for (int c = 0; c < totalCols; c++) summaryRow.createCell(c).setCellStyle(p.metaValue);
            summaryRow.getCell(0).setCellValue("Total Employees: " + total
                    + "     |     Published JDs: " + publishedJds + " / " + total
                    + "     |     Agreed KPIs: " + agreedKpis + " / " + total
                    + "     |     Overdue Updates: " + overdueCount
                    + "     |     Reviews Released: " + releasedReviews);
            sheet.addMergedRegion(new CellRangeAddress(2, 2, 0, totalCols - 1));

            // Row 3: Blank spacer
            Row spacer = sheet.createRow(3);
            spacer.setHeightInPoints(10);

            // Row 4: Table Headers
            int headerRowIdx = 4;
            Row header = sheet.createRow(headerRowIdx);
            header.setHeightInPoints(26);
            String[] columns = {
                    "#",
                    "Employee Name",
                    "Employee ID",
                    "Job Position",
                    "Department",
                    "Reporting Manager",
                    "JD Status",
                    "KPI Status",
                    "Next Update",
                    "Overdue",
                    "Review Status",
                    "Final Rating",
                    "Score"
            };
            for (int c = 0; c < columns.length; c++) {
                Cell cell = header.createCell(c);
                cell.setCellValue(columns[c]);
                cell.setCellStyle(c == 0 || c >= 6 ? p.tableHeaderCenter : p.tableHeaderLeft);
            }

            int rowIdx = headerRowIdx + 1;
            int idx = 0;
            for (JsonNode emp : employees) {
                idx++;
                Row row = sheet.createRow(rowIdx++);
                row.setHeightInPoints(24);
                boolean zebra = (idx % 2 == 0);
                XSSFCellStyle leftStyle = zebra ? p.bodyWrapZebra : p.bodyWrap;
                XSSFCellStyle centerStyle = zebra ? p.bodyCenterZebra : p.bodyCenter;

                Cell c0 = row.createCell(0);
                c0.setCellValue(idx);
                c0.setCellStyle(centerStyle);

                setTextCell(row, 1, emp.path("name").asText(""), leftStyle);
                setTextCell(row, 2, textOr(emp.path("employeeCode").asText(""), "—"), centerStyle);
                setTextCell(row, 3, textOr(emp.path("designation").asText(""), "—"), leftStyle);
                setTextCell(row, 4, textOr(emp.path("department").asText(""), "—"), leftStyle);
                setTextCell(row, 5, textOr(emp.path("manager").asText(""), "Unassigned"), leftStyle);

                String jdStatus = emp.path("jdStatus").asText("NOT_ASSIGNED");
                setTextCell(row, 6, PerformancePdfExport.friendlyStatus(jdStatus), p.statusStyle(jdStatus));

                String kpiStatus = emp.path("kpiStatus").asText("NOT_ASSIGNED");
                setTextCell(row, 7, PerformancePdfExport.friendlyStatus(kpiStatus), p.statusStyle(kpiStatus));

                setTextCell(row, 8, textOr(emp.path("nextUpdate").asText(""), "—"), centerStyle);

                boolean overdue = emp.path("overdue").asBoolean(false);
                setTextCell(row, 9, overdue ? "Yes" : "No", overdue ? p.statusRose : centerStyle);

                String reviewStatus = emp.path("reviewStatus").asText("NOT_STARTED");
                setTextCell(row, 10, PerformancePdfExport.friendlyStatus(reviewStatus), p.statusStyle(reviewStatus));

                String finalRating = emp.hasNonNull("finalRating") ? emp.path("finalRating").asText() + " / 3" : "—";
                setTextCell(row, 11, finalRating, centerStyle);

                String score = emp.hasNonNull("score")
                        ? String.format(Locale.ENGLISH, "%.2f", emp.path("score").asDouble()) : "—";
                setTextCell(row, 12, score, centerStyle);
            }

            int[] widths = {6, 26, 15, 24, 22, 24, 16, 18, 14, 10, 16, 14, 10};
            for (int c = 0; c < widths.length; c++) {
                sheet.setColumnWidth(c, widths[c] * 256);
            }

            sheet.setAutoFilter(new CellRangeAddress(headerRowIdx, Math.max(headerRowIdx, rowIdx - 1), 0, totalCols - 1));
            sheet.createFreezePane(0, headerRowIdx + 1);
            sheet.setAutobreaks(true);
            sheet.getPrintSetup().setLandscape(true);
            sheet.getPrintSetup().setFitWidth((short) 1);
            sheet.getPrintSetup().setFitHeight((short) 0);
            sheet.setFitToPage(true);

            book.write(output);
            return output.toByteArray();
        }
    }

    private static void setMetaPair(XSSFSheet sheet, Row row, int labelCol, int valStart, int valEnd,
                                    String label, String value, Palette p, boolean statusTone) {
        Cell lbl = row.createCell(labelCol);
        lbl.setCellValue(label);
        lbl.setCellStyle(p.metaLabel);
        for (int c = valStart; c <= valEnd; c++) {
            Cell vc = row.createCell(c);
            vc.setCellStyle(statusTone ? p.statusStyle(value) : p.metaValue);
        }
        row.getCell(valStart).setCellValue(value);
        if (valEnd > valStart) {
            sheet.addMergedRegion(new CellRangeAddress(row.getRowNum(), row.getRowNum(), valStart, valEnd));
        }
    }

    private static void setTextCell(Row row, int col, String value, XSSFCellStyle style) {
        Cell cell = row.createCell(col);
        cell.setCellValue(value == null ? "" : value);
        cell.setCellStyle(style);
    }

    private static float estimateRowHeight(String[] texts, int[] charWidths) {
        int maxLines = 1;
        for (int i = 0; i < texts.length; i++) {
            String t = texts[i];
            if (t == null || t.isBlank()) continue;
            int width = Math.max(12, charWidths[i]);
            int lines = 0;
            for (String segment : t.split("\\r?\\n", -1)) {
                lines += Math.max(1, (int) Math.ceil((double) segment.length() / width));
            }
            if (lines > maxLines) maxLines = lines;
        }
        float height = Math.max(28f, maxLines * 15f + 10f);
        return Math.min(height, 180f);
    }

    private static String textOr(String value, String fallback) {
        return (value == null || value.isBlank()) ? fallback : value.strip();
    }

    private static final class Palette {
        final XSSFCellStyle banner;
        final XSSFCellStyle subtitle;
        final XSSFCellStyle metaLabel;
        final XSSFCellStyle metaValue;
        final XSSFCellStyle tableHeaderLeft;
        final XSSFCellStyle tableHeaderCenter;
        final XSSFCellStyle bodyWrap;
        final XSSFCellStyle bodyWrapZebra;
        final XSSFCellStyle bodyCenter;
        final XSSFCellStyle bodyCenterZebra;
        final XSSFCellStyle statusGreen;
        final XSSFCellStyle statusAmber;
        final XSSFCellStyle statusRose;
        final XSSFCellStyle statusNeutral;

        Palette(XSSFWorkbook wb) {
            XSSFColor navy = rgb(30, 41, 59);        // #1E293B
            XSSFColor brandBlue = rgb(37, 99, 235);  // #2563EB
            XSSFColor iceBg = rgb(239, 246, 255);    // #EFF6FF
            XSSFColor iceText = rgb(30, 58, 138);    // #1E3A8A
            XSSFColor zebraBg = rgb(248, 250, 252);  // #F8FAFC
            XSSFColor border = rgb(203, 213, 225);   // #CBD5E1
            XSSFColor slateDark = rgb(15, 23, 42);   // #0F172A
            XSSFColor slateMuted = rgb(71, 85, 105); // #475569

            XSSFFont fBanner = font(wb, 13, true, rgb(255, 255, 255));
            XSSFFont fSub = font(wb, 9, false, slateMuted);
            XSSFFont fMetaLbl = font(wb, 10, true, iceText);
            XSSFFont fMetaVal = font(wb, 10, false, slateDark);
            XSSFFont fHeader = font(wb, 10, true, rgb(255, 255, 255));
            XSSFFont fBody = font(wb, 10, false, slateDark);

            banner = style(wb, navy, fBanner, HorizontalAlignment.LEFT, VerticalAlignment.CENTER, false, null);
            subtitle = style(wb, iceBg, fSub, HorizontalAlignment.LEFT, VerticalAlignment.CENTER, false, border);
            metaLabel = style(wb, iceBg, fMetaLbl, HorizontalAlignment.LEFT, VerticalAlignment.CENTER, false, border);
            metaValue = style(wb, rgb(255, 255, 255), fMetaVal, HorizontalAlignment.LEFT, VerticalAlignment.CENTER, false, border);

            tableHeaderLeft = style(wb, brandBlue, fHeader, HorizontalAlignment.LEFT, VerticalAlignment.CENTER, true, brandBlue);
            tableHeaderCenter = style(wb, brandBlue, fHeader, HorizontalAlignment.CENTER, VerticalAlignment.CENTER, true, brandBlue);

            bodyWrap = style(wb, rgb(255, 255, 255), fBody, HorizontalAlignment.LEFT, VerticalAlignment.TOP, true, border);
            bodyWrapZebra = style(wb, zebraBg, fBody, HorizontalAlignment.LEFT, VerticalAlignment.TOP, true, border);
            bodyCenter = style(wb, rgb(255, 255, 255), fBody, HorizontalAlignment.CENTER, VerticalAlignment.TOP, true, border);
            bodyCenterZebra = style(wb, zebraBg, fBody, HorizontalAlignment.CENTER, VerticalAlignment.TOP, true, border);

            statusGreen = style(wb, rgb(220, 252, 231), font(wb, 10, true, rgb(22, 101, 52)),
                    HorizontalAlignment.CENTER, VerticalAlignment.CENTER, true, border);
            statusAmber = style(wb, rgb(254, 243, 199), font(wb, 10, true, rgb(146, 64, 14)),
                    HorizontalAlignment.CENTER, VerticalAlignment.CENTER, true, border);
            statusRose = style(wb, rgb(254, 226, 226), font(wb, 10, true, rgb(153, 27, 27)),
                    HorizontalAlignment.CENTER, VerticalAlignment.CENTER, true, border);
            statusNeutral = style(wb, rgb(241, 245, 249), font(wb, 10, false, slateMuted),
                    HorizontalAlignment.CENTER, VerticalAlignment.CENTER, true, border);
        }

        XSSFCellStyle statusStyle(String raw) {
            String key = raw == null ? "" : raw.trim().toUpperCase(Locale.ENGLISH);
            if (key.contains("APPROVED") || key.contains("ACKNOWLEDGED") || key.contains("PUBLISHED")
                    || key.contains("COMPLETED") || key.contains("ON_TRACK") || key.contains("RELEASED")) {
                return statusGreen;
            }
            if (key.contains("BLOCKED") || key.contains("OFF_TRACK") || key.contains("CHANGES_REQUESTED")) {
                return statusRose;
            }
            if (key.contains("DRAFT") || key.contains("SUBMITTED") || key.contains("AT_RISK") || key.contains("PENDING")) {
                return statusAmber;
            }
            return statusNeutral;
        }

        private static XSSFColor rgb(int r, int g, int b) {
            return new XSSFColor(new byte[]{(byte) r, (byte) g, (byte) b}, null);
        }

        private static XSSFFont font(XSSFWorkbook wb, int sizePt, boolean bold, XSSFColor color) {
            XSSFFont f = wb.createFont();
            f.setFontName("Calibri");
            f.setFontHeightInPoints((short) sizePt);
            f.setBold(bold);
            f.setColor(color);
            return f;
        }

        private static XSSFCellStyle style(XSSFWorkbook wb, XSSFColor bg, XSSFFont font,
                                           HorizontalAlignment hAlign, VerticalAlignment vAlign,
                                           boolean wrap, XSSFColor borderColor) {
            XSSFCellStyle s = wb.createCellStyle();
            s.setFont(font);
            s.setFillForegroundColor(bg);
            s.setFillPattern(FillPatternType.SOLID_FOREGROUND);
            s.setAlignment(hAlign);
            s.setVerticalAlignment(vAlign);
            s.setWrapText(wrap);
            if (borderColor != null) {
                s.setBorderTop(BorderStyle.THIN);
                s.setBorderBottom(BorderStyle.THIN);
                s.setBorderLeft(BorderStyle.THIN);
                s.setBorderRight(BorderStyle.THIN);
                s.setTopBorderColor(borderColor);
                s.setBottomBorderColor(borderColor);
                s.setLeftBorderColor(borderColor);
                s.setRightBorderColor(borderColor);
            }
            return s;
        }
    }
}
