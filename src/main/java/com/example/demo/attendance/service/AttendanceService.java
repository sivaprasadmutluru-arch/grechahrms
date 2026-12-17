package com.example.demo.attendance.service;

import com.example.demo.attendance.dto.AttendanceCalendarDayDto;
import com.example.demo.attendance.dto.AttendanceRegisterDayDto;
import com.example.demo.attendance.dto.AttendanceRegisterResponse;
import com.example.demo.attendance.dto.AttendanceRegisterRowDto;
import com.example.demo.attendance.dto.AttendanceRequest;
import com.example.demo.attendance.dto.AttendanceResponse;
import com.example.demo.attendance.entity.Attendance;
import com.example.demo.attendance.entity.AttendanceActivity;
import com.example.demo.attendance.entity.AttendanceLateComeEarlyOut;
import com.example.demo.attendance.entity.AttendanceOverTime;
import com.example.demo.attendance.entity.AttendanceRegularisationRequest;
import com.example.demo.attendance.entity.WorkRecord;
import com.example.demo.attendance.repository.*;
import com.example.demo.base.entity.Company;
import com.example.demo.base.entity.Organization;
import com.example.demo.base.entity.ShiftSchedule;
import com.example.demo.attendance.entity.AttendanceValidationCondition;
import com.example.demo.base.repository.CompanyRepository;
import com.example.demo.base.repository.ShiftScheduleRepository;
import com.example.demo.base.repository.WorkTypeRepository;
import com.example.demo.common.context.AccessScopeContext;
import com.example.demo.common.exception.BadRequestException;
import com.example.demo.common.exception.ResourceNotFoundException;
import com.example.demo.common.util.ScopeFilter;
import com.example.demo.employee.entity.Employee;
import com.example.demo.employee.repository.EmployeeRepository;
import com.example.demo.employee.repository.EmployeeWorkInformationRepository;
import com.example.demo.leave.entity.Holiday;
import com.example.demo.leave.entity.HolidayAllocation;
import com.example.demo.leave.entity.LeaveRequest;
import com.example.demo.leave.repository.HolidayAllocationRepository;
import com.example.demo.leave.repository.HolidayRepository;
import com.example.demo.leave.repository.LeaveRequestRepository;
import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.apache.poi.ss.usermodel.*;
import org.apache.poi.ss.util.CellRangeAddress;
import org.apache.poi.xssf.usermodel.*;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.io.ByteArrayOutputStream;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZonedDateTime;
import java.time.Instant;
import java.time.LocalTime;
import java.time.format.TextStyle;
import java.time.temporal.ChronoUnit;
import java.util.*;
import java.util.Set;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
@Slf4j
public class AttendanceService {

    private static final java.time.ZoneId DUBAI_ZONE = java.time.ZoneId.of("Asia/Dubai");

    private final AttendanceRepository attendanceRepository;
    private final EmployeeRepository employeeRepository;
    private final EmployeeWorkInformationRepository employeeWorkInformationRepository;
    private final CompanyRepository companyRepository;
    private final ShiftScheduleRepository shiftScheduleRepository;
    private final WorkTypeRepository workTypeRepository;
    private final AttendanceLateComeEarlyOutRepository lateComeEarlyOutRepository;
    private final AttendanceOverTimeRepository overtimeRepository;
    private final GraceTimeRepository graceTimeRepository;
    private final WorkRecordRepository workRecordRepository;
    private final LeaveRequestRepository leaveRequestRepository;
    private final HolidayRepository holidayRepository;
    private final HolidayAllocationRepository holidayAllocationRepository;
    private final AttendanceValidationConditionRepository validationConditionRepository;

    private final AttendanceActivityRepository attendanceActivityRepository;
    private final AttendanceRegularisationRequestRepository regularisationRequestRepository;
    private final com.example.demo.geofencing.service.GeoFencingService geoFencingService;
    private final AttendanceAddressResolver attendanceAddressResolver;
    private final EmployeeAttendancePolicyService attendancePolicies;
    private final AutoCheckoutSettings autoCheckoutSettings;

    public static final int AUTO_CHECKOUT_GRACE_MINUTES = 30;

    public boolean attendanceRequired(Employee employee, LocalDate date) {
        return attendancePolicies.required(employee, date);
    }

    private List<AttendanceResponse> policyResponses(List<Attendance> records) {
        LocalDate last = records.stream().map(Attendance::getAttendanceDate).filter(Objects::nonNull)
                .max(LocalDate::compareTo).orElse(LocalDate.now(DUBAI_ZONE));
        var policies = attendancePolicies.indexByCompany(records.stream().map(Attendance::getEmployee).toList(), last);
        return records.stream().map(record -> {
            var row = AttendanceResponse.from(record);
            var employee = record.getEmployee();
            var policy = employee != null && employee.getCompany() != null ? policies.get(employee.getCompany().getId()) : null;
            return policy != null && row.getAttendanceDate() != null ? applyPolicy(row, policy) : row;
        }).toList();
    }

    private AttendanceResponse applyPolicy(AttendanceResponse row, EmployeeAttendancePolicyService.PolicyIndex policies) {
        boolean required = policies.required(row.getEmployeeId(), row.getAttendanceDate());
        row.setAttendanceRequired(required);
        if (!required && !"ON_LEAVE".equals(row.getDisplayStatus()) && !"HOLIDAY".equals(row.getDisplayStatus())
                && !"WEEK_OFF".equals(row.getDisplayStatus())) {
            row.setDisplayStatus("EXEMPT");
            row.setDeductionMinutes(0); row.setDeductionAmount(0.0);
        }
        return row;
    }

    /**
     * ENTERPRISE_ADMIN → sees attendance across all branches.
     * BRANCH_ADMIN → sees attendance only in their branch.
     * DEPARTMENT_MANAGER → sees only their department employees' attendance.
     * EMPLOYEE (SELF scope) → sees only their own attendance records.
     */
    @Transactional(readOnly = true)
    public Page<AttendanceResponse> getAll(Pageable pageable, String status, LocalDate from, LocalDate to, Long departmentId) {
        // NOTE: byEmployeeDepartment() honors the X-Filter-Company-Id header (topbar branch
        // switcher) centrally via ScopeFilter.applyBranchFilter.
        Specification<Attendance> spec = ScopeFilter.byEmployeeDepartment();

        if (status != null && !status.isBlank()) {
            Specification<Attendance> statusSpec = (root, query, cb) ->
                    cb.equal(cb.upper(root.get("attendanceStatus").as(String.class)), status.toUpperCase());
            spec = spec != null ? spec.and(statusSpec) : statusSpec;
        }
        if (from != null) {
            Specification<Attendance> fromSpec = (root, query, cb) ->
                    cb.greaterThanOrEqualTo(root.get("attendanceDate"), from);
            spec = spec != null ? spec.and(fromSpec) : fromSpec;
        }
        if (to != null) {
            Specification<Attendance> toSpec = (root, query, cb) ->
                    cb.lessThanOrEqualTo(root.get("attendanceDate"), to);
            spec = spec != null ? spec.and(toSpec) : toSpec;
        }
        if (departmentId != null) {
            Specification<Attendance> deptSpec = (root, query, cb) ->
                    cb.equal(root.get("employee").get("department").get("id"), departmentId);
            spec = spec != null ? spec.and(deptSpec) : deptSpec;
        }
        Page<Attendance> page = spec != null
                ? attendanceRepository.findAll(spec, pageable)
                : attendanceRepository.findAll(pageable);
        return new org.springframework.data.domain.PageImpl<>(policyResponses(page.getContent()), pageable, page.getTotalElements());
    }

    @Transactional(readOnly = true)
    public Page<AttendanceResponse> getFullView(Long companyId, LocalDate from, LocalDate to,
                                                Long departmentId, Long employeeId, String statusFilter, Pageable pageable) {
        LocalDate today = LocalDate.now(DUBAI_ZONE);
        LocalDate end = to != null ? (to.isAfter(today) ? today : to) : today;
        // A single selected "To" date represents that day.  Previously it
        // paired that date with today's start date, producing start > end and
        // an empty result set for every historical one-date filter.
        LocalDate start = from != null ? from : (to != null ? end : today);

        // Read stored attendance first.  Historical punches remain reportable after an
        // employee is made inactive; deactivation stops future work, it must not erase
        // their attendance history from the register.
        List<Attendance> attendances = attendanceRepository.findByCompanyIdAndAttendanceDateBetween(companyId, start, end);

        // Active employees receive virtual Absent / Leave / Holiday rows.  Inactive
        // employees are added only when they have a real stored attendance row in the
        // selected period, so former employees are visible without creating new absences.
        List<Employee> employees;
        if (employeeId != null) {
            employees = employeeRepository.findById(employeeId).map(List::of).orElse(List.of());
        } else if (departmentId != null) {
            employees = employeeRepository.findByCompanyIdAndDepartmentIdAndIsActiveTrue(companyId, departmentId);
        } else {
            employees = employeeRepository.findByCompanyIdAndIsActiveTrue(companyId);
        }

        // Attendance records keyed by "employeeId_date"
        Map<Long, Employee> visibleEmployees = new LinkedHashMap<>();
        employees.forEach(employee -> visibleEmployees.put(employee.getId(), employee));
        for (Attendance attendance : attendances) {
            Employee employee = attendance.getEmployee();
            boolean matchesDepartment = departmentId == null
                    || (employee.getDepartment() != null && departmentId.equals(employee.getDepartment().getId()));
            boolean matchesEmployee = employeeId == null || employeeId.equals(employee.getId());
            if (matchesDepartment && matchesEmployee) {
                visibleEmployees.putIfAbsent(employee.getId(), employee);
            }
        }
        employees = new ArrayList<>(visibleEmployees.values());
        Map<Long, ShiftSchedule> employeeShifts = assignedShifts(employees);
        Map<String, Attendance> attMap = new HashMap<>();
        for (Attendance a : attendances) {
            if (a.getEmployee() != null) {
                attMap.put(a.getEmployee().getId() + "_" + a.getAttendanceDate(), a);
            }
        }

        // Approved leaves keyed by employeeId -> list
        List<LeaveRequest> leaves = leaveRequestRepository.findApprovedByCompanyAndDateRange(companyId, start, end);
        Map<Long, List<LeaveRequest>> leaveMap = leaves.stream()
                .collect(Collectors.groupingBy(lr -> lr.getEmployee().getId()));

        // Holiday date set
        List<Holiday> holidays = holidayRepository.findByCompanyIdAndDateRange(companyId, start, end);
        Set<LocalDate> holidayDates = new HashSet<>();
        for (Holiday h : holidays) {
            LocalDate d = h.getStartDate();
            while (!d.isAfter(h.getEndDate())) {
                holidayDates.add(d);
                d = d.plusDays(1);
            }
        }

        // Dates with a pending "no attendance yet" regularisation request (Absent/Leave/Holiday/WeekOff rows)
        List<Long> employeeIds = employees.stream().map(Employee::getId).collect(Collectors.toList());
        var attendancePolicy = attendancePolicies.index(companyId, employeeIds, end);
        Set<String> pendingNoAttendanceKeys = employeeIds.isEmpty() ? Set.of() :
                regularisationRequestRepository.findPendingNoAttendanceRequests(employeeIds, start, end).stream()
                        .map(r -> r.getEmployee().getId() + "_" + r.getRequestDate())
                        .collect(Collectors.toSet());

        // Build all rows: iterate dates desc, then employees
        List<AttendanceResponse> rows = new ArrayList<>();
        LocalDate cursor = end;
        while (!cursor.isBefore(start)) {
            for (Employee emp : employees) {
                String key = emp.getId() + "_" + cursor;
                // Never manufacture absent rows after an employee has been deactivated.
                if (!emp.isActive() && !attMap.containsKey(key)) {
                    continue;
                }
                AttendanceResponse row;
                if (attMap.containsKey(key)) {
                    row = AttendanceResponse.from(attMap.get(key));
                } else {
                    LocalDate finalCursor = cursor;
                    LeaveRequest matchedLeave = leaveMap.getOrDefault(emp.getId(), List.of()).stream()
                            .filter(lr -> !finalCursor.isBefore(lr.getStartDate()) && !finalCursor.isAfter(lr.getEndDate()))
                            .findFirst().orElse(null);
                    boolean isWeekend = isWeekOff(employeeShifts.get(emp.getId()), cursor);
                    String ds = matchedLeave != null ? "ON_LEAVE"
                              : holidayDates.contains(cursor) ? "HOLIDAY"
                              : isWeekend ? "WEEK_OFF"
                              : "ABSENT";
                    String leaveTypeName = matchedLeave != null && matchedLeave.getLeaveType() != null
                            ? matchedLeave.getLeaveType().getName() : null;
                    row = AttendanceResponse.fromVirtual(emp, cursor, ds, leaveTypeName);
                    if (pendingNoAttendanceKeys.contains(key)) {
                        row.setRegularisationStatus("HAS_PENDING");
                    }
                }
                ApprovedLeaveOverlay.apply(row, leaveMap.getOrDefault(emp.getId(), List.of()));
                applyPolicy(row, attendancePolicy);
                String ds = row.getDisplayStatus() != null ? row.getDisplayStatus() : "REGULAR";
                if (statusFilter == null || statusFilter.isBlank() || statusFilter.equalsIgnoreCase(ds)) {
                    rows.add(row);
                }
            }
            cursor = cursor.minusDays(1);
        }

        // Manual pagination
        int total = rows.size();
        int pageNum  = pageable.getPageNumber();
        int pageSize = pageable.getPageSize();
        int fromIdx  = pageNum * pageSize;
        int toIdx    = Math.min(fromIdx + pageSize, total);
        List<AttendanceResponse> content = fromIdx < total ? rows.subList(fromIdx, toIdx) : List.of();
        return new org.springframework.data.domain.PageImpl<>(content, pageable, total);
    }

    @Transactional(readOnly = true)
    public AttendanceResponse getById(Long id) {
        return policyResponses(List.of(find(id))).get(0);
    }

    @Transactional(readOnly = true)
    public List<AttendanceResponse> getByEmployee(Long employeeId) {
        return policyResponses(attendanceRepository.findByEmployeeId(employeeId));
    }

    @Transactional
    public AttendanceResponse create(AttendanceRequest req) {
        // Upsert: if a record already exists for this employee+date, update it instead of creating a duplicate
        Attendance att = attendanceRepository
                .findByEmployeeIdAndAttendanceDate(req.getEmployeeId(), req.getAttendanceDate())
                .orElse(new Attendance());
        att = attendanceRepository.save(buildAttendance(att, req));

        // Auto-compute worked hours when checkout is present
        if (att.getCheckOut() != null) {
            autoComputeOnCheckout(att);
        }

        return AttendanceResponse.from(att);
    }

    @Transactional
    public AttendanceResponse update(Long id, AttendanceRequest req) {
        Attendance att = buildAttendance(find(id), req);
        att = attendanceRepository.save(att);

        // Auto-compute worked hours and detect late/early when checkout is present
        if (att.getCheckOut() != null) {
            autoComputeOnCheckout(att);
        }

        return AttendanceResponse.from(att);
    }

    /** Parse HH:MM string to total minutes, returns null if blank/invalid. */
    private Integer parseHhmm(String hhmm) {
        if (hhmm == null || hhmm.isBlank()) return null;
        String[] parts = hhmm.split(":");
        if (parts.length < 2) return null;
        try {
            return Integer.parseInt(parts[0]) * 60 + Integer.parseInt(parts[1]);
        } catch (NumberFormatException e) {
            return null;
        }
    }

    private void autoComputeOnCheckout(Attendance att) {
        if (att.getShift() != null) configureShiftForAttendance(att);
        recalculateTotalHours(att);
        double worked = att.getWorkedHour() != null ? att.getWorkedHour() : 0.0;

        computeOvertimeFields(att, worked);
        attendanceRepository.save(att);

        generateWorkRecord(att, worked);

        int graceMinutes = resolveGraceMinutes(att);
        detectLateComeEarlyOut(att.getId(), graceMinutes);

        evaluateAttendanceStatus(att, graceMinutes);
        attendanceRepository.save(att);
    }

    /** Resolve grace period minutes from company → org fallback. */
    public int resolveGraceMinutes(Attendance att) {
        if (att.getCompany() == null) return 0;
        Long companyId = att.getCompany().getId();
        return graceTimeRepository
                .findFirstByCompanyIdAndIsDefaultTrue(companyId)
                .map(g -> g.getAllowedTimeInSeconds() != null ? (int) Math.round(g.getAllowedTimeInSeconds() / 60.0) : 0)
                .orElseGet(() -> {
                    Organization org = att.getCompany().getOrganization();
                    if (org == null) return 0;
                    return graceTimeRepository
                            .findFirstByOrganizationIdAndIsDefaultTrue(org.getId())
                            .map(g -> g.getAllowedTimeInSeconds() != null ? (int) Math.round(g.getAllowedTimeInSeconds() / 60.0) : 0)
                            .orElse(0);
                });
    }

