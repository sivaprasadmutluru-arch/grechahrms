package com.example.demo.attendance.service;

import com.example.demo.attendance.dto.AttendanceRequest;
import com.example.demo.attendance.entity.Attendance;
import java.time.*;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

class ManualAttendanceSourcesTest {
    private AttendanceRequest request() {
        var request = new AttendanceRequest(); request.setAttendanceDate(LocalDate.of(2026,12,4));
        request.setCheckIn(LocalTime.of(9,2)); return request;
    }
    @Test void newManualEntryIsExplicitlyLabelledWithoutInventingAnAbsentCheckout() {
        var attendance = new Attendance(); ManualAttendanceSources.apply(attendance,request());
        assertEquals("manual",attendance.getClockInSource()); assertNull(attendance.getClockOutSource());
    }
    @Test void unchangedWebPunchKeepsItsSourceAndLocation() {
        var request = request(); var attendance = new Attendance(); attendance.setId(1L);
        attendance.setAttendanceDate(request.getAttendanceDate()); attendance.setCheckIn(request.getCheckIn());
        attendance.setCheckInDate(request.getAttendanceDate());
        attendance.setClockInSource("web"); attendance.setCheckInAddress("Captured address");
        ManualAttendanceSources.apply(attendance,request);
        assertEquals("web",attendance.getClockInSource()); assertEquals("Captured address",attendance.getCheckInAddress());
    }
    @Test void changedPunchIsManualAndDoesNotClaimTheOldGpsOrTimestamp() {
        var attendance = new Attendance(); attendance.setId(1L); attendance.setAttendanceDate(request().getAttendanceDate());
        attendance.setCheckIn(LocalTime.of(10,0)); attendance.setClockInSource("mobile");
        attendance.setCheckInAddress("Old address"); attendance.setCheckInLatitude(25.0); attendance.setCheckInUtc(Instant.now());
        ManualAttendanceSources.apply(attendance,request());
        assertEquals("manual",attendance.getClockInSource()); assertNull(attendance.getCheckInAddress());
        assertNull(attendance.getCheckInLatitude()); assertNull(attendance.getCheckInUtc());
    }
    @Test void addingManualCheckoutDoesNotRelabelTheOriginalWebCheckIn() {
        var request = request(); request.setCheckOut(LocalTime.of(18,0));
        var attendance = new Attendance(); attendance.setId(1L); attendance.setAttendanceDate(request.getAttendanceDate());
        attendance.setCheckIn(request.getCheckIn()); attendance.setClockInSource("web");
        ManualAttendanceSources.apply(attendance,request);
        assertEquals("web",attendance.getClockInSource()); assertEquals("manual",attendance.getClockOutSource());
    }
}
