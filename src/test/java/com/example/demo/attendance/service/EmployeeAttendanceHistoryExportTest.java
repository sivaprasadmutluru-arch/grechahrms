package com.example.demo.attendance.service;

import com.example.demo.attendance.dto.*;
import java.io.ByteArrayInputStream;
import java.time.*;
import java.util.List;
import org.apache.poi.ss.usermodel.CellType;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

class EmployeeAttendanceHistoryExportTest {
    @Test void exportContainsSafeTextNumericHoursSourceAndCoordinates() throws Exception {
        var day = new AttendanceCalendarDayDto(); day.setDate(LocalDate.of(2026,12,1)); day.setDayType("present");
        var first = new AttendanceResponse(); first.setId(1L); first.setAttendanceDate(day.getDate()); first.setCheckIn(LocalTime.of(9,0)); first.setWorkedHour(3.0);
        var record = new AttendanceResponse(); record.setId(2L); record.setAttendanceDate(day.getDate()); record.setCheckIn(LocalTime.of(9,0)); record.setCheckOut(LocalTime.of(18,0)); record.setWorkedHour(9.0); record.setClockOutSource("auto_checkout"); record.setCheckInLatitude(0.0); record.setCheckInLongitude(0.0);
        var person = new EmployeeAttendanceHistoryService.Person(13L,"=HYPERLINK(\"bad\")","TGC06","HR","Test company",true,null);
        var data = new EmployeeAttendanceHistoryService.History(person,2026,12,"Asia/Dubai",List.of(day),List.of(record,first));
        try (var book = new XSSFWorkbook(new ByteArrayInputStream(EmployeeAttendanceHistoryExport.workbook(data)))) {
            assertEquals(2,book.getNumberOfSheets());
            var sheet = book.getSheetAt(0);
            assertEquals(CellType.STRING,sheet.getRow(0).getCell(0).getCellType());
            assertEquals(9.0,sheet.getRow(3).getCell(4).getNumericCellValue());
            assertEquals("Source not recorded",sheet.getRow(3).getCell(7).getStringCellValue());
            assertEquals("Automatic checkout",sheet.getRow(3).getCell(8).getStringCellValue());
            assertTrue(sheet.getRow(3).getCell(9).getStringCellValue().contains("GPS captured"));
            assertEquals(9.0,book.getSheetAt(1).getRow(1).getCell(9).getNumericCellValue());
            assertNotNull(sheet.getPaneInformation());
        }
    }
}