    /**
     * Compute and store overtime fields on the attendance record.
     * Applies shift-level cutoff and minimum-OT-to-approve rules.
     * OT is auto-finalised — no manual approval step required.
     */
    private void computeOvertimeFields(Attendance att, double worked) {
        if (Attendance.AUTO_CHECKOUT_SOURCE.equals(att.getClockOutSource())) {
            setPayableOvertime(att, 0);
            att.setReviewableOvertimeSeconds(0);
            att.setUnapprovedWorkSeconds(0);
            att.setCheckoutNeedsReview(false);
            return;
        }
        var policy = overtimePolicy(att);
        boolean review = OvertimeReview.applies(att, policy);
        Double minimum = att.getMinimumHour();
        if (review && (minimum == null || minimum <= 0) && att.getShift() != null) {
            var shift = att.getShift();
            if (shift.getMinimumWorkingHour() != null && shift.getMinimumWorkingHour() > 0)
                minimum = normalizeMinimumWorkingHours(shift.getMinimumWorkingHour());
            else if (shift.getStartTime() != null && shift.getEndTime() != null) {
                long seconds = ChronoUnit.SECONDS.between(shift.getStartTime(), shift.getEndTime());
                minimum = (seconds < 0 ? seconds + 86400 : seconds) / 3600.0;
            }
        }
        double measuredHours = review && att.getAtWorkSecond() != null ? att.getAtWorkSecond() / 3600.0 : worked;
        double excess = minimum != null && minimum > 0 && (!review || att.getCheckIn() != null && att.getCheckOut() != null)
                ? Math.max(0, measuredHours - minimum) : 0;
        if (excess > 0) {
            double rawOt = review ? excess : Math.round(excess * 100.0) / 100.0;

            ShiftSchedule shift = att.getShift();
            String cutoffStr = shift != null ? shift.getOvertimeCutoff() : null;
            String minOtStr  = shift != null ? shift.getMinimumOvertimeToApprove() : null;

            if (att.getCompany() != null && ((cutoffStr == null || cutoffStr.isBlank()) || (minOtStr == null || minOtStr.isBlank()))) {
                var vc = policy;
                if (vc != null) {
                    if (cutoffStr == null || cutoffStr.isBlank()) cutoffStr = vc.getOvertimeCutoff();
                    if (minOtStr  == null || minOtStr.isBlank())  minOtStr  = vc.getMinimumOvertimeToApprove();
                }
            }

            Integer minOtMinutes = parseHhmm(minOtStr);
            if (minOtMinutes != null && rawOt * 60 < minOtMinutes) rawOt = 0.0;

            Integer cutoffMinutes = parseHhmm(cutoffStr);
            if (cutoffMinutes != null) rawOt = Math.min(rawOt, cutoffMinutes / 60.0);

            if (review) setPayableOvertime(att, (int) Math.round(rawOt * 3600));
            else {
                rawOt = Math.round(rawOt * 100.0) / 100.0;
                att.setAttendanceOvertime(rawOt);
                att.setOvertimeSecond((int)(rawOt * 3600));
                att.setOvertimeMinutes((int)(rawOt * 60));
            }
        } else {
            att.setAttendanceOvertime(0.0);
            att.setOvertimeSecond(0);
            att.setOvertimeMinutes(0);
        }
        if (review) {
            int eligible = Optional.ofNullable(att.getOvertimeSecond()).orElse(0);
            int late = OvertimeReview.lateCheckoutSeconds(att);
            int threshold = Optional.ofNullable(policy.getLateCheckoutReviewMinutes()).orElse(60) * 60;
            boolean needsReview = late >= threshold;
            att.setReviewableOvertimeSeconds(eligible);
            att.setCheckoutNeedsReview(needsReview);
            int measured = Optional.ofNullable(att.getAtWorkSecond()).orElse(0);
            int disputed = att.getCheckIn() == null || att.getCheckOut() == null ? measured
                    : Math.max((int) Math.round(excess * 3600), needsReview ? late : 0);
            att.setUnapprovedWorkSeconds(Math.min(measured, disputed));
            setPayableOvertime(att, 0);
        }
    }

    private AttendanceValidationCondition overtimePolicy(Attendance att) {
        var company = att.getCompany() != null ? att.getCompany()
                : att.getEmployee() != null ? att.getEmployee().getCompany() : null;
        return company == null ? null : validationConditionRepository.findByCompanyId(company.getId()).orElse(null);
    }

    public boolean usesOvertimeReview(Attendance att) {
        return OvertimeReview.applies(att, overtimePolicy(att));
    }

    /** Preserve imported worked seconds, but apply the same pay guard as a live checkout. */
    public void reviewImportedOvertime(Attendance att) {
        if (att.getShift() == null) att.setShift(resolveAssignedShift(att.getEmployee()));
        computeOvertimeFields(att, Optional.ofNullable(att.getAtWorkSecond()).orElse(0) / 3600.0);
    }

    private void setPayableOvertime(Attendance att, int seconds) {
        att.setAttendanceOvertime(seconds / 3600.0);
        att.setOvertimeSecond(seconds);
        att.setOvertimeMinutes(seconds / 60);
    }

    /**
     * Automatically evaluate and set attendanceStatus (REGULAR / IRREGULAR).
     * Called after checkout. Only sets IRREGULAR — never touches REGULARISED
     * (that is set by the regularisation approval workflow).
     */
    public void evaluateAttendanceStatus(Attendance att, int graceMinutes) {
        if (!attendancePolicies.required(att.getEmployee(), att.getAttendanceDate())) {
            att.setAttendanceStatus(Attendance.AttendanceQualityStatus.REGULAR);
            att.setDeductionMinutes(0); att.setDeductionAmount(0.0);
            return;
        }
        // Skip re-evaluation if already regularised
        if (att.getAttendanceStatus() == Attendance.AttendanceQualityStatus.REGULARISED) return;

        boolean autoCheckedOut = att.isAutoCheckedOut();

        ShiftSchedule shift = att.getShift();
        if (shift == null || att.getCheckIn() == null) {
            if (autoCheckedOut) {
                att.setAttendanceStatus(Attendance.AttendanceQualityStatus.IRREGULAR);
            } else {
                att.setAttendanceStatus(Attendance.AttendanceQualityStatus.REGULAR);
            }
            att.setDeductionMinutes(0);
            att.setDeductionAmount(0.0);
            return;
        }

        int lateMinutes = 0;
        if (shift.getStartTime() != null && att.getCheckIn().isAfter(shift.getStartTime())) {
            long raw = ChronoUnit.MINUTES.between(shift.getStartTime(), att.getCheckIn());
            lateMinutes = (int) Math.max(0, raw - graceMinutes);
        }

        int earlyMinutes = 0;
        if (att.getCheckOut() != null && shift.getEndTime() != null
                && att.getCheckOut().isBefore(shift.getEndTime())) {
            long raw = ChronoUnit.MINUTES.between(att.getCheckOut(), shift.getEndTime());
            earlyMinutes = (int) Math.max(0, raw - graceMinutes);
        }

        int shortageMinutes = 0;
        double worked  = att.getWorkedHour()   != null ? att.getWorkedHour()   : 0.0;
        double required = att.getMinimumHour() != null ? att.getMinimumHour()  : 0.0;
        if (worked < required) {
            shortageMinutes = (int) Math.round((required - worked) * 60);
        }

        int totalDeductionMinutes = lateMinutes + earlyMinutes + shortageMinutes;

        if (totalDeductionMinutes > 0 || autoCheckedOut) {
            att.setAttendanceStatus(Attendance.AttendanceQualityStatus.IRREGULAR);
            att.setDeductionMinutes(totalDeductionMinutes);
        } else {
            att.setAttendanceStatus(Attendance.AttendanceQualityStatus.REGULAR);
            att.setDeductionMinutes(0);
            att.setDeductionAmount(0.0);
        }
    }

    /**
     * Apply the effect of a fully-approved regularisation request on the attendance record.
     * Called by AttendanceRegularisationService after HR approval.
     */
    @Transactional
    public void applyRegularisationApproval(AttendanceRegularisationRequest request) {
        Attendance att = request.getAttendance();
        if (att == null) {
            // No attendance row existed yet (day was Absent / On Leave / Holiday / Week Off) —
            // approving means the employee was actually present, so create the record now.
            if (request.getRequestDate() == null) return;
            att = createAttendanceForRegularisation(request.getEmployee(), request.getCompany(), request.getRequestDate());
            request.setAttendance(att);
        }

        switch (request.getRequestType()) {
            case LATE_ARRIVAL, LATE_CHECK_IN_REASON, LATE_CHECK_OUT_REASON, WRONG_STATUS, HALF_TO_FULL_DAY -> {
                att.setAttendanceStatus(Attendance.AttendanceQualityStatus.REGULARISED);
                att.setDeductionMinutes(0);
                att.setDeductionAmount(0.0);
                lateComeEarlyOutRepository.markAllAsRegularisedByAttendanceId(att.getId());
            }
            case MISSING_PUNCH, WORKING_HOURS_CORRECTION -> {
                if (request.getRequestedCheckIn()  != null) att.setCheckIn(request.getRequestedCheckIn());
                if (request.getRequestedCheckOut() != null) {
                    LocalTime time = request.getRequestedCheckOut();
                    var shift = att.getShift();
                    boolean overnight = shift != null && shift.getStartTime() != null && shift.getEndTime() != null
                            && shift.getEndTime().isBefore(shift.getStartTime())
                            && att.getCheckIn() != null && time.isBefore(att.getCheckIn());
                    if (att.getAttendanceDate() != null) {
                        var date = overnight ? att.getAttendanceDate().plusDays(1) : att.getAttendanceDate();
                        var corrected = date.atTime(time);
                        if (Attendance.AUTO_CHECKOUT_SOURCE.equals(att.getClockOutSource())) {
                            automaticActivityForReplacement(att, attendanceActivityRepository
                                    .findByEmployeeIdAndAttendanceDate(att.getEmployee().getId(), att.getAttendanceDate()),
                                    corrected).ifPresent(activity -> {
                                        activity.setClockOut(time);
                                        activity.setClockOutDate(date);
                                        activity.setOutDatetime(corrected);
                                        activity.setClockType(AttendanceActivity.ClockType.MANUAL);
                                        attendanceActivityRepository.save(activity);
                                    });
                            att.setClockOutSource("manual");
                            att.setCheckoutNeedsReview(false);
                        }
                        att.setCheckOutDate(date);
                        att.setCheckOutUtc(corrected.atZone(DUBAI_ZONE).toInstant());
                    }
                    att.setCheckOut(time);
                }
                att.setRegularisationStatus(Attendance.RegularisationStatus.REGULARISED);
                attendanceRepository.save(att);
                if (att.getCheckOut() != null) autoComputeOnCheckout(att);
                return; // autoComputeOnCheckout saves and re-evaluates
            }
            case OVERTIME_REQUEST -> {
                if (request.getRequestedOvertimeHours() != null) {
                    int approved = (int) Math.round(request.getRequestedOvertimeHours() * 3600);
                    if (att.getReviewableOvertimeSeconds() != null) {
                        approved = Math.min(approved, att.getReviewableOvertimeSeconds());
                        // Keep unverified hours out of hourly base pay even after a partial approval.
                        if (approved >= Optional.ofNullable(att.getUnapprovedWorkSeconds()).orElse(0))
                            att.setCheckoutNeedsReview(false);
                    }
                    setPayableOvertime(att, approved);
                }
                // Overtime approval changes only overtime; it does not excuse a timing exception.
                att.setRegularisationStatus(
                        att.getAttendanceStatus() == Attendance.AttendanceQualityStatus.REGULARISED
                                ? Attendance.RegularisationStatus.REGULARISED
                                : Attendance.RegularisationStatus.NONE);
                attendanceRepository.save(att);
                return;
            }
            case WORK_FROM_HOME, OFFICIAL_DUTY -> {
                if (request.getRequestedCheckIn()  != null) att.setCheckIn(request.getRequestedCheckIn());
                if (request.getRequestedCheckOut() != null) att.setCheckOut(request.getRequestedCheckOut());
                att.setAttendanceStatus(Attendance.AttendanceQualityStatus.REGULAR);
                att.setDeductionMinutes(0);
                att.setDeductionAmount(0.0);
                lateComeEarlyOutRepository.markAllAsRegularisedByAttendanceId(att.getId());
                if (att.getCheckOut() != null) {
                    recalculateTotalHours(att);
                    computeOvertimeFields(att, att.getWorkedHour() != null ? att.getWorkedHour() : 0.0);
                }
            }
        }

        att.setRegularisationStatus(Attendance.RegularisationStatus.REGULARISED);
        attendanceRepository.save(att);
    }

    /** Creates the Attendance row backing a just-approved no-attendance regularisation request
     *  (a day previously shown as Absent / On Leave / Holiday / Week Off). */
    private Attendance createAttendanceForRegularisation(Employee employee, Company company, LocalDate date) {
        Attendance att = attendanceRepository.findByEmployeeIdAndAttendanceDate(employee.getId(), date)
                .orElseGet(Attendance::new);
        att.setEmployee(employee);
        att.setCompany(company);
        att.setAttendanceDate(date);
        ShiftSchedule assignedShift = resolveAssignedShift(employee);
        if (assignedShift != null) applyScheduledShift(att, assignedShift, effectiveWeekdayShift(assignedShift, date));
        return attendanceRepository.save(att);
    }

    private void recalculateTotalHours(Attendance att) {
        if (att.getCheckIn() == null || att.getCheckOut() == null) {
            att.setWorkedHour(0.0);
            att.setAtWorkSecond(0);
            return;
        }

        List<AttendanceActivity> activities = attendanceActivityRepository.findByEmployeeIdAndAttendanceDate(
                att.getEmployee().getId(), att.getAttendanceDate());

        LocalDate date = att.getAttendanceDate();
        LocalDateTime firstIn = null;
        LocalDateTime lastOut = null;
        long sessionSeconds = 0;
        for (AttendanceActivity activity : activities) {
            if (activity.getClockIn() == null) continue;
            LocalDateTime start = activityStart(activity, date);
            if (firstIn == null || start.isBefore(firstIn)) firstIn = start;
            if (activity.getClockOut() == null) continue;
            LocalDateTime end = activity.getOutDatetime();
            if (end == null) {
                if (activity.getClockOutDate() != null) {
                    end = activity.getClockOutDate().atTime(activity.getClockOut());
                } else {
                    end = start.toLocalDate().atTime(activity.getClockOut());
                    if (end.isBefore(start)) end = end.plusDays(1);
                }
            }
            if (lastOut == null || end.isAfter(lastOut)) lastOut = end;
            sessionSeconds += Math.max(0, ChronoUnit.SECONDS.between(start, end));
        }

        LocalDateTime summaryStart = (att.getCheckInDate() != null ? att.getCheckInDate() : date).atTime(att.getCheckIn());
        LocalDateTime summaryEnd = (att.getCheckOutDate() != null ? att.getCheckOutDate() : date).atTime(att.getCheckOut());
        if (att.getCheckOutDate() == null && summaryEnd.isBefore(summaryStart)) summaryEnd = summaryEnd.plusDays(1);
        // Match both dates and times before subtracting breaks from the daily summary.
        long totalSeconds = summaryStart.equals(firstIn) && summaryEnd.equals(lastOut)
                ? sessionSeconds : Math.max(0, ChronoUnit.SECONDS.between(summaryStart, summaryEnd));

        double workedHours = Math.round((totalSeconds / 3600.0) * 100.0) / 100.0;
        att.setWorkedHour(workedHours);
        att.setAtWorkSecond((int) totalSeconds);
    }

    /**
     * Auto-generate or update a WorkRecord from a completed attendance.
     * Classification: FDP (>= minHours), HDP (>= half minHours), or proportional HDP.
     * Supports current shift values stored as hours and legacy values stored as minutes or seconds.
     */
    private void generatePunchWorkRecord(AttendanceActivity activity, Attendance summary) {
        if (activity.getClockIn() == null || activity.getClockOut() == null) return;

        LocalTime in = activity.getClockIn();
        LocalTime out = activity.getClockOut();
        long seconds;
        if (out.isBefore(in)) {
            seconds = ChronoUnit.SECONDS.between(in, LocalTime.MAX) + 1
                    + ChronoUnit.SECONDS.between(LocalTime.MIN, out);
        } else {
            seconds = ChronoUnit.SECONDS.between(in, out);
        }

        double workedHours = Math.round((seconds / 3600.0) * 100.0) / 100.0;
        int wh = (int) workedHours;
        int wm = (int) Math.round((workedHours - wh) * 60);
        String atWorkStr = String.format("%02d:%02d", wh, wm);

        java.time.format.DateTimeFormatter timeFormatter = java.time.format.DateTimeFormatter.ofPattern("HH:mm:ss");

        WorkRecord wr = new WorkRecord();
        wr.setEmployee(activity.getEmployee());
        wr.setCompany(summary.getCompany());
        wr.setAttendance(summary);
        wr.setDate(activity.getAttendanceDate());
        wr.setWorkRecordType(WorkRecord.WorkRecordType.FDP);
        wr.setAtWorkSecond((int) seconds);
        wr.setAtWork(atWorkStr);
        wr.setIsAttendanceRecord(false);
        wr.setNote("Punch: " + in.format(timeFormatter) + " - " + out.format(timeFormatter));
        wr.setLastUpdate(java.time.LocalDateTime.now(DUBAI_ZONE));
        workRecordRepository.save(wr);
    }

