package com.example.demo.attendance.service;

import com.example.demo.employee.entity.Employee;
import com.example.demo.employee.repository.EmployeeRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.time.LocalDate;
import java.util.*;

/** Resolve delivery days using the same assigned/day-specific shifts as attendance. */
@Service
@RequiredArgsConstructor
public class AttendanceReportCalendar {
    private final EmployeeRepository employees;
    private final AttendanceService attendance;
    public record Window(boolean workingDay, LocalDate from, LocalDate to) {}

    @Transactional(readOnly = true)
    public Window dailyWindow(long companyId, LocalDate today) {
        List<Employee> roster=employees.findByCompanyIdAndIsActiveTrue(companyId).stream()
                .filter(e -> e.isActive() && e.getCompany()!=null && Objects.equals(e.getCompany().getId(),companyId)).toList();
        if (!working(roster,companyId,today)) return new Window(false,null,null);
        LocalDate previous=today.minusDays(1);
        // Carry forward only the block skipped because of weekly off days, not arbitrary outages.
        for (int n=0;n<6 && !working(roster,companyId,previous);n++) previous=previous.minusDays(1);
        return new Window(true,previous,today.minusDays(1));
    }

    private boolean working(List<Employee> roster,long companyId,LocalDate day) {
        boolean configured=false;
        for (Employee employee:roster) {
            var shift=attendance.shiftForDate(employee,day);
            if (shift==null || shift.getCompany()==null || !Objects.equals(shift.getCompany().getId(),companyId)) continue;
            configured=true;
            String off=shift.getWeeklyOffDays();
            if (off==null || Arrays.stream(off.split(",")).noneMatch(value -> day.getDayOfWeek().name().equalsIgnoreCase(value.strip()))) return true;
        }
        // No calendar configured: preserve delivery rather than invent a Monday-Friday rule.
        return !configured;
    }
}
