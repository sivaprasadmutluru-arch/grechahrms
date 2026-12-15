package com.example.demo.attendance.service;

import com.example.demo.attendance.dto.AttendanceResponse;
import java.io.*;
import java.util.*;
import org.apache.poi.ss.usermodel.*;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;

/** Strings are written as string cells, never evaluated as spreadsheet formulas. */
public final class EmployeeAttendanceHistoryExport {
    private EmployeeAttendanceHistoryExport() {}

    public static byte[] workbook(EmployeeAttendanceHistoryService.History history) throws IOException {
        try (var workbook = new XSSFWorkbook(); var output = new ByteArrayOutputStream()) {
            Sheet sheet = workbook.createSheet("Daily attendance");
            textRow(sheet, 0, history.employee().name(), history.employee().badgeId(), history.employee().company(), "Time zone: " + history.timeZone());
            textRow(sheet, 2, "Date", "Status", "Check-in", "Checkout", "Worked hours", "Required hours", "Shift", "Check-in source", "Checkout source", "Check-in location", "Checkout location", "Correction status", "Leave / holiday");
            Map<java.time.LocalDate, AttendanceResponse> records = new HashMap<>();
            for (var record : history.records()) records.merge(record.getAttendanceDate(), record,
                    (a, b) -> a.getId() > b.getId() ? a : b);
            int row = 3;
            for (var day : history.days()) {
                var record = records.get(day.getDate());
                textRow(sheet, row++, day.getDate(), day.getDayType(), record == null ? null : record.getCheckIn(),
                        record == null ? null : record.getCheckOut(), record == null ? day.getWorkedHour() : record.getWorkedHour(),
                        record == null ? day.getMinimumHour() : record.getMinimumHour(), record == null ? day.getShiftName() : record.getShiftName(),
                        record == null ? null : source(record.getClockInSource(), record.getCheckIn() != null),
                        record == null ? null : source(record.getClockOutSource(), record.getCheckOut() != null),
                        location(record, false), location(record, true), record == null ? null : record.getRegularisationStatus(),
                        day.getLeaveTypeName() != null ? day.getLeaveTypeName() : day.getHolidayName());
            }
            sheet.createFreezePane(2, 3); sheet.setAutoFilter(new org.apache.poi.ss.util.CellRangeAddress(2, Math.max(2, row - 1), 0, 12));
            for (int i = 0; i < 13; i++) sheet.setColumnWidth(i, (i == 9 || i == 10 ? 55 : 22) * 256);
            Sheet summary = workbook.createSheet("Monthly summary");
            textRow(summary, 0, "Month", "Present", "Irregular", "Absent", "Leave", "Week off", "Holiday", "Exempt", "Missing checkout", "Worked hours");
            for (int month = 1; month <= 12; month++) {
                final int m = month;
                if (history.month() != null && history.month() != m) continue;
                var days = history.days().stream().filter(d -> d.getDate().getMonthValue() == m
                        && !List.of("future", "not_employed", "after_exit").contains(d.getDayType())).toList();
                Row r = summary.createRow(summary.getLastRowNum() + 1);
                r.createCell(0).setCellValue(java.time.Month.of(m).name());
                String[] types = {"present", "irregular", "absent", "on_leave", "weekly_off", "holiday", "exempt"};
                for (int i = 0; i < types.length; i++) { String type = types[i]; r.createCell(i + 1).setCellValue(days.stream().filter(d -> type.equals(d.getDayType())).count()); }
                r.createCell(8).setCellValue(days.stream().filter(d -> {
                    var a = records.get(d.getDate());
                    return a != null && a.getCheckIn() != null && a.getCheckOut() == null
                            && (a.isMissingCheckout() || d.getDate().isBefore(java.time.LocalDate.now(java.time.ZoneId.of(history.timeZone()))));
                }).count());
                r.createCell(9).setCellValue(days.stream().mapToDouble(d -> {
                    var a = records.get(d.getDate()); Double value = a == null ? d.getWorkedHour() : a.getWorkedHour(); return value == null ? 0 : value;
                }).sum());
            }
            for (int i = 0; i < 10; i++) summary.setColumnWidth(i, 22 * 256);
            summary.createFreezePane(1, 1);
            CellStyle hours = workbook.createCellStyle(); hours.setDataFormat(workbook.createDataFormat().getFormat("0.00"));
            for (int index = 3; index < row; index++) {
                sheet.getRow(index).getCell(4).setCellStyle(hours); sheet.getRow(index).getCell(5).setCellStyle(hours);
            }
            for (int index = 1; index <= summary.getLastRowNum(); index++) summary.getRow(index).getCell(9).setCellStyle(hours);
            CellStyle header = workbook.createCellStyle(); Font bold = workbook.createFont(); bold.setBold(true); header.setFont(bold);
            header.setFillForegroundColor(IndexedColors.LIGHT_CORNFLOWER_BLUE.getIndex()); header.setFillPattern(FillPatternType.SOLID_FOREGROUND);
            for (Cell cell : sheet.getRow(2)) cell.setCellStyle(header);
            for (Cell cell : summary.getRow(0)) cell.setCellStyle(header);
            workbook.write(output); return output.toByteArray();
        }
    }

    private static void textRow(Sheet sheet, int index, Object... values) {
        Row row = sheet.createRow(index);
        for (int i = 0; i < values.length; i++) {
            Cell cell = row.createCell(i);
            if (values[i] instanceof Number n) cell.setCellValue(n.doubleValue());
            else cell.setCellValue(Objects.toString(values[i], ""));
        }
    }
    private static String source(String source, boolean punch) {
        if (!punch) return "No punch";
        if (source == null || source.isBlank()) return "Source not recorded";
        return switch (source.toLowerCase(Locale.ROOT)) {
            case "auto_checkout" -> "Automatic checkout"; case "web" -> "Web"; case "mobile" -> "Mobile";
            case "manual" -> "Manual entry"; default -> source;
        };
    }
    private static String location(AttendanceResponse a, boolean checkout) {
        if (a == null || (checkout ? a.getCheckOut() : a.getCheckIn()) == null) return "No punch recorded";
        String address = checkout ? a.getCheckOutAddress() : a.getCheckInAddress();
        if (address != null && !address.isBlank()) return address;
        Double lat = checkout ? a.getCheckOutLatitude() : a.getCheckInLatitude(), lng = checkout ? a.getCheckOutLongitude() : a.getCheckInLongitude();
        if (lat != null && lng != null) return lat + ", " + lng + " (GPS captured)";
        return checkout && "auto_checkout".equals(a.getClockOutSource()) ? "Not captured - automatic checkout" : "Not captured";
    }
}