    private void generateWorkRecord(Attendance att, double workedHours) {
        if (att.getEmployee() == null || att.getAttendanceDate() == null) return;

        int atWorkSeconds = (int) (workedHours * 3600);
        int wh = (int) workedHours;
        int wm = (int) Math.round((workedHours - wh) * 60);
        String atWorkStr = String.format("%02d:%02d", wh, wm);

        WorkRecord.WorkRecordType type;
        double dayPercentage;
        int minHourSeconds = 0;
        String minHourStr = "00:00";

        ShiftSchedule shift = att.getShift();
        if (shift != null && shift.getMinimumWorkingHour() != null) {
            double minHours = normalizeMinimumWorkingHours(shift.getMinimumWorkingHour());
            int minMinutes = (int) Math.round(minHours * 60.0);
            minHourSeconds = (int) Math.round(minHours * 3600.0);
            minHourStr = String.format("%02d:%02d", minMinutes / 60, minMinutes % 60);

            if (workedHours >= minHours) {
                type = WorkRecord.WorkRecordType.FDP;
                dayPercentage = 1.0;
            } else if (workedHours >= minHours / 2.0) {
                type = WorkRecord.WorkRecordType.HDP;
                dayPercentage = 0.5;
            } else {
                // FIX #9: less than half minimum hours = Absent, not Half Day
                type = WorkRecord.WorkRecordType.ABS;
                dayPercentage = 0.0;
            }
        } else {
            // No shift assigned — treat any time worked as a full day
            type = WorkRecord.WorkRecordType.FDP;
            dayPercentage = 1.0;
        }

        // Upsert: update existing attendance-based WorkRecord for this date if present
        List<WorkRecord> existing = workRecordRepository
                .findByEmployeeIdAndDate(att.getEmployee().getId(), att.getAttendanceDate());
        WorkRecord wr = existing.stream()
                .filter(r -> Boolean.TRUE.equals(r.getIsAttendanceRecord()))
                .findFirst()
                .orElseGet(WorkRecord::new);

        wr.setEmployee(att.getEmployee());
        wr.setCompany(att.getCompany());
        wr.setAttendance(att);
        wr.setDate(att.getAttendanceDate());
        wr.setWorkRecordType(type);
        wr.setAtWorkSecond(atWorkSeconds);
        wr.setMinHourSecond(minHourSeconds);
        wr.setAtWork(atWorkStr);
        wr.setMinHour(minHourStr);
        wr.setDayPercentage(dayPercentage);
        wr.setIsAttendanceRecord(true);
        wr.setLastUpdate(java.time.LocalDateTime.now(DUBAI_ZONE));
        workRecordRepository.save(wr);
    }

    /** Current UI stores hours; older installations stored minutes, and some stored seconds. */
    private static double normalizeMinimumWorkingHours(Integer configuredValue) {
        if (configuredValue == null || configuredValue <= 0) return 0.0;
        if (configuredValue <= 24) return configuredValue.doubleValue();
        if (configuredValue <= 24 * 60) return configuredValue / 60.0;
        return configuredValue / 3600.0;
    }

    // Manual approve/reject removed — attendance status is set automatically on checkout.
    // Corrections go through AttendanceRegularisationService.

    @Transactional
    public void delete(Long id) {
        Attendance att = find(id);
        att.setActive(false);
        attendanceRepository.save(att);
    }

    private Attendance find(Long id) {
        return attendanceRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Attendance", id));
    }

    // ─── Business Logic ───────────────────────────────────────────────────────

    /**
     * Compute worked hours from checkIn/checkOut and store on the attendance record.
     * Handles overnight shifts (checkOut < checkIn).
     */
    @Transactional
    public AttendanceResponse computeWorkedHours(Long attendanceId) {
        Attendance att = find(attendanceId);
        if (att.getShift() != null) configureShiftForAttendance(att);
        if (att.getCheckIn() != null && att.getCheckOut() != null) {
            LocalTime in = att.getCheckIn();
            LocalTime out = att.getCheckOut();
            long minutes;
            if (out.isBefore(in)) {
                // overnight shift: 24h - (in - out)
                minutes = ChronoUnit.MINUTES.between(in, LocalTime.MAX) + 1
                        + ChronoUnit.MINUTES.between(LocalTime.MIN, out);
            } else {
                minutes = ChronoUnit.MINUTES.between(in, out);
            }
            double worked = Math.round((minutes / 60.0) * 100.0) / 100.0;
            att.setWorkedHour(worked);
            att.setAtWorkSecond((int)(minutes * 60L));

            computeOvertimeFields(att, worked);
            evaluateAttendanceStatus(att, resolveGraceMinutes(att));
        }
        return AttendanceResponse.from(attendanceRepository.save(att));
    }

    /**
     * Detect late-come / early-out for an attendance record based on its shift schedule.
     * Creates AttendanceLateComeEarlyOut records when thresholds are exceeded.
     * Default grace: 0 minutes (no grace). Caller can pass graceMinutes from TrackLateComeEarlyOut settings.
     */
    @Transactional
    public void detectLateComeEarlyOut(Long attendanceId, int graceMinutes) {
        Attendance att = find(attendanceId);
        if (!attendancePolicies.required(att.getEmployee(), att.getAttendanceDate())) return;
        ShiftSchedule shift = att.getShift();
        if (shift == null || att.getCheckIn() == null) return;

        // Late come
        if (shift.getStartTime() != null) {
            long lateMinutes = ChronoUnit.MINUTES.between(shift.getStartTime(), att.getCheckIn());
            if (lateMinutes > graceMinutes) {
                // FIX #2: compute net late seconds (after grace) and store on the entity
                int netLateSeconds = (int)((lateMinutes - graceMinutes) * 60L);
                int lh = netLateSeconds / 3600;
                int lm = (netLateSeconds % 3600) / 60;

                List<AttendanceLateComeEarlyOut> existing = lateComeEarlyOutRepository.findByAttendanceId(attendanceId);
                AttendanceLateComeEarlyOut late = existing.stream()
                        .filter(e -> e.getType() == AttendanceLateComeEarlyOut.EntryType.LATE_COME)
                        .findFirst()
                        .orElseGet(AttendanceLateComeEarlyOut::new);
                late.setAttendance(att);
                late.setEmployee(att.getEmployee());
                late.setType(AttendanceLateComeEarlyOut.EntryType.LATE_COME);
                late.setLateComeSecond(netLateSeconds);
                late.setLateCome(String.format("%02d:%02d", lh, lm));
                lateComeEarlyOutRepository.save(late);
            }
        }

        // Early out
        if (shift.getEndTime() != null && att.getCheckOut() != null) {
            long earlyMinutes = ChronoUnit.MINUTES.between(att.getCheckOut(), shift.getEndTime());
            if (earlyMinutes > graceMinutes) {
                // FIX #2: compute net early seconds (after grace) and store on the entity
                int netEarlySeconds = (int)((earlyMinutes - graceMinutes) * 60L);
                int eh = netEarlySeconds / 3600;
                int em = (netEarlySeconds % 3600) / 60;

                List<AttendanceLateComeEarlyOut> existing = lateComeEarlyOutRepository.findByAttendanceId(attendanceId);
                AttendanceLateComeEarlyOut early = existing.stream()
                        .filter(e -> e.getType() == AttendanceLateComeEarlyOut.EntryType.EARLY_OUT)
                        .findFirst()
                        .orElseGet(AttendanceLateComeEarlyOut::new);
                early.setAttendance(att);
                early.setEmployee(att.getEmployee());
                early.setType(AttendanceLateComeEarlyOut.EntryType.EARLY_OUT);
                early.setEarlyOutSecond(netEarlySeconds);
                early.setEarlyOut(String.format("%02d:%02d", eh, em));
                lateComeEarlyOutRepository.save(early);
            }
        }
    }

    /**
     * Aggregate overtime hours for an employee for a given month/year.
     * OT is auto-calculated on checkout — this method aggregates for the monthly summary view.
     * Status is set to APPROVED automatically (no manual approval step).
     */
    @Transactional
    public AttendanceOverTime computeMonthlyOvertime(Long employeeId, Long companyId, int month, int year) {
        LocalDate from = LocalDate.of(year, month, 1);
        LocalDate to = from.withDayOfMonth(from.lengthOfMonth());

        List<Attendance> records = attendanceRepository.findByEmployeeIdAndAttendanceDateBetween(employeeId, from, to);
        double totalOvertime = records.stream()
                .filter(a -> a.getAttendanceOvertime() != null)
                .mapToDouble(Attendance::getAttendanceOvertime)
                .sum();

        String monthLabel = from.getMonth().name();
        AttendanceOverTime ot = overtimeRepository
                .findByEmployeeIdAndMonthAndYear(employeeId, monthLabel, year)
                .orElseGet(() -> {
                    AttendanceOverTime n = new AttendanceOverTime();
                    n.setEmployee(employeeRepository.getReferenceById(employeeId));
                    n.setCompany(companyRepository.getReferenceById(companyId));
                    n.setMonth(monthLabel);
                    n.setYear(year);
                    return n;
                });
        ot.setOvertimeHours(totalOvertime);
        // Auto-approved — payroll reads directly from attendance records, not from this aggregate
        ot.setStatus(AttendanceOverTime.OvertimeStatus.APPROVED);
        return overtimeRepository.save(ot);
    }

    /**
     * List overtime records for a company.
     */
    @Transactional(readOnly = true)
    public List<AttendanceOverTime> listOvertime(Long companyId) {
        return overtimeRepository.findByCompanyId(companyId);
    }

    @Transactional(readOnly = true)
    public List<AttendanceCalendarDayDto> getCalendar(int year, int month, Long employeeId) {
        Long resolvedEmployeeId = employeeId;
        Long resolvedCompanyId = null;
        Employee calendarEmployee = null;

        if (resolvedEmployeeId == null) {
            AccessScopeContext.ScopeData scope = AccessScopeContext.get();
            if (scope != null && scope.getUserId() != null) {
                Employee emp = employeeRepository.findByUserId(scope.getUserId()).orElse(null);
                if (emp != null) {
                    calendarEmployee = emp;
                    resolvedEmployeeId = emp.getId();
                    if (emp.getCompany() != null) resolvedCompanyId = emp.getCompany().getId();
                }
            }
        } else {
            Employee emp = employeeRepository.findById(resolvedEmployeeId).orElse(null);
            calendarEmployee = emp;
            if (emp != null && emp.getCompany() != null) resolvedCompanyId = emp.getCompany().getId();
        }

        if (resolvedEmployeeId == null || resolvedCompanyId == null) return Collections.emptyList();
        ShiftSchedule calendarShift = resolveAssignedShift(calendarEmployee);

        LocalDate first = LocalDate.of(year, month, 1);
        LocalDate last = first.withDayOfMonth(first.lengthOfMonth());
        LocalDate today = LocalDate.now(DUBAI_ZONE);

        var attendancePolicy = attendancePolicies.index(resolvedCompanyId, List.of(resolvedEmployeeId), last);

        // Attendance records for the month
        List<Attendance> attendances = attendanceRepository
                .findByEmployeeIdAndAttendanceDateBetween(resolvedEmployeeId, first, last);
        Map<LocalDate, Attendance> attendanceMap = attendances.stream()
                .filter(Attendance::isActive)
                .collect(Collectors.toMap(Attendance::getAttendanceDate, a -> a,
                        (firstRecord, secondRecord) -> firstRecord.getId() >= secondRecord.getId() ? firstRecord : secondRecord));

        // Late/early records
        List<AttendanceLateComeEarlyOut> lateEarlyList =
                lateComeEarlyOutRepository.findByEmployeeId(resolvedEmployeeId);
        Map<Long, List<AttendanceLateComeEarlyOut>> lateEarlyByAttendance = lateEarlyList.stream()
                .collect(Collectors.groupingBy(le -> le.getAttendance().getId()));

        // Approved leaves that overlap with this month
        List<LeaveRequest> approvedLeaves = leaveRequestRepository
                .findByEmployeeIdAndStatus(resolvedEmployeeId, LeaveRequest.LeaveStatus.APPROVED);
        // Build a map of date → leaveTypeName for quick lookup
        Map<LocalDate, String> leaveDayMap = new HashMap<>();
        Map<LocalDate, Boolean> halfDayLeaveMap = new HashMap<>();
        for (LeaveRequest lr : approvedLeaves) {
            if (lr.getStartDate() == null || lr.getEndDate() == null) continue;
            LocalDate lStart = lr.getStartDate().isBefore(first) ? first : lr.getStartDate();
            LocalDate lEnd = lr.getEndDate().isAfter(last) ? last : lr.getEndDate();
            String typeName = lr.getLeaveType() != null ? lr.getLeaveType().getName() : "Leave";
            boolean isHalfDay = lr.getLeaveDuration() == LeaveRequest.LeaveDuration.FIRST_HALF
                    || lr.getLeaveDuration() == LeaveRequest.LeaveDuration.SECOND_HALF;
            for (LocalDate d = lStart; !d.isAfter(lEnd); d = d.plusDays(1)) {
                leaveDayMap.put(d, typeName);
                if (isHalfDay) {
                    halfDayLeaveMap.put(d, true);
                }
            }
        }

        // Holidays for the company this month (company-wide + allocated)
        Map<LocalDate, String> holidayMap = new HashMap<>();
        if (resolvedCompanyId != null) {
            List<Holiday> holidays = holidayRepository.findByCompanyIdAndDateRange(resolvedCompanyId, first, last);
            for (Holiday h : holidays) {
                if (h.getStartDate() == null) continue;
                LocalDate hEnd = h.getEndDate() != null ? h.getEndDate() : h.getStartDate();
                LocalDate hStart = h.getStartDate().isBefore(first) ? first : h.getStartDate();
                hEnd = hEnd.isAfter(last) ? last : hEnd;
                for (LocalDate d = hStart; !d.isAfter(hEnd); d = d.plusDays(1)) {
                    holidayMap.put(d, h.getName() != null ? h.getName() : "Holiday");
                }
            }
            // Merge allocated holidays (employee-specific or department-specific)
            Employee calEmp = employeeRepository.findById(resolvedEmployeeId).orElse(null);
            Long deptId = (calEmp != null && calEmp.getDepartment() != null) ? calEmp.getDepartment().getId() : null;
            List<HolidayAllocation> allocations = deptId != null
                    ? holidayAllocationRepository.findApplicableForEmployee(resolvedCompanyId, resolvedEmployeeId, deptId)
                    : holidayAllocationRepository.findByEmployeeId(resolvedEmployeeId);
            for (HolidayAllocation ha : allocations) {
                Holiday h = ha.getHoliday();
                if (h.getStartDate() == null) continue;
                LocalDate hEnd = h.getEndDate() != null ? h.getEndDate() : h.getStartDate();
                LocalDate hStart = h.getStartDate().isBefore(first) ? first : h.getStartDate();
                hEnd = hEnd.isAfter(last) ? last : hEnd;
                for (LocalDate d = hStart; !d.isAfter(hEnd); d = d.plusDays(1)) {
                    holidayMap.put(d, h.getName() != null ? h.getName() : "Holiday");
                }
            }
        }

        List<AttendanceCalendarDayDto> days = new ArrayList<>();
        LocalDate cur = first;
        while (!cur.isAfter(last)) {
            AttendanceCalendarDayDto dto = new AttendanceCalendarDayDto();
            dto.setDate(cur);
            dto.setDateName(cur.getDayOfWeek().getDisplayName(TextStyle.FULL, Locale.ENGLISH));
            dto.setTypes(Collections.emptyList());

            // Future date
            if (cur.isAfter(today)) {
                dto.setStatus("future");
                dto.setRowClass("gray");
                dto.setDayType("future");
                days.add(dto);
                cur = cur.plusDays(1);
                continue;
            }

            // Public holiday takes highest precedence
            if (holidayMap.containsKey(cur)) {
                dto.setStatus("holiday");
                dto.setRowClass("gray");
                dto.setDayType("holiday");
                dto.setHolidayName(holidayMap.get(cur));
                days.add(dto);
                cur = cur.plusDays(1);
                continue;
            }

            // Match the assigned shift's explicit weekly-off days, including weekday offs.
            boolean isWeekend = isWeekOff(calendarShift, cur);

            Attendance att = attendanceMap.get(cur);

            if (att == null) {
                if (leaveDayMap.containsKey(cur)) {
                    dto.setStatus("on_leave");
                    dto.setRowClass("gray");
                    dto.setDayType("on_leave");
                    dto.setLeaveTypeName(leaveDayMap.get(cur));
                } else if (isWeekend) {
                    dto.setStatus("weekly_off");
                    dto.setRowClass("gray");
                    dto.setDayType("weekly_off");
                } else {
                    dto.setStatus("absent");
                    dto.setRowClass("orange");
                    dto.setDayType("absent");
                }
            } else {
                dto.setAttendanceId(att.getId());
                dto.setCheckIn(att.getCheckIn());
                dto.setAutoCheckedOut(att.isAutoCheckedOut());
                dto.setCheckoutNeedsReview(OvertimeReview.checkoutNeedsReview(att));
                dto.setLateCheckoutSeconds(OvertimeReview.lateCheckoutSeconds(att));
                dto.setCheckInDate(att.getCheckInDate());
                dto.setCheckOut(att.getCheckOut());
                dto.setCheckOutDate(att.getCheckOutDate());
                dto.setCheckInUtc(att.getCheckInUtc());
                dto.setCheckOutUtc(att.getCheckOutUtc());
                dto.setMinimumHour(att.getMinimumHour());
                dto.setWorkedHour(att.getWorkedHour());
                String resolvedShiftName = displayShiftName(att);
                if (resolvedShiftName != null) dto.setShiftName(resolvedShiftName);
                if (att.getWorkType() != null) dto.setWorkTypeName(att.getWorkType().getName());
                if (att.getAttendanceOvertime() != null && att.getAttendanceOvertime() > 0)
                    dto.setOvertime(att.getAttendanceOvertime());
                if (att.getMinimumHour() != null && att.getWorkedHour() != null) {
                    double pending = att.getMinimumHour() - att.getWorkedHour();
                    dto.setPendingHour(pending > 0 ? pending : 0.0);
                }

                List<AttendanceLateComeEarlyOut> les =
                        lateEarlyByAttendance.getOrDefault(att.getId(), Collections.emptyList());
                dto.setTypes(les.stream().map(le -> le.getType().name()).collect(Collectors.toList()));
                dto.setPenalties(les.size());

                // Determine status & dayType from effective attendanceStatus (auto-checkout counts as IRREGULAR)
                Attendance.AttendanceQualityStatus qs = att.effectiveAttendanceStatus();
                if (qs == Attendance.AttendanceQualityStatus.REGULARISED) {
                    dto.setStatus("regularised"); dto.setRowClass("blue"); dto.setDayType("present");
                } else if (qs == Attendance.AttendanceQualityStatus.IRREGULAR) {
                    if (att.getRegularisationStatus() == Attendance.RegularisationStatus.HAS_PENDING) {
                        dto.setStatus("regularisation_pending"); dto.setRowClass("yellow"); dto.setDayType("irregular");
                    } else {
                        dto.setStatus("irregular"); dto.setRowClass("orange"); dto.setDayType("irregular");
                    }
                } else {
                    dto.setStatus("on_time"); dto.setRowClass("green"); dto.setDayType("present");
                }
            }

            if (halfDayLeaveMap.getOrDefault(cur, false)) {
                dto.setHalfDayLeave(true);
                if (dto.getLeaveTypeName() == null && leaveDayMap.containsKey(cur)) {
                    dto.setLeaveTypeName(leaveDayMap.get(cur));
                }
            }

            if (!attendancePolicy.required(resolvedEmployeeId, cur) && !cur.isAfter(today)
                    && !"on_leave".equals(dto.getDayType()) && !"holiday".equals(dto.getDayType())
                    && !"weekly_off".equals(dto.getDayType())) {
                dto.setStatus("exempt"); dto.setDayType("exempt"); dto.setRowClass("gray");
                dto.setPenalties(0); dto.setPendingHour(0.0);
            }
            days.add(dto);
            cur = cur.plusDays(1);
        }
        return days;
    }

