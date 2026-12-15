package com.example.demo.attendance.service;

import com.example.demo.attendance.dto.AttendanceCalendarDayDto;
import com.example.demo.attendance.dto.AttendanceResponse;
import com.example.demo.attendance.dto.RegularisationRequestDto;
import com.example.demo.attendance.repository.*;
import com.example.demo.common.context.AccessScopeContext;
import com.example.demo.common.exception.BadRequestException;
import com.example.demo.common.exception.ResourceNotFoundException;
import com.example.demo.employee.entity.Employee;
import com.example.demo.employee.repository.EmployeeRepository;
import com.example.demo.offboarding.repository.EmployeeOffboardingRepository;
import com.example.demo.offboarding.entity.EmployeeOffboarding;
import java.time.*;
import java.util.*;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.*;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Read-only platform workspace. Controller role guard plus explicit tenant/company checks. */
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class EmployeeAttendanceHistoryService {
    private final EmployeeRepository employees;
    private final AttendanceRepository attendance;
    private final AttendanceActivityRepository activities;
    private final AttendanceRegularisationRequestRepository requests;
    private final AttendanceService calendar;
    private final EmployeeOffboardingRepository offboardings;
    private static final ZoneId ZONE = ZoneId.of("Asia/Dubai");

    public record Person(Long id, String name, String badgeId, String department, String company,
                         boolean active, LocalDate joiningDate, String photoPath, String designation) {
        public Person(Long id, String name, String badgeId, String department, String company,
                      boolean active, LocalDate joiningDate) {
            this(id, name, badgeId, department, company, active, joiningDate, null, null);
        }
    }
    public record History(Person employee, int year, Integer month, String timeZone,
                          List<AttendanceCalendarDayDto> days, List<AttendanceResponse> records) {}
    public record Details(List<ReportingTeamAttendanceService.Session> sessions,
                          List<RegularisationRequestDto> corrections) {}

    private void requireCompany(Long companyId) {
        var scope = AccessScopeContext.get();
        if (companyId == null || companyId <= 0) throw new BadRequestException("Select a company first");
        // A query parameter must never select data in a different tenant from the active header.
        if (scope == null || scope.getUserId() == null || !scope.hasUnrestrictedAccess() || !scope.canAccess(companyId)
                || !companyId.equals(scope.getCompanyId())
                || (scope.getFilterCompanyId() != null && !companyId.equals(scope.getFilterCompanyId())))
            throw new AccessDeniedException("Select this employee's company before viewing attendance");
    }

    private Employee requireEmployee(Long companyId, Long employeeId) {
        requireCompany(companyId);
        Employee employee = employees.findById(employeeId)
                .orElseThrow(() -> new ResourceNotFoundException("Employee", employeeId));
        if (employee.getCompany() == null || !companyId.equals(employee.getCompany().getId()))
            throw new AccessDeniedException("Employee does not belong to the selected company");
        return employee;
    }

    private Person person(Employee e) {
        String designation = e.getJobPosition() != null ? e.getJobPosition().getName()
                : (e.getJobRole() != null ? e.getJobRole().getName() : null);
        return new Person(e.getId(), (Objects.toString(e.getFirstName(), "") + " " + Objects.toString(e.getLastName(), "")).trim(),
                e.getBadgeId(), e.getDepartment() == null ? null : e.getDepartment().getName(),
                e.getCompany().getName(), e.isActive(), e.getDateJoining(), e.getPhotoPath(), designation);
    }

    public Page<Person> people(Long companyId, String search, int page) {
        requireCompany(companyId);
        if (page < 0 || page > 100000) throw new BadRequestException("Invalid employee page");
        String term = Objects.toString(search, "").trim().toLowerCase(Locale.ROOT);
        if (term.length() > 100) throw new BadRequestException("Search must be 100 characters or fewer");
        String pattern = "%" + term.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%";
        Specification<Employee> spec = (root, query, cb) -> {
            var company = cb.equal(root.get("company").get("id"), companyId);
            if (term.isEmpty()) return company;
            var name = cb.lower(cb.concat(cb.concat(cb.coalesce(root.get("firstName"), ""), " "), cb.coalesce(root.get("lastName"), "")));
            return cb.and(company, cb.or(cb.like(name, pattern, '\\'), cb.like(cb.lower(root.get("badgeId")), pattern, '\\')));
        };
        // Include inactive people: offboarding must not erase historical attendance access for admins.
        return employees.findAll(spec, PageRequest.of(page, 30, Sort.by("firstName", "lastName", "id"))).map(this::person);
    }

    public History history(Long companyId, Long employeeId, int year, Integer month) {
        Employee employee = requireEmployee(companyId, employeeId);
        if (year < 1900 || year > LocalDate.now(ZONE).getYear() || (month != null && (month < 1 || month > 12)))
            throw new BadRequestException("Select a valid year and month");
        LocalDate from = LocalDate.of(year, month == null ? 1 : month, 1);
        LocalDate to = month == null ? LocalDate.of(year, 12, 31) : from.withDayOfMonth(from.lengthOfMonth());
        List<AttendanceCalendarDayDto> days = new ArrayList<>();
        for (int m = month == null ? 1 : month; m <= (month == null ? 12 : month); m++)
            days.addAll(calendar.getCalendar(year, m, employeeId));
        LocalDate today = LocalDate.now(ZONE);
        LocalDate lastWorkingDate = employee.isActive() ? null : offboardings.findByEmployeeId(employeeId).stream()
                .filter(o -> o.isActive() && (o.getStatus() == EmployeeOffboarding.OffboardingStatus.COMPLETED || o.getEmployeeDeactivatedAt() != null))
                .map(o -> o.getExitDate() != null ? o.getExitDate() : o.getCompletedDate() != null ? o.getCompletedDate()
                        : o.getEmployeeDeactivatedAt() != null ? o.getEmployeeDeactivatedAt().toLocalDate() : null)
                .filter(Objects::nonNull).filter(d -> employee.getDateJoining() == null || !d.isBefore(employee.getDateJoining()))
                .max(Comparator.naturalOrder()).orElse(null);
        for (var day : days) {
            if (employee.getDateJoining() != null && day.getDate().isBefore(employee.getDateJoining())) {
                day.setDayType("not_employed"); day.setStatus("not_employed");
            } else if (lastWorkingDate != null && day.getDate().isAfter(lastWorkingDate)) {
                day.setDayType("after_exit"); day.setStatus("after_exit");
            } else if (today.equals(day.getDate()) && "absent".equals(day.getDayType())) {
                day.setDayType("pending"); day.setStatus("pending");
            }
        }
        var records = attendance.findByCompanyIdAndEmployeeIdInAndAttendanceDateBetween(companyId, List.of(employeeId), from, to)
                .stream().filter(a -> a.isActive()).map(AttendanceResponse::from)
                .sorted(Comparator.comparing(AttendanceResponse::getAttendanceDate).thenComparing(AttendanceResponse::getId)).toList();
        return new History(person(employee), year, month, ZONE.getId(), days, records);
    }

    public Details details(Long companyId, Long employeeId, LocalDate date) {
        requireEmployee(companyId, employeeId);
        if (date == null || date.isAfter(LocalDate.now(ZONE)) || date.getYear() < 1900)
            throw new BadRequestException("Select a valid attendance date");
        var sessions = activities.findByEmployeeIdAndAttendanceDate(employeeId, date).stream().filter(a -> a.isActive())
                .sorted(Comparator.comparing(a -> a.getInDatetime(), Comparator.nullsLast(Comparator.naturalOrder())))
                .map(a -> new ReportingTeamAttendanceService.Session(a.getClockIn(), a.getClockInDate(), a.getClockOut(),
                        a.getClockOutDate(), a.getClockInAddress(), a.getClockOutAddress())).toList();
        var corrections = requests.findAll((root, query, cb) -> cb.and(cb.equal(root.get("company").get("id"), companyId),
                cb.equal(root.get("employee").get("id"), employeeId), cb.equal(root.get("requestDate"), date)))
                .stream().filter(r -> r.isActive()).map(RegularisationRequestDto::from).toList();
        return new Details(sessions, corrections);
    }
}
