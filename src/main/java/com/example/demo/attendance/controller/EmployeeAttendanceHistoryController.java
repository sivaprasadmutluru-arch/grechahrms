package com.example.demo.attendance.controller;

import com.example.demo.attendance.service.EmployeeAttendanceHistoryService;
import com.example.demo.attendance.service.EmployeeAttendanceHistoryExport;
import java.time.LocalDate;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/attendance/history")
@RequiredArgsConstructor
@PreAuthorize("hasRole('PLATFORM_SUPER_ADMIN')")
public class EmployeeAttendanceHistoryController {
    private final EmployeeAttendanceHistoryService history;

    @GetMapping("/employees")
    public ResponseEntity<Page<EmployeeAttendanceHistoryService.Person>> people(@RequestParam Long companyId,
            @RequestParam(defaultValue = "") String search, @RequestParam(defaultValue = "0") int page) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(history.people(companyId, search, page));
    }

    @GetMapping("/employees/{employeeId}")
    public ResponseEntity<EmployeeAttendanceHistoryService.History> history(@RequestParam Long companyId,
            @PathVariable Long employeeId, @RequestParam int year, @RequestParam(required = false) Integer month) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(history.history(companyId, employeeId, year, month));
    }

    @GetMapping("/employees/{employeeId}/export")
    public ResponseEntity<byte[]> export(@RequestParam Long companyId, @PathVariable Long employeeId,
            @RequestParam int year, @RequestParam(required = false) Integer month) throws java.io.IOException {
        var data = history.history(companyId, employeeId, year, month);
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .header("Content-Disposition", "attachment; filename=attendance-" + employeeId + "-" + year + ".xlsx")
                .header("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
                .body(EmployeeAttendanceHistoryExport.workbook(data));
    }

    @GetMapping("/employees/{employeeId}/day")
    public ResponseEntity<EmployeeAttendanceHistoryService.Details> day(@RequestParam Long companyId,
            @PathVariable Long employeeId, @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(history.details(companyId, employeeId, date));
    }
}