    // ─── Clock In / Out ───────────────────────────────────────────────────────

    @Transactional
    public AttendanceResponse clockIn(Long employeeId, Long companyId, Double latitude, Double longitude,
                                       Double accuracyMeters, String source) {
        Employee employee = employeeRepository.findById(employeeId)
                .orElseThrow(() -> new ResourceNotFoundException("Employee", employeeId));
        Company company = companyRepository.findById(companyId)
                .orElseThrow(() -> new ResourceNotFoundException("Company", companyId));
        if (!attendancePolicies.required(employee, LocalDate.now(DUBAI_ZONE)))
            throw new BadRequestException("Attendance is not required for you. No check-in is needed.");
        ShiftSchedule assignedShift = resolveAssignedShift(employee);
        if (assignedShift == null) {
            throw new BadRequestException("No shift assigned. Please contact your administrator before checking in.");
        }

        LocalDate today = LocalDate.now(DUBAI_ZONE);

        // 1. Find or create daily Attendance summary record
        Attendance att = attendanceRepository.findByEmployeeAndDateForUpdate(employeeId, today)
                .orElseGet(() -> {
                    Attendance newAtt = new Attendance();
                    newAtt.setEmployee(employee);
                    newAtt.setCompany(company);
                    newAtt.setAttendanceDate(today);
                    newAtt.setAttendanceStatus(Attendance.AttendanceQualityStatus.REGULAR);
                    applyScheduledShift(newAtt, assignedShift, effectiveWeekdayShift(assignedShift, today));
                    return attendanceRepository.save(newAtt);
                });

        // Repair an existing same-day row that was created before shift validation was enforced.
        if (configureShiftForAttendance(att)) {
            att = attendanceRepository.save(att);
        }

        // 2. Check if there's already an open activity (clocked in but not out)
        List<AttendanceActivity> activities = attendanceActivityRepository.findByEmployeeIdAndAttendanceDate(employeeId, today);
        boolean hasOpenActivity = activities.stream().anyMatch(a -> a.getClockOut() == null);

        if (hasOpenActivity) {
            return AttendanceResponse.from(att); // Already clocked in
        }

        // 3. Create new AttendanceActivity for this punch
        AttendanceActivity activity = new AttendanceActivity();
        activity.setEmployee(employee);
        activity.setAttendanceDate(today);
        activity.setClockIn(LocalTime.now(DUBAI_ZONE));
        activity.setClockInDate(today);
        activity.setInDatetime(java.time.LocalDateTime.now(DUBAI_ZONE));
        activity.setClockInLatitude(latitude);
        activity.setClockInLongitude(longitude);
        activity.setClockInAccuracyMeters(accuracyMeters);
        checkGeofenceAndEnforce(companyId, latitude, longitude, source, true).ifPresent(result -> {
            activity.setClockInWithinGeofence((Boolean) result.get("withinFence"));
            activity.setClockInDistanceMeters((Double) result.get("distance"));
        });
        attendanceActivityRepository.save(activity);

        // 4. Preserve the first-in time, but mirror the latest punch location in the daily summary.
        // Every activity also keeps its own coordinates/address for the complete punch history.
        boolean firstCheckInOfDay = att.getCheckIn() == null;
        if (firstCheckInOfDay) {
            att.setCheckIn(activity.getClockIn());
            att.setCheckInDate(today);
            att.setCheckInUtc(Instant.now());
        }
        att.setCheckInLatitude(latitude);
        att.setCheckInLongitude(longitude);
        att.setCheckInWithinGeofence(activity.getClockInWithinGeofence());
        att.setCheckInAccuracyMeters(accuracyMeters);
        if (source != null) att.setClockInSource(source);
        attendanceRepository.save(att);
        scheduleAddressResolution(att.getId(), activity.getId(), latitude, longitude, true,
                true);

        AttendanceResponse res = AttendanceResponse.from(att);
        long clockInGraceSeconds = resolveConfiguredGraceSeconds(att, true);
        boolean beyondClockInGrace = att.getShift() != null && att.getShift().getStartTime() != null
                && att.getCheckIn() != null
                && att.getCheckIn().isAfter(att.getShift().getStartTime().plusSeconds(clockInGraceSeconds));
        if (firstCheckInOfDay && res.isLateCheckIn() && beyondClockInGrace) {
            res.setPunchReasonType(AttendanceRegularisationRequest.RequestType.LATE_CHECK_IN_REASON);
        }
        if (activity.getInDatetime() != null) {
            res.setCurrentSessionStartUtc(activity.getInDatetime().atZone(DUBAI_ZONE).toInstant());
        }
        return res;
    }

    @Transactional
    public AttendanceResponse clockOut(Long attendanceId, Double latitude, Double longitude,
                                        Double accuracyMeters, String source) {
        if (Attendance.AUTO_CHECKOUT_SOURCE.equals(source)) {
            throw new BadRequestException("Automatic checkout is reserved for the attendance scheduler");
        }
        Attendance att = attendanceRepository.findByIdForUpdate(attendanceId)
                .orElseThrow(() -> new ResourceNotFoundException("Attendance", attendanceId));
        if (att.getShift() == null) {
            ShiftSchedule assignedShift = resolveAssignedShift(att.getEmployee());
            if (assignedShift == null) {
                throw new BadRequestException("No shift assigned. Please contact your administrator before checking out.");
            }
            applyScheduledShift(att, assignedShift, effectiveWeekdayShift(assignedShift, att.getAttendanceDate()));
        }
        LocalDate today = att.getAttendanceDate();
        Long employeeId = att.getEmployee().getId();

        // 1. Find the open activity for today
        List<AttendanceActivity> activities = attendanceActivityRepository.findByEmployeeIdAndAttendanceDate(employeeId, today);
        AttendanceActivity openActivity = activities.stream()
                .filter(a -> a.getClockOut() == null)
                .findFirst()
                .orElse(null);

        var checkoutNow = ZonedDateTime.now(DUBAI_ZONE);
        if (openActivity == null) {
            openActivity = automaticActivityForReplacement(att, activities, checkoutNow.toLocalDateTime()).orElse(null);
        }
        boolean replacingAutomatic = Attendance.AUTO_CHECKOUT_SOURCE.equals(att.getClockOutSource());
        boolean newCheckout = openActivity != null || att.getCheckOut() == null;
        if (replacingAutomatic && openActivity == null && att.getCheckIn() != null) {
            var checkIn = (att.getCheckInDate() != null ? att.getCheckInDate() : today).atTime(att.getCheckIn());
            if (!checkoutNow.toLocalDateTime().isAfter(checkIn)) return AttendanceResponse.from(att);
        }
        Boolean withinGeofence = null;
        if (openActivity != null) {
            openActivity.setClockOut(checkoutNow.toLocalTime());
            openActivity.setClockOutDate(checkoutNow.toLocalDate());
            openActivity.setOutDatetime(checkoutNow.toLocalDateTime());
            if (openActivity.getClockType() == AttendanceActivity.ClockType.AUTO)
                openActivity.setClockType(AttendanceActivity.ClockType.MANUAL);
            openActivity.setClockOutLatitude(latitude);
            openActivity.setClockOutLongitude(longitude);
            openActivity.setClockOutAccuracyMeters(accuracyMeters);
            Long companyId = att.getCompany() != null ? att.getCompany().getId() : null;
            var geoResult = checkGeofenceAndEnforce(companyId, latitude, longitude, source, false);
            if (geoResult.isPresent()) {
                withinGeofence = (Boolean) geoResult.get().get("withinFence");
                openActivity.setClockOutWithinGeofence(withinGeofence);
                openActivity.setClockOutDistanceMeters((Double) geoResult.get().get("distance"));
            }
            attendanceActivityRepository.save(openActivity);

            // Create a WorkRecord for this specific punch
            generatePunchWorkRecord(openActivity, att);
        }

        // 2. Update summary Attendance record
        att.setCheckOut(checkoutNow.toLocalTime());
        att.setCheckOutDate(checkoutNow.toLocalDate());
        att.setCheckOutUtc(checkoutNow.toInstant());
        att.setCheckOutLatitude(latitude);
        att.setCheckOutLongitude(longitude);
        att.setCheckOutWithinGeofence(withinGeofence);
        att.setCheckOutAccuracyMeters(accuracyMeters);
        if (source != null || replacingAutomatic) att.setClockOutSource(source);
        if (replacingAutomatic) att.setCheckoutNeedsReview(false);

        attendanceRepository.save(att);
        autoComputeOnCheckout(att);
        scheduleAddressResolution(att.getId(), openActivity != null ? openActivity.getId() : null,
                latitude, longitude, false, true);

        AttendanceResponse res = AttendanceResponse.from(att);
        long clockOutGraceSeconds = resolveConfiguredGraceSeconds(att, false);
        if (newCheckout && res.isLateCheckOut() && OvertimeReview.lateCheckoutSeconds(att) > clockOutGraceSeconds) {
            res.setPunchReasonType(AttendanceRegularisationRequest.RequestType.LATE_CHECK_OUT_REASON);
        }
        return res;
    }

    @Transactional
    public void autoClockOut(Long headOfficeId, Long companyId, Long attendanceId, Instant now) {
        Instant enabledSince = autoCheckoutSettings.lockEnabledSince(headOfficeId);
        if (enabledSince == null) return;
        Attendance att = attendanceRepository.findByIdForUpdate(attendanceId).orElse(null);
        if (att == null || !att.isActive() || att.getCompany() == null || !companyId.equals(att.getCompany().getId())
                || att.getEmployee() == null || !att.getEmployee().isActive()
                || att.getEmployee().getCompany() == null || !companyId.equals(att.getEmployee().getCompany().getId())
                || att.getCheckIn() == null || Boolean.TRUE.equals(att.getIsHoliday())
                || att.getRegularisationStatus() == Attendance.RegularisationStatus.HAS_PENDING
                || !attendancePolicies.required(att.getEmployee(), att.getAttendanceDate())) return;

        LocalDateTime end = CheckoutReminderService.scheduledEnd(att.getAttendanceDate(), shiftForAttendance(att));
        if (end == null) return;
        ZonedDateTime checkout = end.atZone(DUBAI_ZONE);
        long graceSeconds = resolveClockOutGraceSeconds(att);
        if (!automaticCheckoutDue(checkout, enabledSince, now, graceSeconds)) return;

        List<AttendanceActivity> activities = attendanceActivityRepository
                .findByEmployeeIdAndAttendanceDate(att.getEmployee().getId(), att.getAttendanceDate());
        // Ambiguous or already-closed sessions remain available for manual correction.
        List<AttendanceActivity> open = activities.stream().filter(a -> a.getClockOut() == null).toList();
        if (open.size() != 1 || open.getFirst().getClockIn() == null) return;
        AttendanceActivity activity = open.getFirst();
        var start = activityStart(activity, att.getAttendanceDate());
        if (!end.isAfter(start)) return;
        if (att.getCheckOutUtc() != null && !start.atZone(DUBAI_ZONE).toInstant().isAfter(att.getCheckOutUtc())) return;
        if (att.getCheckOutUtc() == null && att.getCheckOut() != null) {
            LocalDate lastDate = att.getCheckOutDate() != null ? att.getCheckOutDate() : att.getAttendanceDate();
            if (!start.isAfter(lastDate.atTime(att.getCheckOut()))) return;
        }

        configureShiftForAttendance(att);
        activity.setClockType(AttendanceActivity.ClockType.AUTO);
        activity.setClockOut(end.toLocalTime());
        activity.setClockOutDate(end.toLocalDate());
        activity.setOutDatetime(end);
        attendanceActivityRepository.save(activity);

        att.setCheckOut(end.toLocalTime());
        att.setCheckOutDate(end.toLocalDate());
        att.setCheckOutUtc(checkout.toInstant());
        att.setClockOutSource(Attendance.AUTO_CHECKOUT_SOURCE);
        att.setClockOutDeviceName(null);
        att.setCheckOutLatitude(null);
        att.setCheckOutLongitude(null);
        att.setCheckOutAccuracyMeters(null);
        att.setCheckOutWithinGeofence(null);
        att.setCheckOutAddress(null);
        autoComputeOnCheckout(att);
    }

    @Transactional
    public void recalculateAfterAutomaticCheckoutReplacement(Attendance attendance) {
        autoComputeOnCheckout(attendance);
    }

    static boolean automaticCheckoutDue(ZonedDateTime shiftEnd, Instant enabledSince, Instant now) {
        return automaticCheckoutDue(shiftEnd, enabledSince, now, AUTO_CHECKOUT_GRACE_MINUTES * 60L);
    }

