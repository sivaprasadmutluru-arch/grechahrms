package com.example.demo.attendance.service;

import com.example.demo.attendance.dto.AttendanceRequest;
import com.example.demo.attendance.entity.Attendance;
import java.util.Objects;

/** Label only punches actually entered/changed by the manual attendance form. */
final class ManualAttendanceSources {
    private ManualAttendanceSources() {}

    static void apply(Attendance attendance, AttendanceRequest request) {
        boolean newDay = attendance.getId() == null || !Objects.equals(attendance.getAttendanceDate(), request.getAttendanceDate());
        if (newDay || !Objects.equals(attendance.getCheckIn(), request.getCheckIn())
                || (request.getCheckInDate() != null && !Objects.equals(attendance.getCheckInDate(), request.getCheckInDate()))) {
            attendance.setClockInSource(request.getCheckIn() == null ? null : "manual");
            attendance.setCheckInUtc(null);
            attendance.setClockInDeviceName(null);
            attendance.setCheckInLatitude(null); attendance.setCheckInLongitude(null);
            attendance.setCheckInAddress(null); attendance.setCheckInAccuracyMeters(null);
            attendance.setCheckInWithinGeofence(null);
        }
        if (newDay || !Objects.equals(attendance.getCheckOut(), request.getCheckOut())
                || (request.getCheckOutDate() != null && !Objects.equals(attendance.getCheckOutDate(), request.getCheckOutDate()))) {
            attendance.setClockOutSource(request.getCheckOut() == null ? null : "manual");
            attendance.setCheckOutUtc(null);
            attendance.setClockOutDeviceName(null);
            attendance.setCheckOutLatitude(null); attendance.setCheckOutLongitude(null);
            attendance.setCheckOutAddress(null); attendance.setCheckOutAccuracyMeters(null);
            attendance.setCheckOutWithinGeofence(null);
        }
    }
}