    static boolean automaticCheckoutDue(ZonedDateTime shiftEnd, Instant enabledSince, Instant now, long graceSeconds) {
        Instant end = shiftEnd.toInstant();
        return !end.isBefore(enabledSince) && !now.isBefore(end.plusSeconds(Math.max(0L, graceSeconds)))
                && now.isBefore(end.plusSeconds(24 * 60 * 60L));
    }

    /** Resolve clock-out grace seconds for auto-checkout (falls back to AUTO_CHECKOUT_GRACE_MINUTES if unconfigured). */
    private long resolveClockOutGraceSeconds(Attendance att) {
        long configured = resolveConfiguredGraceSeconds(att, false);
        return configured > 0 ? configured : AUTO_CHECKOUT_GRACE_MINUTES * 60L;
    }

    /** Resolve configured GraceTime seconds from company -> org default when Apply on Clock In/Out is enabled. */
    private long resolveConfiguredGraceSeconds(Attendance att, boolean forClockIn) {
        if (att.getCompany() == null) return 0L;
        Long companyId = att.getCompany().getId();
        var companyGrace = graceTimeRepository.findFirstByCompanyIdAndIsDefaultTrue(companyId)
                .filter(g -> Boolean.TRUE.equals(forClockIn ? g.getAllowedClockIn() : g.getAllowedClockOut())
                        && g.getAllowedTimeInSeconds() != null && g.getAllowedTimeInSeconds() > 0);
        if (companyGrace.isPresent()) {
            return companyGrace.get().getAllowedTimeInSeconds();
        }
        Organization org = att.getCompany().getOrganization();
        if (org != null) {
            var orgGrace = graceTimeRepository.findFirstByOrganizationIdAndIsDefaultTrue(org.getId())
                    .filter(g -> Boolean.TRUE.equals(forClockIn ? g.getAllowedClockIn() : g.getAllowedClockOut())
                            && g.getAllowedTimeInSeconds() != null && g.getAllowedTimeInSeconds() > 0);
            if (orgGrace.isPresent()) {
                return orgGrace.get().getAllowedTimeInSeconds();
            }
        }
        return 0L;
    }

    /** Identify the estimated checkout so a later real punch can replace it without losing breaks. */
    public static Optional<AttendanceActivity> automaticActivityForReplacement(
            Attendance attendance, List<AttendanceActivity> activities, LocalDateTime realCheckout) {
        if (!Attendance.AUTO_CHECKOUT_SOURCE.equals(attendance.getClockOutSource())
                || attendance.getCheckOutUtc() == null) return Optional.empty();
        LocalDateTime estimate = attendance.getCheckOutUtc().atZone(DUBAI_ZONE).toLocalDateTime();
        return activities.stream()
                .filter(activity -> activity.getClockType() == AttendanceActivity.ClockType.AUTO
                        && estimate.equals(activity.getOutDatetime()) && activity.getClockIn() != null
                        && realCheckout.isAfter(activityStart(activity, attendance.getAttendanceDate())))
                .findFirst();
    }

    private static LocalDateTime activityStart(AttendanceActivity activity, LocalDate attendanceDate) {
        if (activity.getInDatetime() != null) return activity.getInDatetime();
        LocalDate date = activity.getClockInDate() != null ? activity.getClockInDate() : attendanceDate;
        return date.atTime(activity.getClockIn());
    }

    /**
     * Tags the punch with geofence status and, when the company has enforcement turned on, blocks
     * self-service (non-"manual") punches that are outside the fence or missing GPS entirely.
     * Admin-manual entries are always exempt since the admin isn't physically on-site.
     */
    private Optional<Map<String, Object>> checkGeofenceAndEnforce(Long companyId, Double latitude, Double longitude,
                                                                    String source, boolean isCheckIn) {
        boolean locationRequired = source != null && !"manual".equals(source) && !"device".equals(source);
        if (locationRequired && (latitude == null || longitude == null)) {
            String action = isCheckIn ? "in" : "out";
            throw new BadRequestException("Location access is required to clock " + action
                    + ". Enable location permission and try again.");
        }
        if (latitude != null && (latitude < -90 || latitude > 90)
                || longitude != null && (longitude < -180 || longitude > 180)) {
            throw new BadRequestException("Invalid location coordinates.");
        }
        Optional<Map<String, Object>> result = geoFencingService.evaluateLocation(companyId, latitude, longitude);
        result.ifPresent(r -> {
            boolean enforce = Boolean.TRUE.equals(r.get("enforceGeofence"));
            if (!enforce || "manual".equals(source)) return;
            Boolean withinFence = (Boolean) r.get("withinFence");
            String action = isCheckIn ? "in" : "out";
            if (withinFence == null) {
                throw new BadRequestException("Location access is required to clock " + action + ". Please enable location and try again.");
            }
            if (!withinFence) {
                Double distance = (Double) r.get("distance");
                throw new BadRequestException("You're " + Math.round(distance) + "m from the office — outside the allowed range to clock " + action + ".");
            }
        });
        return result;
    }

    /**
     * Reverse geocoding is a slow external call — deferred until the enclosing transaction commits,
     * since the async resolver runs on its own thread/connection and would otherwise race against
     * this method's still-uncommitted writes.
     */
    private void scheduleAddressResolution(Long attendanceId, Long activityId, Double latitude, Double longitude,
                                           boolean isClockIn, boolean updateAttendanceSummary) {
        if (latitude == null || longitude == null) return;
        String tenantSchema = com.example.demo.common.tenant.TenantContext.getTenant();
        org.springframework.transaction.support.TransactionSynchronizationManager.registerSynchronization(
                new org.springframework.transaction.support.TransactionSynchronization() {
                    @Override
                    public void afterCommit() {
                        if (isClockIn) {
                            attendanceAddressResolver.resolveClockInAddress(attendanceId, activityId, tenantSchema,
                                    latitude, longitude, updateAttendanceSummary);
                        } else {
                            attendanceAddressResolver.resolveClockOutAddress(attendanceId, activityId, tenantSchema,
                                    latitude, longitude, updateAttendanceSummary);
                        }
                    }
                });
    }

    private ShiftSchedule resolveAssignedShift(Employee employee) {
        if (employee.getShift() != null) return employee.getShift();
        return employeeWorkInformationRepository.findByEmployeeId(employee.getId())
                .map(workInfo -> workInfo.getShift())
                .orElse(null);
    }

    public ShiftSchedule shiftForDate(Employee employee, LocalDate date) {
        return effectiveWeekdayShift(resolveAssignedShift(employee), date);
    }

    /** The employee's assigned schedule name, separate from day-specific timing variants. */
    public String assignedShiftName(Employee employee) {
        ShiftSchedule assigned = resolveAssignedShift(employee);
        return assigned == null ? null : assigned.getName();
    }

    /** Return the assigned shift's name when an attendance record uses one of its weekday timing overrides. */
    public String displayShiftName(Attendance att) {
        if (att == null) return null;
        ShiftSchedule assigned = resolveAssignedShift(att.getEmployee());
        if (att.getShift() == null) {
            return assigned != null ? assigned.getName() : null;
        }
        if (assigned != null && assigned.getWeekdayShiftIds() != null
                && assigned.getWeekdayShiftIds().containsValue(att.getShift().getId())) {
            return assigned.getName();
        }
        return att.getShift().getName();
    }

    /** Resolve the captured attendance shift and its explicit daily override without changing the record. */
    public ShiftSchedule shiftForAttendance(Attendance attendance) {
        var base = attendance.getShift() != null ? attendance.getShift() : resolveAssignedShift(attendance.getEmployee());
        return effectiveWeekdayShift(base, attendance.getAttendanceDate());
    }

    public WeeklyShiftSchedule weeklyShiftSchedule(Employee employee, LocalDate date) {
        ShiftSchedule base = resolveAssignedShift(employee);
        if (base == null) return new WeeklyShiftSchedule(null, DUBAI_ZONE.toString(), List.of());
        LocalDate monday = date.with(java.time.temporal.TemporalAdjusters.previousOrSame(java.time.DayOfWeek.MONDAY));
        List<WeeklyShiftDay> days = java.util.stream.IntStream.range(0, 7).mapToObj(offset -> {
            LocalDate current = monday.plusDays(offset);
            ShiftSchedule shift = effectiveWeekdayShift(base, current);
            boolean off = shift.getWeeklyOffDays() != null && java.util.Arrays.stream(shift.getWeeklyOffDays().split(","))
                    .anyMatch(day -> current.getDayOfWeek().name().equalsIgnoreCase(day.strip()));
            boolean overnight = shift.getStartTime() != null && shift.getEndTime() != null
                    && shift.getEndTime().isBefore(shift.getStartTime());
            Double hours = shift.getMinimumWorkingHour() == null ? null
                    : normalizeMinimumWorkingHours(shift.getMinimumWorkingHour());
            return new WeeklyShiftDay(current, current.getDayOfWeek().name(), base.getName(),
                    off ? null : shift.getStartTime(), off ? null : shift.getEndTime(),
                    off ? null : hours, off, !off && overnight);
        }).toList();
        return new WeeklyShiftSchedule(base.getName(), DUBAI_ZONE.toString(), days);
    }

    public record WeeklyShiftSchedule(String name, String timeZone, List<WeeklyShiftDay> days) {}
    public record WeeklyShiftDay(LocalDate date, String day, String shiftName, LocalTime startTime,
                                 LocalTime endTime, Double requiredHours, boolean weekOff, boolean endsNextDay) {}

    /**
     * Resolve one explicit weekday substitution; never infer one from a shift name or another company.
     * The resolved shift is stored on the attendance row, not on the employee's assignment.
     */
    public boolean configureShiftForAttendance(Attendance attendance) {
        var current = attendance.getShift();
        var base = current != null ? current
                : attendance.getEmployee() == null ? null : resolveAssignedShift(attendance.getEmployee());
        var effective = effectiveWeekdayShift(base, attendance.getAttendanceDate());
        if (effective == null || effective == current) return false;
        applyScheduledShift(attendance, base, effective);
        return true;
    }

    private ShiftSchedule effectiveWeekdayShift(ShiftSchedule base, LocalDate date) {
        if (base == null || date == null || base.getWeekdayShiftIds() == null || base.getCompany() == null) return base;
        var day = date.getDayOfWeek();
        Long alternateId = base.getWeekdayShiftIds().get(day);
        if (alternateId == null || alternateId.equals(base.getId())) return base;
        return shiftScheduleRepository.findById(alternateId)
                .filter(ShiftSchedule::isActive)
                .filter(s -> s.getCompany() != null && Objects.equals(s.getCompany().getId(), base.getCompany().getId()))
                .filter(s -> s.getStartTime() != null && s.getEndTime() != null && !s.getStartTime().equals(s.getEndTime()))
                .filter(s -> s.getWeekdayShiftIds() == null || !s.getWeekdayShiftIds().containsKey(day))
                .filter(s -> s.getWeeklyOffDays() == null || java.util.Arrays.stream(s.getWeeklyOffDays().split(","))
                        .noneMatch(off -> day.name().equalsIgnoreCase(off.trim())))
                .orElse(base);
    }

    private Map<Long, ShiftSchedule> assignedShifts(Collection<Employee> employees) {
        Map<Long, ShiftSchedule> shifts = new HashMap<>();
        List<Long> workInfoEmployeeIds = new ArrayList<>();
        for (Employee employee : employees) {
            if (employee.getShift() != null) shifts.put(employee.getId(), employee.getShift());
            else workInfoEmployeeIds.add(employee.getId());
        }
        if (!workInfoEmployeeIds.isEmpty()) {
            employeeWorkInformationRepository.findByEmployeeIdIn(workInfoEmployeeIds).forEach(workInfo -> {
                if (workInfo.getEmployee() != null && workInfo.getShift() != null) {
                    shifts.putIfAbsent(workInfo.getEmployee().getId(), workInfo.getShift());
                }
            });
        }
        return shifts;
    }

    private boolean isWeekOff(ShiftSchedule assigned, LocalDate date) {
        if (date == null) return false;
        ShiftSchedule effective = effectiveWeekdayShift(assigned, date);
        if (effective == null) return date.getDayOfWeek().getValue() >= 6;
        String weeklyOffDays = effective.getWeeklyOffDays();
        if (weeklyOffDays == null || weeklyOffDays.isBlank()) return false;
        return Arrays.stream(weeklyOffDays.split(","))
                .map(String::trim)
                .filter(day -> !day.isEmpty())
                .anyMatch(date.getDayOfWeek().name()::equalsIgnoreCase);
    }

    private void applyShift(Attendance attendance, ShiftSchedule shift) {
        attendance.setShift(shift);
        if (shift.getMinimumWorkingHour() != null) {
            attendance.setMinimumHour(normalizeMinimumWorkingHours(shift.getMinimumWorkingHour()));
        }
    }

    private void applyScheduledShift(Attendance attendance, ShiftSchedule base, ShiftSchedule effective) {
        applyShift(attendance, effective);
        if (base != effective && effective.getMinimumWorkingHour() == null) {
            long seconds = ChronoUnit.SECONDS.between(effective.getStartTime(), effective.getEndTime());
            attendance.setMinimumHour((seconds < 0 ? seconds + 86400 : seconds) / 3600.0);
        }
    }

    // ─── Not Clocked In / Out ─────────────────────────────────────────────────

    @Transactional(readOnly = true)
    public List<Map<String, Object>> getNotClockedIn(Long companyId, LocalDate date) {
        List<Employee> allActive = employeeRepository.findByCompanyIdAndIsActiveTrue(companyId);
        var attendancePolicy = attendancePolicies.index(companyId, allActive.stream().map(Employee::getId).toList(), date);
        allActive = allActive.stream().filter(employee -> attendancePolicy.required(employee.getId(), date)).toList();
        List<Attendance> attendances = attendanceRepository.findByCompanyIdAndAttendanceDate(companyId, date);
        Set<Long> presentIds = new HashSet<>();
        for (Attendance a : attendances) {
            if (a.getEmployee() != null) presentIds.add(a.getEmployee().getId());
        }
        Map<Long, ShiftSchedule> employeeShifts = assignedShifts(allActive);
        List<Map<String, Object>> result = new ArrayList<>();
        for (Employee emp : allActive) {
            if (!presentIds.contains(emp.getId()) && !isWeekOff(employeeShifts.get(emp.getId()), date)) {
                Map<String, Object> m = new LinkedHashMap<>();
                m.put("id", emp.getId());
                m.put("name", emp.getFirstName() + " " + (emp.getLastName() != null ? emp.getLastName() : ""));
                m.put("department", emp.getDepartment() != null ? emp.getDepartment().getName() : null);
                result.add(m);
            }
        }
        return result;
    }

    @Transactional(readOnly = true)
    public List<Map<String, Object>> getNotClockedOut(Long companyId, LocalDate date) {
        List<Attendance> notOut = attendanceRepository.findByCompanyIdAndAttendanceDateAndCheckInIsNotNullAndCheckOutIsNull(companyId, date);
        var attendancePolicy = attendancePolicies.index(companyId, notOut.stream().filter(a -> a.getEmployee() != null).map(a -> a.getEmployee().getId()).toList(), date);
        List<Map<String, Object>> result = new ArrayList<>();
        for (Attendance a : notOut) {
            Employee emp = a.getEmployee();
            if (emp != null && attendancePolicy.required(emp.getId(), date)) {
                Map<String, Object> m = new LinkedHashMap<>();
                m.put("id", emp.getId());
                m.put("name", emp.getFirstName() + " " + (emp.getLastName() != null ? emp.getLastName() : ""));
                m.put("department", emp.getDepartment() != null ? emp.getDepartment().getName() : null);
                m.put("attendanceId", a.getId());
                m.put("checkIn", a.getCheckIn());
                result.add(m);
            }
        }
        return result;
    }

    // ─── Today's Attendance ───────────────────────────────────────────────────

    @Transactional(readOnly = true)
    public List<AttendanceResponse> getTodayAttendance(Long companyId) {
        return policyResponses(attendanceRepository.findByCompanyIdAndAttendanceDate(companyId, LocalDate.now(DUBAI_ZONE)));
    }

    // ─── Dashboard ────────────────────────────────────────────────────────────

    @Transactional(readOnly = true)
    public Map<String, Object> getDashboard(Long companyId, LocalDate date, Long departmentId) {
        LocalDate targetDate = date != null ? date : LocalDate.now(DUBAI_ZONE);

        List<Employee> allActive = employeeRepository.findByCompanyIdAndIsActiveTrue(companyId);
        if (departmentId != null) {
            allActive = allActive.stream()
                    .filter(e -> e.getDepartment() != null && departmentId.equals(e.getDepartment().getId()))
                    .collect(Collectors.toList());
        }
        long totalEmployees = allActive.size();
        var attendancePolicy = attendancePolicies.index(companyId, allActive.stream().map(Employee::getId).toList(), targetDate);
        long exemptEmployees = allActive.stream().filter(employee -> !attendancePolicy.required(employee.getId(), targetDate)).count();
        allActive = allActive.stream().filter(employee -> attendancePolicy.required(employee.getId(), targetDate)).toList();

        Set<Long> activeEmpIds = allActive.stream().map(Employee::getId).collect(Collectors.toSet());

        List<Attendance> presentRecords = attendanceRepository.findByCompanyIdAndAttendanceDateAndCheckInIsNotNull(companyId, targetDate)
                .stream().filter(a -> a.getEmployee() != null && activeEmpIds.contains(a.getEmployee().getId()))
                .collect(Collectors.toList());
        long presentToday = presentRecords.size();
        Set<Long> presentEmployeeIds = presentRecords.stream().map(a -> a.getEmployee().getId()).collect(Collectors.toSet());
        Map<Long, ShiftSchedule> employeeShifts = assignedShifts(allActive);
        long weekOffToday = allActive.stream()
                .filter(employee -> !presentEmployeeIds.contains(employee.getId())
                        && isWeekOff(employeeShifts.get(employee.getId()), targetDate))
                .count();
        long absentToday = Math.max(0, totalEmployees - exemptEmployees - presentToday - weekOffToday);
        long notOutYet = presentRecords.stream().filter(a -> a.getCheckOut() == null).count();

        List<Attendance> dayAttendances = attendanceRepository.findByCompanyIdAndAttendanceDate(companyId, targetDate)
                .stream().filter(a -> a.getEmployee() != null && activeEmpIds.contains(a.getEmployee().getId()))
                .collect(Collectors.toList());
        long lateCount = dayAttendances.stream()
                .flatMap(a -> lateComeEarlyOutRepository.findByAttendanceId(a.getId()).stream())
                .filter(le -> le.getType() == AttendanceLateComeEarlyOut.EntryType.LATE_COME
                           && !Boolean.TRUE.equals(le.getIsRegularised()))
                .count();
        long irregularToday = dayAttendances.stream()
                .filter(a -> a.effectiveAttendanceStatus() == Attendance.AttendanceQualityStatus.IRREGULAR)
                .count();

        // Hours by department breakdown — last 7 days ending at targetDate
        LocalDate weekStart = targetDate.minusDays(6);
        List<Attendance> weekAttendances = attendanceRepository.findByCompanyIdAndAttendanceDateBetween(companyId, weekStart, targetDate)
                .stream().filter(a -> a.getEmployee() != null && activeEmpIds.contains(a.getEmployee().getId()))
                .collect(Collectors.toList());
        Map<String, Double> hoursByDeptMap = new LinkedHashMap<>();
        for (Attendance a : weekAttendances) {
            if (a.getEmployee().getDepartment() != null && a.getWorkedHour() != null) {
                String deptName = a.getEmployee().getDepartment().getName();
                hoursByDeptMap.merge(deptName, a.getWorkedHour(), Double::sum);
            }
        }
        List<Map<String, Object>> hoursByDepartment = hoursByDeptMap.entrySet().stream()
                .map(e -> {
                    Map<String, Object> m = new LinkedHashMap<>();
                    m.put("department", e.getKey());
                    m.put("totalHours", Math.round(e.getValue() * 10.0) / 10.0);
                    return m;
                }).collect(Collectors.toList());

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("totalEmployees", totalEmployees);
        result.put("attendanceExempt", exemptEmployees);
        result.put("attendanceRequiredEmployees", totalEmployees - exemptEmployees);
        result.put("presentToday", presentToday);
        result.put("absentToday", absentToday);
        result.put("notOutYet", notOutYet);
        result.put("lateCount", lateCount);
        result.put("irregularToday", irregularToday);
        result.put("hoursByDepartment", hoursByDepartment);
        return result;
    }

    // ─── Excel Export / Import ────────────────────────────────────────────────

    @Transactional(readOnly = true)
    public void exportToExcel(Long companyId, List<Long> employeeIds, LocalDate from, LocalDate to, HttpServletResponse response) throws IOException {
        response.setContentType("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
        response.setHeader("Content-Disposition", "attachment; filename=attendance.xlsx");
        response.getOutputStream().write(exportToExcelBytes(companyId, employeeIds, from, to, true, false));
    }

    @Transactional(readOnly = true)
    public byte[] exportToExcelBytes(Long companyId, List<Long> employeeIds, LocalDate from, LocalDate to) throws IOException {
        return exportToExcelBytes(companyId, employeeIds, from, to, false, true);
    }

    private byte[] exportToExcelBytes(Long companyId, List<Long> employeeIds, LocalDate from, LocalDate to,
                                     boolean clampToToday, boolean compactColumns) throws IOException {
        // Build full-view rows (same logic as getFullView) so export mirrors the web
        LocalDate today = LocalDate.now();
        LocalDate start = from != null ? from : today;
        LocalDate end   = to != null ? (clampToToday && to.isAfter(today) ? today : to) : today;

        List<Employee> employees;
        if (employeeIds != null && !employeeIds.isEmpty()) {
            employees = employeeRepository.findByCompanyIdAndIsActiveTrue(companyId).stream()
                    .filter(e -> employeeIds.contains(e.getId())).collect(Collectors.toList());
        } else {
            employees = employeeRepository.findByCompanyIdAndIsActiveTrue(companyId);
        }
        Map<Long, ShiftSchedule> employeeShifts = assignedShifts(employees);

        var attendancePolicy = attendancePolicies.index(companyId, employees.stream().map(Employee::getId).toList(), end);
        Map<String, Attendance> attMap = new HashMap<>();
        attendanceRepository.findByCompanyIdAndAttendanceDateBetween(companyId, start, end)
                .forEach(a -> { if (a.getEmployee() != null) attMap.put(a.getEmployee().getId() + "_" + a.getAttendanceDate(), a); });

        Map<Long, List<LeaveRequest>> leaveMap = leaveRequestRepository
                .findApprovedByCompanyAndDateRange(companyId, start, end).stream()
                .collect(Collectors.groupingBy(lr -> lr.getEmployee().getId()));

        Set<LocalDate> holidayDates = new HashSet<>();
        holidayRepository.findByCompanyIdAndDateRange(companyId, start, end)
                .forEach(h -> { LocalDate d = h.getStartDate(); while (!d.isAfter(h.getEndDate())) { holidayDates.add(d); d = d.plusDays(1); } });

        // Build rows date-desc
        List<AttendanceResponse> rows = new ArrayList<>();
        LocalDate cursor = end;
        while (!cursor.isBefore(start)) {
            for (Employee emp : employees) {
                String key = emp.getId() + "_" + cursor;
                AttendanceResponse row;
                if (attMap.containsKey(key)) {
                    row = AttendanceResponse.from(attMap.get(key));
                } else {
                    LocalDate fc = cursor;
                    LeaveRequest ml = leaveMap.getOrDefault(emp.getId(), List.of()).stream()
                            .filter(lr -> !fc.isBefore(lr.getStartDate()) && !fc.isAfter(lr.getEndDate())).findFirst().orElse(null);
                    boolean isWeekend = isWeekOff(employeeShifts.get(emp.getId()), cursor);
                    String ds = ml != null ? "ON_LEAVE"
                              : holidayDates.contains(cursor) ? "HOLIDAY"
                              : isWeekend ? "WEEK_OFF"
                              : "ABSENT";
                    String ltn = ml != null && ml.getLeaveType() != null ? ml.getLeaveType().getName() : null;
                    row = AttendanceResponse.fromVirtual(emp, cursor, ds, ltn);
                }
                ApprovedLeaveOverlay.apply(row, leaveMap.getOrDefault(emp.getId(), List.of()));
                rows.add(applyPolicy(row, attendancePolicy));
            }
            cursor = cursor.minusDays(1);
        }

        try (XSSFWorkbook wb = new XSSFWorkbook(); ByteArrayOutputStream output = new ByteArrayOutputStream()) {
            Sheet sheet = wb.createSheet("Attendance");
            sheet.setDefaultRowHeightInPoints(20);

            XSSFCellStyle titleStyle       = xlTitleStyle(wb, "1E1B4B");
            XSSFCellStyle headerStyle      = xlHeaderStyle(wb, "6366F1");
            XSSFCellStyle evenStyle        = xlBodyStyle(wb, "EEF2FF");
            XSSFCellStyle oddStyle         = xlBodyStyle(wb, "FFFFFF");
            XSSFCellStyle regularStyle     = xlBadgeStyle(wb, "10B981");
            XSSFCellStyle irregularStyle   = xlBadgeStyle(wb, "EF4444");
            XSSFCellStyle regularisedStyle = xlBadgeStyle(wb, "6366F1");
            XSSFCellStyle weekOffStyle     = xlBadgeStyle(wb, "6B7280");
            XSSFCellStyle absentStyle      = xlBadgeStyle(wb, "F87171");
            XSSFCellStyle leaveStyle       = xlBadgeStyle(wb, "818CF8");
            leaveStyle.setWrapText(true);
            XSSFCellStyle holidayStyle     = xlBadgeStyle(wb, "9CA3AF");

            String[] columns = compactColumns
                    ? new String[]{
                            "Employee ID", "Employee Name", "Branch", "Date", "In Time", "In Address",
                            "Out Time", "Out Address", "Worked Hours", "Status"
                    }
                    : new String[]{
                            "Employee ID", "Employee Name", "Branch", "Date", "In Time", "In Lat", "In Long", "In Address",
                            "Out Time", "Out Lat", "Out Long", "Out Address", "Worked Hours", "OT Hours", "Status", "Source", "Device"
                    };

            Row titleRow = sheet.createRow(0);
            titleRow.setHeightInPoints(30);
            Cell titleCell = titleRow.createCell(0);
            titleCell.setCellValue(compactColumns ? "GrechaHR  |  Attendance Report" : "GrechaHR  |  Attendance Export");
            titleCell.setCellStyle(titleStyle);
            sheet.addMergedRegion(new CellRangeAddress(0, 0, 0, columns.length - 1));
            for (int i = 1; i < columns.length; i++) titleRow.createCell(i).setCellStyle(titleStyle);

            Row headerRow = sheet.createRow(1);
            headerRow.setHeightInPoints(22);
            for (int i = 0; i < columns.length; i++) {
                Cell cell = headerRow.createCell(i);
                cell.setCellValue(columns[i]);
                cell.setCellStyle(headerStyle);
            }

            java.time.format.DateTimeFormatter timeFmt = java.time.format.DateTimeFormatter.ofPattern("HH:mm:ss");
            int rowNum = 2;
            for (AttendanceResponse r : rows) {
                Row row = sheet.createRow(rowNum);
                row.setHeightInPoints(18);
                XSSFCellStyle base = rowNum % 2 == 0 ? evenStyle : oddStyle;

                String inTimeStr  = r.getCheckIn()  != null ? (compactColumns ? r.getCheckIn().format(timeFmt)  : r.getCheckIn().toString())  : "";
                String outTimeStr = r.getCheckOut() != null ? (compactColumns ? r.getCheckOut().format(timeFmt) : r.getCheckOut().toString()) : "";

                // Worked hours as "Xh Ym"
                Double wh = r.getWorkedHour();
                String hoursLabel = "";
                if (wh != null && wh > 0) {
                    int h = (int) Math.floor(wh);
                    int m = (int) Math.round((wh - h) * 60);
                    hoursLabel = m > 0 ? h + "h " + m + "m" : h + "h";
                }

                // Status label — use displayStatus, show leave type name for ON_LEAVE
                String ds = r.getDisplayStatus() != null ? r.getDisplayStatus() : "REGULAR";
                String statusLabel = switch (ds) {
                    case "ON_LEAVE"    -> r.getLeaveTypeName() != null ? r.getLeaveTypeName() : "On Leave";
                    case "ABSENT"      -> "Absent";
                    case "HOLIDAY"     -> "Holiday";
                    case "WEEK_OFF"    -> "Week Off";
                    case "REGULAR"     -> "Regular";
                    case "IRREGULAR"   -> "Irregular";
                    case "REGULARISED" -> "Regularised";
                    default            -> ds;
                };
                XSSFCellStyle statusStyle = switch (ds) {
                    case "REGULAR"     -> regularStyle;
                    case "REGULARISED" -> regularisedStyle;
                    case "IRREGULAR"   -> irregularStyle;
                    case "ABSENT"      -> absentStyle;
                    case "ON_LEAVE"    -> leaveStyle;
                    case "WEEK_OFF"    -> weekOffStyle;
                    default            -> holidayStyle;
                };

                if (compactColumns) {
                    xlCell(row, 0, r.getEmployeeBadgeId() != null ? r.getEmployeeBadgeId() : "", base);
                    xlCell(row, 1, r.getEmployeeName() != null ? r.getEmployeeName() : "", base);
                    xlCell(row, 2, r.getCompanyName() != null ? r.getCompanyName() : "", base);
                    xlCell(row, 3, r.getAttendanceDate() != null ? r.getAttendanceDate().toString() : "", base);
                    xlCell(row, 4, inTimeStr, base);
                    xlCell(row, 5, r.getCheckInAddress() != null ? r.getCheckInAddress() : "", base);
                    xlCell(row, 6, outTimeStr, base);
                    xlCell(row, 7, r.getCheckOutAddress() != null ? r.getCheckOutAddress() : "", base);
                    xlCell(row, 8, hoursLabel, base);
                    Cell statusCell = row.createCell(9);
                    statusCell.setCellValue(statusLabel);
                    statusCell.setCellStyle(statusStyle);
                    if ("ON_LEAVE".equals(ds)) row.setHeightInPoints(statusLabel.length() > 75 ? 45 : 30);
                } else {
                    xlCell(row, 0, r.getEmployeeBadgeId() != null ? r.getEmployeeBadgeId() : "", base);
                    xlCell(row, 1, r.getEmployeeName() != null ? r.getEmployeeName() : "", base);
                    xlCell(row, 2, r.getCompanyName() != null ? r.getCompanyName() : "", base);
                    xlCell(row, 3, r.getAttendanceDate() != null ? r.getAttendanceDate().toString() : "", base);
                    xlCell(row, 4, inTimeStr, base);
                    xlCell(row, 5, r.getCheckInLatitude()  != null ? r.getCheckInLatitude().toString()  : "", base);
                    xlCell(row, 6, r.getCheckInLongitude() != null ? r.getCheckInLongitude().toString() : "", base);
                    xlCell(row, 7, r.getCheckInAddress() != null ? r.getCheckInAddress() : "", base);
                    xlCell(row, 8, outTimeStr, base);
                    xlCell(row, 9, r.getCheckOutLatitude()  != null ? r.getCheckOutLatitude().toString()  : "", base);
                    xlCell(row, 10, r.getCheckOutLongitude() != null ? r.getCheckOutLongitude().toString() : "", base);
                    xlCell(row, 11, r.getCheckOutAddress() != null ? r.getCheckOutAddress() : "", base);
                    xlCell(row, 12, hoursLabel, base);

                    // OT hours as "Xh Ym"
                    Double ot = r.getAttendanceOvertime();
                    String otLabel = "";
                    if (ot != null && ot > 0) {
                        int h = (int) Math.floor(ot);
                        int m = (int) Math.round((ot - h) * 60);
                        otLabel = m > 0 ? h + "h " + m + "m" : h + "h";
                    }
                    xlCell(row, 13, otLabel, base);

                    Cell statusCell = row.createCell(14);
                    statusCell.setCellValue(statusLabel);
                    statusCell.setCellStyle(statusStyle);
                    if ("ON_LEAVE".equals(ds)) row.setHeightInPoints(statusLabel.length() > 75 ? 45 : 30);

                    // Source — prefer the checkout source (latest known), fall back to check-in source
                    String source = r.getClockOutSource() != null ? r.getClockOutSource() : r.getClockInSource();
                    xlCell(row, 15, source != null ? source : "", base);

                    // Device — prefer the checkout device, fall back to check-in device
                    String device = r.getClockOutDeviceName() != null ? r.getClockOutDeviceName() : r.getClockInDeviceName();
                    xlCell(row, 16, device != null ? device : "", base);
                }

                rowNum++;
            }

            int[] widths = compactColumns
                    ? new int[]{3500, 6500, 5000, 3200, 3200, 9500, 3200, 9500, 3600, 11000}
                    : new int[]{3500, 6500, 4500, 3000, 3000, 3200, 3200, 6500, 3000, 3200, 3200, 6500, 3500, 3000, 11000, 3200, 4000};
            for (int i = 0; i < widths.length; i++) sheet.setColumnWidth(i, widths[i]);

            sheet.createFreezePane(0, 2);
            wb.write(output);
            return output.toByteArray();
        }
    }

    @Transactional(readOnly = true)
    public void exportWorkRecordsToExcel(Long companyId, Long employeeId, Boolean calculated, LocalDate from, LocalDate to, HttpServletResponse response) throws IOException {
        Specification<WorkRecord> spec = Specification.where((root, query, cb) -> cb.equal(root.get("company").get("id"), companyId));
        if (employeeId != null) {
            spec = spec.and((root, query, cb) -> cb.equal(root.get("employee").get("id"), employeeId));
        }
        if (calculated != null) {
            spec = spec.and((root, query, cb) -> cb.equal(root.get("isAttendanceRecord"), calculated));
        }
        if (from != null) {
            spec = spec.and((root, query, cb) -> cb.greaterThanOrEqualTo(root.get("date"), from));
        }
        if (to != null) {
            spec = spec.and((root, query, cb) -> cb.lessThanOrEqualTo(root.get("date"), to));
        }

        List<WorkRecord> records = workRecordRepository.findAll(spec);
        response.setContentType("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
        response.setHeader("Content-Disposition", "attachment; filename=work_records.xlsx");

        try (XSSFWorkbook wb = new XSSFWorkbook()) {
            Sheet sheet = wb.createSheet("Work Records");
            sheet.setDefaultRowHeightInPoints(20);

            XSSFCellStyle titleStyle  = xlTitleStyle(wb, "1E1B4B");
            XSSFCellStyle headerStyle = xlHeaderStyle(wb, "6366F1");
            XSSFCellStyle evenStyle   = xlBodyStyle(wb, "EEF2FF");
            XSSFCellStyle oddStyle    = xlBodyStyle(wb, "FFFFFF");

            String[] columns = {"Employee", "Date", "Status", "At Work", "Min Hour", "Day %", "Note"};

            Row titleRow = sheet.createRow(0);
            titleRow.setHeightInPoints(30);
            Cell titleCell = titleRow.createCell(0);
            titleCell.setCellValue("HRMS Pro  |  Work Records Export");
            titleCell.setCellStyle(titleStyle);
            sheet.addMergedRegion(new CellRangeAddress(0, 0, 0, columns.length - 1));
            for (int i = 1; i < columns.length; i++) titleRow.createCell(i).setCellStyle(titleStyle);

            Row headerRow = sheet.createRow(1);
            headerRow.setHeightInPoints(22);
            for (int i = 0; i < columns.length; i++) {
                Cell cell = headerRow.createCell(i);
                cell.setCellValue(columns[i]);
                cell.setCellStyle(headerStyle);
            }

            int rowNum = 2;
            for (WorkRecord r : records) {
                Row row = sheet.createRow(rowNum);
                row.setHeightInPoints(18);
                XSSFCellStyle base = rowNum % 2 == 0 ? evenStyle : oddStyle;

                xlCell(row, 0, r.getEmployee() != null ? r.getEmployee().getFirstName() + " " + (r.getEmployee().getLastName() != null ? r.getEmployee().getLastName() : "") : "", base);
                xlCell(row, 1, r.getDate() != null ? r.getDate().toString() : "", base);
                xlCell(row, 2, getWorkRecordTypeLabel(r.getWorkRecordType()), base);
                xlCell(row, 3, r.getAtWork(), base);
                xlCell(row, 4, r.getMinHour(), base);
                
                Cell pctCell = row.createCell(5);
                pctCell.setCellValue(r.getDayPercentage() != null ? r.getDayPercentage() * 100 : 0.0);
                pctCell.setCellStyle(base);
                
                xlCell(row, 6, r.getNote(), base);
                rowNum++;
            }

            int[] widths = {6500, 3500, 3500, 3000, 3000, 3000, 8000};
            for (int i = 0; i < widths.length; i++) sheet.setColumnWidth(i, widths[i]);

            sheet.createFreezePane(0, 2);
            wb.write(response.getOutputStream());
        }
    }

    private String getWorkRecordTypeLabel(WorkRecord.WorkRecordType type) {
        if (type == null) return "—";
        return switch (type) {
            case FDP  -> "Present";
            case HDP  -> "Half Day";
            case ABS  -> "Absent";
            case LEA  -> "On Leave";
            case HD   -> "Holiday";
            case MCO  -> "Missed Check Out";
            case WOF  -> "Weekly Off";
            case LFD  -> "On Leave";
            case LHD  -> "Half Day Leave";
            case CONF -> "Conflict";
            case DFT  -> "Draft";
            default   -> type.name();
        };
    }

    @Transactional
    public int importFromExcel(MultipartFile file, Long companyId) throws IOException {
        Company company = companyRepository.findById(companyId)
                .orElseThrow(() -> new ResourceNotFoundException("Company", companyId));
        int count = 0;
        try (XSSFWorkbook workbook = new XSSFWorkbook(file.getInputStream())) {
            Sheet sheet = workbook.getSheetAt(0);
            for (int i = 1; i <= sheet.getLastRowNum(); i++) {
                Row row = sheet.getRow(i);
                if (row == null) continue;
                String employeeName = getCellString(row, 0);
                String dateStr = getCellString(row, 1);
                String checkInStr = getCellString(row, 2);
                String checkOutStr = getCellString(row, 3);
                if (employeeName == null || employeeName.isBlank() || dateStr == null || dateStr.isBlank()) continue;
                // Try to match employee by name (first last)
                String[] parts = employeeName.trim().split(" ", 2);
                String firstName = parts[0];
                List<Employee> employees = employeeRepository.findByCompanyId(companyId);
                Employee found = employees.stream()
                        .filter(e -> e.getFirstName() != null && e.getFirstName().equalsIgnoreCase(firstName))
                        .findFirst().orElse(null);
                if (found == null) continue;
                Attendance att = new Attendance();
                att.setEmployee(found);
                att.setCompany(company);
                try { att.setAttendanceDate(LocalDate.parse(dateStr)); } catch (Exception e) { continue; }
                try { if (checkInStr != null && !checkInStr.isBlank()) att.setCheckIn(LocalTime.parse(checkInStr)); } catch (Exception ignored) {}
                try { if (checkOutStr != null && !checkOutStr.isBlank()) att.setCheckOut(LocalTime.parse(checkOutStr)); } catch (Exception ignored) {}
                att.setAttendanceStatus(Attendance.AttendanceQualityStatus.REGULAR);
                Attendance saved = attendanceRepository.save(att);
                // FIX #5: compute worked hours, overtime, WorkRecord and late detection for imports
                if (saved.getCheckOut() != null) {
                    autoComputeOnCheckout(saved);
                }
                count++;
            }
        }
        return count;
    }

    // ─── Attendance Register ──────────────────────────────────────────────────

    /**
     * Build a full monthly register matrix: all employees (company-scoped, optional dept filter)
     * as rows, each day of the month as columns. Uses identical classification logic as getCalendar()
     * so data is guaranteed consistent across both views.
     */
    @Transactional(readOnly = true)
    public AttendanceRegisterResponse getRegister(Long companyId, Long departmentId, int year, int month) {
        LocalDate first = LocalDate.of(year, month, 1);
        LocalDate last = first.withDayOfMonth(first.lengthOfMonth());
        LocalDate today = LocalDate.now(DUBAI_ZONE);

        // 1. Employees
        List<Employee> employees = employeeRepository.findByCompanyIdAndIsActiveTrue(companyId);
        if (departmentId != null) {
            employees = employees.stream()
                    .filter(e -> e.getDepartment() != null && departmentId.equals(e.getDepartment().getId()))
                    .collect(Collectors.toList());
        }
        Map<Long, ShiftSchedule> employeeShifts = assignedShifts(employees);

        var attendancePolicy = attendancePolicies.index(companyId, employees.stream().map(Employee::getId).toList(), last);

        // 2. All attendance records for company in month (single query)
        List<Attendance> allAttendances = attendanceRepository.findByCompanyIdAndAttendanceDateBetween(companyId, first, last);
        // Group by (employeeId -> (date -> attendance))
        Map<Long, Map<LocalDate, Attendance>> attByEmpDate = new HashMap<>();
        for (Attendance a : allAttendances) {
            if (a.getEmployee() == null || a.getAttendanceDate() == null) continue;
            attByEmpDate
                    .computeIfAbsent(a.getEmployee().getId(), k -> new HashMap<>())
                    .put(a.getAttendanceDate(), a);
        }

        // 3. All late/early records for those attendance IDs (single query)
        Set<Long> attIds = allAttendances.stream().map(Attendance::getId).collect(Collectors.toSet());
        Map<Long, List<AttendanceLateComeEarlyOut>> lateByAttId = new HashMap<>();
        if (!attIds.isEmpty()) {
            lateComeEarlyOutRepository.findByAttendanceIdIn(attIds)
                    .forEach(le -> lateByAttId.computeIfAbsent(le.getAttendance().getId(), k -> new ArrayList<>()).add(le));
        }

        // 4. All approved leaves for company in range (single query)
        List<LeaveRequest> allLeaves = leaveRequestRepository.findByCompanyIdAndStatus(companyId, LeaveRequest.LeaveStatus.APPROVED);
        Map<Long, List<LeaveRequest>> approvedLeavesByEmployee = allLeaves.stream()
                .filter(leave -> leave.getEmployee() != null)
                .collect(Collectors.groupingBy(leave -> leave.getEmployee().getId()));
        // Group by employeeId -> list of leave requests overlapping this month
        Map<Long, Map<LocalDate, String>> leaveByEmpDate = new HashMap<>();
        for (LeaveRequest lr : allLeaves) {
            if (lr.getStartDate() == null || lr.getEndDate() == null || lr.getEmployee() == null) continue;
            if (lr.getEndDate().isBefore(first) || lr.getStartDate().isAfter(last)) continue;
            LocalDate lStart = lr.getStartDate().isBefore(first) ? first : lr.getStartDate();
            LocalDate lEnd = lr.getEndDate().isAfter(last) ? last : lr.getEndDate();
            String typeName = lr.getLeaveType() != null ? lr.getLeaveType().getName() : "Leave";
            Long empId = lr.getEmployee().getId();
            Map<LocalDate, String> empLeaves = leaveByEmpDate.computeIfAbsent(empId, k -> new HashMap<>());
            for (LocalDate d = lStart; !d.isAfter(lEnd); d = d.plusDays(1)) {
                empLeaves.put(d, typeName);
            }
        }

        // 5. Holidays for company in month (single query)
        Map<LocalDate, String> holidayMap = new HashMap<>();
        List<Holiday> holidays = holidayRepository.findByCompanyIdAndDateRange(companyId, first, last);
        for (Holiday h : holidays) {
            if (h.getStartDate() == null) continue;
            LocalDate hEnd = h.getEndDate() != null ? h.getEndDate() : h.getStartDate();
            LocalDate hStart = h.getStartDate().isBefore(first) ? first : h.getStartDate();
            hEnd = hEnd.isAfter(last) ? last : hEnd;
            for (LocalDate d = hStart; !d.isAfter(hEnd); d = d.plusDays(1)) {
                holidayMap.put(d, h.getName() != null ? h.getName() : "Holiday");
            }
        }

        // 6. Build date list for column headers
        List<String> dates = new ArrayList<>();
        for (LocalDate d = first; !d.isAfter(last); d = d.plusDays(1)) {
            dates.add(d.toString());
        }

        // 7. Build rows
        List<AttendanceRegisterRowDto> rows = new ArrayList<>();
        for (Employee emp : employees) {
            Map<LocalDate, Attendance> empAtt = attByEmpDate.getOrDefault(emp.getId(), Collections.emptyMap());
            Map<LocalDate, String> empLeaves = leaveByEmpDate.getOrDefault(emp.getId(), Collections.emptyMap());

            Map<String, AttendanceRegisterDayDto> dayCells = new LinkedHashMap<>();
            int presentCount = 0, absentCount = 0, lateCount = 0;
            double leaveCount = 0;

            for (LocalDate cur = first; !cur.isAfter(last); cur = cur.plusDays(1)) {
                AttendanceRegisterDayDto cell = new AttendanceRegisterDayDto();
                boolean isWeekend = isWeekOff(employeeShifts.get(emp.getId()), cur);
                var approvedLeave = ApprovedLeaveOverlay.forDay(companyId, emp.getId(), cur,
                        approvedLeavesByEmployee.getOrDefault(emp.getId(), List.of()));

                if (cur.isAfter(today)) {
                    cell.setDayType("future");
                    cell.setDisplayStatus("-");
                } else if (holidayMap.containsKey(cur)) {
                    cell.setDayType("holiday");
                    cell.setDisplayStatus("H");
                } else if (approvedLeave != null) {
                    cell.setDayType("on_leave");
                    cell.setDisplayStatus(approvedLeave.days() < 1 ? "HL" : "OL");
                    if (empAtt.get(cur) != null) cell.setAttendanceId(empAtt.get(cur).getId());
                    leaveCount += approvedLeave.days();
                } else {
                    Attendance att = empAtt.get(cur);
                    if (!attendancePolicy.required(emp.getId(), cur) && !empLeaves.containsKey(cur) && !isWeekend) {
                        cell.setDayType("exempt"); cell.setDisplayStatus("EX");
                        if (att != null) cell.setAttendanceId(att.getId());
                    } else if (att == null) {
                        if (empLeaves.containsKey(cur)) {
                            cell.setDayType("on_leave");
                            cell.setDisplayStatus("OL");
                            leaveCount++;
                        } else if (isWeekend) {
                            cell.setDayType("weekly_off");
                            cell.setDisplayStatus("WO");
                        } else {
                            cell.setDayType("absent");
                            cell.setDisplayStatus("A");
                            absentCount++;
                        }
                    } else {
                        cell.setAttendanceId(att.getId());
                        List<AttendanceLateComeEarlyOut> les = lateByAttId.getOrDefault(att.getId(), Collections.emptyList());
                        boolean hasLateCome = les.stream().anyMatch(le -> le.getType() == AttendanceLateComeEarlyOut.EntryType.LATE_COME);
                        cell.setLate(hasLateCome);

                        // Mirror calendar dayType logic (auto-checkout counts as IRREGULAR)
                        String dayType;
                        Attendance.AttendanceQualityStatus qs = att.effectiveAttendanceStatus();
                        if (qs == Attendance.AttendanceQualityStatus.REGULARISED) {
                            dayType = "present";
                        } else if (qs == Attendance.AttendanceQualityStatus.IRREGULAR) {
                            dayType = "irregular";
                        } else {
                            dayType = "present";
                        }
                        cell.setDayType(dayType);

                        if (hasLateCome) {
                            cell.setDisplayStatus("L");
                            lateCount++;
                        } else if ("absent".equals(dayType)) {
                            cell.setDisplayStatus("A");
                            absentCount++;
                        } else {
                            cell.setDisplayStatus("P");
                            presentCount++;
                        }
                    }
                }
                dayCells.put(cur.toString(), cell);
            }

            AttendanceRegisterRowDto row = new AttendanceRegisterRowDto();
            row.setEmployeeId(emp.getId());
            row.setName(emp.getFirstName() + (emp.getLastName() != null ? " " + emp.getLastName() : ""));
            row.setDepartment(emp.getDepartment() != null ? emp.getDepartment().getName() : null);
            row.setAvatarUrl(emp.getPhotoPath());
            row.setDays(dayCells);
            row.setPresentCount(presentCount);
            row.setAbsentCount(absentCount);
            row.setLateCount(lateCount);
            row.setLeaveCount(leaveCount);
            rows.add(row);
        }

        String monthLabel = first.getMonth().getDisplayName(java.time.format.TextStyle.FULL, Locale.ENGLISH) + " " + year;
        AttendanceRegisterResponse response = new AttendanceRegisterResponse();
        response.setDates(dates);
        response.setEmployees(rows);
        response.setYear(year);
        response.setMonth(month);
        response.setMonthLabel(monthLabel);
        return response;
    }

    /**
     * Inline-edit a single register cell. Accepted statuses: present, absent, late.
     * Uses the same attendance record structure so the calendar view stays consistent.
     */
    @Transactional
    public AttendanceRegisterDayDto updateRegisterCell(Long employeeId, LocalDate date, String status, Long companyId) {
        Employee policyEmployee = employeeRepository.findById(employeeId)
                .orElseThrow(() -> new ResourceNotFoundException("Employee", employeeId));
        if (!attendancePolicies.required(policyEmployee, date))
            throw new BadRequestException("Attendance is exempt for this date; change the employee attendance policy instead");
        Attendance att = attendanceRepository.findByEmployeeIdAndAttendanceDate(employeeId, date).orElse(null);

        switch (status.toLowerCase()) {
            case "absent" -> {
                if (att != null) {
                    att.setActive(false);
                    attendanceRepository.save(att);
                    // Remove any late/early entries
                    lateComeEarlyOutRepository.findByAttendanceId(att.getId())
                            .forEach(le -> lateComeEarlyOutRepository.delete(le));
                }
                AttendanceRegisterDayDto absent = new AttendanceRegisterDayDto();
                absent.setDayType("absent");
                absent.setDisplayStatus("A");
                return absent;
            }
            case "late" -> {
                if (att == null) {
                    Employee emp = employeeRepository.findById(employeeId)
                            .orElseThrow(() -> new ResourceNotFoundException("Employee", employeeId));
                    Company company = companyRepository.findById(companyId)
                            .orElseThrow(() -> new ResourceNotFoundException("Company", companyId));
                    att = new Attendance();
                    att.setEmployee(emp);
                    att.setCompany(company);
                    att.setAttendanceDate(date);
                    att.setAttendanceStatus(Attendance.AttendanceQualityStatus.IRREGULAR);
                    att = attendanceRepository.save(att);
                } else {
                    att.setActive(true);
                    att.setAttendanceStatus(Attendance.AttendanceQualityStatus.IRREGULAR);
                    att = attendanceRepository.save(att);
                }
                // Ensure a LATE_COME entry exists
                final Long attId = att.getId();
                boolean exists = lateComeEarlyOutRepository.findByAttendanceId(attId).stream()
                        .anyMatch(le -> le.getType() == AttendanceLateComeEarlyOut.EntryType.LATE_COME);
                if (!exists) {
                    AttendanceLateComeEarlyOut late = new AttendanceLateComeEarlyOut();
                    late.setAttendance(att);
                    late.setEmployee(att.getEmployee());
                    late.setType(AttendanceLateComeEarlyOut.EntryType.LATE_COME);
                    lateComeEarlyOutRepository.save(late);
                }
                AttendanceRegisterDayDto lateDto = new AttendanceRegisterDayDto();
                lateDto.setAttendanceId(att.getId());
                lateDto.setDayType("irregular");
                lateDto.setDisplayStatus("L");
                lateDto.setLate(true);
                return lateDto;
            }
            default -> { // "present"
                if (att == null) {
                    Employee emp = employeeRepository.findById(employeeId)
                            .orElseThrow(() -> new ResourceNotFoundException("Employee", employeeId));
                    Company company = companyRepository.findById(companyId)
                            .orElseThrow(() -> new ResourceNotFoundException("Company", companyId));
                    att = new Attendance();
                    att.setEmployee(emp);
                    att.setCompany(company);
                    att.setAttendanceDate(date);
                    att.setAttendanceStatus(Attendance.AttendanceQualityStatus.REGULAR);
                    att = attendanceRepository.save(att);
                } else {
                    att.setActive(true);
                    att.setAttendanceStatus(Attendance.AttendanceQualityStatus.REGULAR);
                    att = attendanceRepository.save(att);
                    // Remove any late come entries so it shows as pure present
                    lateComeEarlyOutRepository.findByAttendanceId(att.getId()).stream()
                            .filter(le -> le.getType() == AttendanceLateComeEarlyOut.EntryType.LATE_COME)
                            .forEach(le -> lateComeEarlyOutRepository.delete(le));
                }
                AttendanceRegisterDayDto present = new AttendanceRegisterDayDto();
                present.setAttendanceId(att.getId());
                present.setDayType("present");
                present.setDisplayStatus("P");
                return present;
            }
        }
    }

    /**
     * Export the register matrix as a themed Excel file.
     * Each employee is a row; each date column contains P / A / L / WO / H / OL.
     * Cells are color-coded to match the web UI theme.
     */
    @Transactional(readOnly = true)
    public void exportRegisterToExcel(Long companyId, Long departmentId, int year, int month,
                                      HttpServletResponse response) throws IOException {
        AttendanceRegisterResponse register = getRegister(companyId, departmentId, year, month);
        response.setContentType("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
        String filename = "attendance_register_" + register.getMonthLabel().replace(" ", "_") + ".xlsx";
        response.setHeader("Content-Disposition", "attachment; filename=" + filename);

        try (XSSFWorkbook wb = new XSSFWorkbook()) {
            Sheet sheet = wb.createSheet(register.getMonthLabel());
            sheet.setDefaultRowHeightInPoints(20);

            // ── Styles ──────────────────────────────────────────────────
            XSSFCellStyle titleStyle     = xlTitleStyle(wb, "1E1B4B");
            XSSFCellStyle headerStyle    = xlHeaderStyle(wb, "4F46E5");
            XSSFCellStyle empStyle       = xlBodyStyle(wb, "EEF2FF");
            XSSFCellStyle deptStyle      = xlBodyStyle(wb, "F5F3FF");
            XSSFCellStyle evenStyle      = xlBodyStyle(wb, "FAFAFA");
            XSSFCellStyle oddStyle       = xlBodyStyle(wb, "FFFFFF");
            // Status cell styles — match the web UI
            XSSFCellStyle presentStyle   = xlBadgeStyle(wb, "10B981"); // green  — P
            XSSFCellStyle absentStyle    = xlBadgeStyle(wb, "EF4444"); // red    — A
            XSSFCellStyle lateStyle      = xlBadgeStyle(wb, "F59E0B"); // amber  — L
            XSSFCellStyle weeklyOffStyle = xlBadgeStyle(wb, "9CA3AF"); // gray   — WO
            XSSFCellStyle holidayStyle   = xlBadgeStyle(wb, "64748B"); // slate  — H
            XSSFCellStyle onLeaveStyle   = xlBadgeStyle(wb, "3B82F6"); // blue   — OL
            XSSFCellStyle futureStyle    = xlBadgeStyle(wb, "E5E7EB"); // pale   — -
            // Summary header badges (in header row)
            XSSFCellStyle hdrPresent     = xlBadgeStyle(wb, "10B981");
            XSSFCellStyle hdrAbsent      = xlBadgeStyle(wb, "EF4444");
            XSSFCellStyle hdrLate        = xlBadgeStyle(wb, "F59E0B");
            XSSFCellStyle hdrLeave       = xlBadgeStyle(wb, "3B82F6");
            // Summary count cells
            XSSFCellStyle sumPresent     = xlSummaryStyle(wb, "10B981");
            XSSFCellStyle sumAbsent      = xlSummaryStyle(wb, "EF4444");
            XSSFCellStyle sumLate        = xlSummaryStyle(wb, "F59E0B");
            XSSFCellStyle sumLeave       = xlSummaryStyle(wb, "3B82F6");

            List<String> dates = register.getDates();
            int numDates = dates.size();
            int summaryStart = 2 + numDates;

            // Title row
            Row titleRow = sheet.createRow(0);
            titleRow.setHeightInPoints(30);
            Cell titleCell = titleRow.createCell(0);
            titleCell.setCellValue("HRMS Pro  |  Attendance Register  —  " + register.getMonthLabel());
            titleCell.setCellStyle(titleStyle);
            sheet.addMergedRegion(new CellRangeAddress(0, 0, 0, summaryStart + 3));
            for (int i = 1; i <= summaryStart + 3; i++) titleRow.createCell(i).setCellStyle(titleStyle);

            // Header row
            Row header = sheet.createRow(1);
            header.setHeightInPoints(22);
            xlCell(header, 0, "Employee",   headerStyle);
            xlCell(header, 1, "Department", headerStyle);
            for (int i = 0; i < numDates; i++) {
                String day = dates.get(i).substring(8);
                xlCell(header, 2 + i, day.startsWith("0") ? day.substring(1) : day, headerStyle);
            }
            xlCell(header, summaryStart,     "P",  hdrPresent);
            xlCell(header, summaryStart + 1, "A",  hdrAbsent);
            xlCell(header, summaryStart + 2, "L",  hdrLate);
            xlCell(header, summaryStart + 3, "OL", hdrLeave);

            // Data rows
            int rowNum = 2;
            for (AttendanceRegisterRowDto emp : register.getEmployees()) {
                Row row = sheet.createRow(rowNum);
                row.setHeightInPoints(18);
                XSSFCellStyle baseStyle = rowNum % 2 == 0 ? evenStyle : oddStyle;

                xlCell(row, 0, emp.getName(), empStyle);
                xlCell(row, 1, emp.getDepartment() != null ? emp.getDepartment() : "", deptStyle);

                for (int i = 0; i < numDates; i++) {
                    AttendanceRegisterDayDto cell = emp.getDays().get(dates.get(i));
                    String ds = cell != null && cell.getDisplayStatus() != null ? cell.getDisplayStatus() : "-";
                    XSSFCellStyle cellStyle = switch (ds) {
                        case "P"  -> presentStyle;
                        case "A"  -> absentStyle;
                        case "L"  -> lateStyle;
                        case "WO" -> weeklyOffStyle;
                        case "H"  -> holidayStyle;
                        case "OL", "HL" -> onLeaveStyle;
                        default   -> futureStyle;
                    };
                    xlCell(row, 2 + i, ds, cellStyle);
                }

                xlNumCell(row, summaryStart,     emp.getPresentCount(), sumPresent);
                xlNumCell(row, summaryStart + 1, emp.getAbsentCount(),  sumAbsent);
                xlNumCell(row, summaryStart + 2, emp.getLateCount(),    sumLate);
                xlNumCell(row, summaryStart + 3, emp.getLeaveCount(),   sumLeave);
                rowNum++;
            }

            // Column widths
            sheet.setColumnWidth(0, 5500); // Employee
            sheet.setColumnWidth(1, 3800); // Department
            for (int i = 0; i < numDates; i++) sheet.setColumnWidth(2 + i, 1100);
            for (int i = 0; i < 4; i++)    sheet.setColumnWidth(summaryStart + i, 1600);

            sheet.createFreezePane(2, 2); // freeze employee/dept cols + title+header rows
            Row legend = sheet.createRow(rowNum + 1);
            xlCell(legend, 0, "OL = approved full-day leave; HL = approved half-day leave (0.5 day). OL total counts leave day units.", empStyle);
            sheet.addMergedRegion(new CellRangeAddress(rowNum + 1, rowNum + 1, 0, summaryStart + 3));
            wb.write(response.getOutputStream());
        }
    }

    // ── Excel Theming Helpers ─────────────────────────────────────────────────

    private XSSFCellStyle xlTitleStyle(XSSFWorkbook wb, String bgHex) {
        XSSFCellStyle s = wb.createCellStyle();
        s.setFillForegroundColor(new XSSFColor(hexRgb(bgHex), null));
        s.setFillPattern(FillPatternType.SOLID_FOREGROUND);
        XSSFFont f = wb.createFont();
        f.setBold(true);
        f.setColor(new XSSFColor(hexRgb("FFFFFF"), null));
        f.setFontHeightInPoints((short) 13);
        f.setFontName("Calibri");
        s.setFont(f);
        s.setAlignment(HorizontalAlignment.CENTER);
        s.setVerticalAlignment(VerticalAlignment.CENTER);
        return s;
    }

    private XSSFCellStyle xlHeaderStyle(XSSFWorkbook wb, String bgHex) {
        XSSFCellStyle s = wb.createCellStyle();
        s.setFillForegroundColor(new XSSFColor(hexRgb(bgHex), null));
        s.setFillPattern(FillPatternType.SOLID_FOREGROUND);
        XSSFFont f = wb.createFont();
        f.setBold(true);
        f.setColor(new XSSFColor(hexRgb("FFFFFF"), null));
        f.setFontHeightInPoints((short) 11);
        f.setFontName("Calibri");
        s.setFont(f);
        s.setAlignment(HorizontalAlignment.CENTER);
        s.setVerticalAlignment(VerticalAlignment.CENTER);
        xlBorder(s, BorderStyle.THIN, "8B8BCC");
        return s;
    }

    private XSSFCellStyle xlBodyStyle(XSSFWorkbook wb, String bgHex) {
        XSSFCellStyle s = wb.createCellStyle();
        s.setFillForegroundColor(new XSSFColor(hexRgb(bgHex), null));
        s.setFillPattern(FillPatternType.SOLID_FOREGROUND);
        XSSFFont f = wb.createFont();
        f.setColor(new XSSFColor(hexRgb("1F2937"), null));
        f.setFontHeightInPoints((short) 10);
        f.setFontName("Calibri");
        s.setFont(f);
        s.setVerticalAlignment(VerticalAlignment.CENTER);
        xlBorder(s, BorderStyle.THIN, "E5E7EB");
        return s;
    }

    /** Solid-color badge cell: white text on dark backgrounds, dark text on light ones. */
    private XSSFCellStyle xlBadgeStyle(XSSFWorkbook wb, String bgHex) {
        XSSFCellStyle s = wb.createCellStyle();
        s.setFillForegroundColor(new XSSFColor(hexRgb(bgHex), null));
        s.setFillPattern(FillPatternType.SOLID_FOREGROUND);
        XSSFFont f = wb.createFont();
        f.setBold(true);
        f.setColor(new XSSFColor(hexRgb(xlIsLight(bgHex) ? "374151" : "FFFFFF"), null));
        f.setFontHeightInPoints((short) 10);
        f.setFontName("Calibri");
        s.setFont(f);
        s.setAlignment(HorizontalAlignment.CENTER);
        s.setVerticalAlignment(VerticalAlignment.CENTER);
        xlBorder(s, BorderStyle.THIN, "D1D5DB");
        return s;
    }

    /** Bold numeric summary cell (e.g. present/absent counts). */
    private XSSFCellStyle xlSummaryStyle(XSSFWorkbook wb, String bgHex) {
        XSSFCellStyle s = wb.createCellStyle();
        s.setFillForegroundColor(new XSSFColor(hexRgb(bgHex), null));
        s.setFillPattern(FillPatternType.SOLID_FOREGROUND);
        XSSFFont f = wb.createFont();
        f.setBold(true);
        f.setColor(new XSSFColor(hexRgb("FFFFFF"), null));
        f.setFontHeightInPoints((short) 10);
        f.setFontName("Calibri");
        s.setFont(f);
        s.setAlignment(HorizontalAlignment.CENTER);
        s.setVerticalAlignment(VerticalAlignment.CENTER);
        xlBorder(s, BorderStyle.THIN, "D1D5DB");
        return s;
    }

    private void xlBorder(XSSFCellStyle s, BorderStyle bs, String hexColor) {
        s.setBorderTop(bs); s.setBorderBottom(bs);
        s.setBorderLeft(bs); s.setBorderRight(bs);
        XSSFColor c = new XSSFColor(hexRgb(hexColor), null);
        s.setTopBorderColor(c); s.setBottomBorderColor(c);
        s.setLeftBorderColor(c); s.setRightBorderColor(c);
    }

    private void xlCell(Row row, int col, String value, XSSFCellStyle style) {
        Cell cell = row.createCell(col);
        cell.setCellValue(value);
        cell.setCellStyle(style);
    }

    private void xlNumCell(Row row, int col, double value, XSSFCellStyle style) {
        Cell cell = row.createCell(col);
        cell.setCellValue(value);
        cell.setCellStyle(style);
    }

    private byte[] hexRgb(String hex) {
        return new byte[]{
            (byte) Integer.parseInt(hex.substring(0, 2), 16),
            (byte) Integer.parseInt(hex.substring(2, 4), 16),
            (byte) Integer.parseInt(hex.substring(4, 6), 16)
        };
    }

    /** Returns true if the color is light enough to warrant dark text. */
    private boolean xlIsLight(String hex) {
        double r = Integer.parseInt(hex.substring(0, 2), 16);
        double g = Integer.parseInt(hex.substring(2, 4), 16);
        double b = Integer.parseInt(hex.substring(4, 6), 16);
        return (0.299 * r + 0.587 * g + 0.114 * b) / 255.0 > 0.6;
    }

    private String getCellString(Row row, int col) {
        if (row.getCell(col) == null) return null;
        return row.getCell(col).toString().trim();
    }

    private Attendance buildAttendance(Attendance att, AttendanceRequest req) {
        ManualAttendanceSources.apply(att, req);
        att.setEmployee(employeeRepository.findById(req.getEmployeeId())
                .orElseThrow(() -> new ResourceNotFoundException("Employee", req.getEmployeeId())));
        att.setCompany(companyRepository.findById(req.getCompanyId())
                .orElseThrow(() -> new ResourceNotFoundException("Company", req.getCompanyId())));
        att.setAttendanceDate(req.getAttendanceDate());
        att.setCheckIn(req.getCheckIn());
        att.setCheckOut(req.getCheckOut());
        att.setCheckInDate(req.getCheckInDate());
        att.setCheckOutDate(req.getCheckOutDate());
        att.setWorkedHour(req.getWorkedHour());
        att.setMinimumHour(req.getMinimumHour());
        if (req.getShiftId() != null) att.setShift(shiftScheduleRepository.findById(req.getShiftId()).orElse(null));
        if (req.getWorkTypeId() != null) att.setWorkType(workTypeRepository.findById(req.getWorkTypeId()).orElse(null));
        return att;
    }
}
