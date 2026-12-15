package com.example.demo.base.controller;

import com.example.demo.auth.repository.UserRepository;
import com.example.demo.base.entity.*;
import com.example.demo.base.repository.*;
import com.example.demo.common.exception.BadRequestException;
import com.example.demo.common.exception.ResourceNotFoundException;
import com.example.demo.common.context.AccessScopeContext;
import com.example.demo.common.context.CompanyContext;
import com.example.demo.common.util.ScopeFilter;
import com.example.demo.employee.repository.EmployeeRepository;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api")
@RequiredArgsConstructor
@Tag(name = "Base Extras")
public class BaseExtrasController {
    private final com.example.demo.base.service.ShiftDayTimeService shiftDayTimes;

    private final EmployeeTypeRepository employeeTypeRepository;
    private final EmployeeShiftRepository employeeShiftRepository;
    private final EmployeeShiftDayRepository employeeShiftDayRepository;
    private final WorkTypeRequestCommentRepository workTypeRequestCommentRepository;
    private final ShiftRequestCommentRepository shiftRequestCommentRepository;
    private final TagRepository tagRepository;
    private final ShiftScheduleRepository shiftScheduleRepository;
    private final WorkTypeRepository workTypeRepository;
    private final JobPositionRepository jobPositionRepository;
    private final JobRoleRepository jobRoleRepository;
    private final DepartmentRepository departmentRepository;
    private final MailTemplateRepository mailTemplateRepository;
    private final DynamicEmailConfigRepository dynamicEmailConfigRepository;
    private final AnnouncementViewRepository announcementViewRepository;
    private final EmailLogRepository emailLogRepository;
    private final TrackLateComeEarlyOutRepository trackLateComeEarlyOutRepository;
    private final PenaltyAccountRepository penaltyAccountRepository;
    private final CompanyRepository companyRepository;
    private final EmployeeRepository employeeRepository;
    private final ShiftRequestRepository shiftRequestRepository;
    private final WorkTypeRequestRepository workTypeRequestRepository;
    private final AnnouncementRepository announcementRepository;
    private final CompanyAccessControlRepository companyAccessControlRepository;
    private final EmployeeShiftScheduleRepository employeeShiftScheduleRepository;
    private final NotificationSoundRepository notificationSoundRepository;
    private final DynamicPaginationRepository dynamicPaginationRepository;
    private final BiometricAttendanceRepository biometricAttendanceRepository;
    private final UserRepository userRepository;

    // ---- Employee Types ----

    @GetMapping("/employee-types")
    @PreAuthorize("isAuthenticated()")
    @Transactional(readOnly = true)
    public ResponseEntity<List<EmployeeType>> listEmployeeTypes() {
        var spec = ScopeFilter.<EmployeeType>byCompany();
        return ResponseEntity.ok(spec != null ? employeeTypeRepository.findAll(spec) : employeeTypeRepository.findAll());
    }

    @PostMapping("/employee-types")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN', 'ENTERPRISE_ADMIN', 'BRANCH_ADMIN', 'HR_MANAGER')")
    @Transactional
    public ResponseEntity<EmployeeType> createEmployeeType(@RequestBody EmployeeType et) {
        if (et.getCompany() != null && et.getCompany().getId() != null) {
            et.setCompany(companyRepository.getReferenceById(et.getCompany().getId()));
        }
        return ResponseEntity.ok(employeeTypeRepository.save(et));
    }

    @PutMapping("/employee-types/{id}")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN', 'ENTERPRISE_ADMIN', 'BRANCH_ADMIN', 'HR_MANAGER')")
    @Transactional
    public ResponseEntity<EmployeeType> updateEmployeeType(@PathVariable Long id, @RequestBody EmployeeType updated) {
        EmployeeType et = employeeTypeRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("EmployeeType", id));
        et.setName(updated.getName());
        et.setDescription(updated.getDescription());
        return ResponseEntity.ok(employeeTypeRepository.save(et));
    }

    @DeleteMapping("/employee-types/{id}")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN', 'ENTERPRISE_ADMIN', 'BRANCH_ADMIN', 'HR_MANAGER')")
    public ResponseEntity<Map<String, String>> deleteEmployeeType(@PathVariable Long id) {
        employeeTypeRepository.deleteById(id);
        return ResponseEntity.ok(Map.of("message", "Deleted"));
    }

    // ---- Employee Shifts ----

    @GetMapping("/employee-shifts")
    @PreAuthorize("isAuthenticated()")
    @Transactional(readOnly = true)
    public ResponseEntity<List<EmployeeShift>> listEmployeeShifts() {
        var spec = ScopeFilter.<EmployeeShift>byCompany();
        return ResponseEntity.ok(spec != null ? employeeShiftRepository.findAll(spec) : employeeShiftRepository.findAll());
    }

    @PostMapping("/employee-shifts")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN', 'ENTERPRISE_ADMIN', 'BRANCH_ADMIN', 'HR_MANAGER')")
    @Transactional
    public ResponseEntity<EmployeeShift> createEmployeeShift(@RequestBody EmployeeShift shift) {
        if (shift.getCompany() != null && shift.getCompany().getId() != null) {
            shift.setCompany(companyRepository.getReferenceById(shift.getCompany().getId()));
        }
        return ResponseEntity.ok(employeeShiftRepository.save(shift));
    }

    @PutMapping("/employee-shifts/{id}")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN', 'ENTERPRISE_ADMIN', 'BRANCH_ADMIN', 'HR_MANAGER')")
    @Transactional
    public ResponseEntity<EmployeeShift> updateEmployeeShift(@PathVariable Long id, @RequestBody EmployeeShift updated) {
        EmployeeShift shift = employeeShiftRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("EmployeeShift", id));
        shift.setName(updated.getName());
        shift.setStartTime(updated.getStartTime());
        shift.setEndTime(updated.getEndTime());
        shift.setMinimumWorkingHour(updated.getMinimumWorkingHour());
        return ResponseEntity.ok(employeeShiftRepository.save(shift));
    }

    @DeleteMapping("/employee-shifts/{id}")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN', 'ENTERPRISE_ADMIN', 'BRANCH_ADMIN', 'HR_MANAGER')")
    public ResponseEntity<Map<String, String>> deleteEmployeeShift(@PathVariable Long id) {
        employeeShiftRepository.deleteById(id);
        return ResponseEntity.ok(Map.of("message", "Deleted"));
    }

    @GetMapping("/employee-shifts/{id}/days")
    @PreAuthorize("isAuthenticated()")
    @Transactional(readOnly = true)
    public ResponseEntity<List<EmployeeShiftDay>> listShiftDays(@PathVariable Long id) {
        return ResponseEntity.ok(employeeShiftDayRepository.findByShiftId(id));
    }

    @PostMapping("/employee-shifts/{id}/days")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN', 'ENTERPRISE_ADMIN', 'BRANCH_ADMIN', 'HR_MANAGER')")
    @Transactional
    public ResponseEntity<EmployeeShiftDay> addShiftDay(@PathVariable Long id, @RequestBody EmployeeShiftDay day) {
        day.setShift(employeeShiftRepository.getReferenceById(id));
        return ResponseEntity.ok(employeeShiftDayRepository.save(day));
    }

    @DeleteMapping("/employee-shifts/days/{dayId}")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN', 'ENTERPRISE_ADMIN', 'BRANCH_ADMIN', 'HR_MANAGER')")
    public ResponseEntity<Map<String, String>> deleteShiftDay(@PathVariable Long dayId) {
        employeeShiftDayRepository.deleteById(dayId);
        return ResponseEntity.ok(Map.of("message", "Deleted"));
    }

    // ---- Tags ----

    @GetMapping("/tags")
    @PreAuthorize("isAuthenticated()")
    @Transactional(readOnly = true)
    public ResponseEntity<List<com.example.demo.base.entity.Tag>> listTags() {
        var spec = ScopeFilter.<com.example.demo.base.entity.Tag>byCompany();
        return ResponseEntity.ok(spec != null ? tagRepository.findAll(spec) : tagRepository.findAll());
    }

    @PostMapping("/tags")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN', 'ENTERPRISE_ADMIN', 'BRANCH_ADMIN', 'HR_MANAGER')")
    @Transactional
    public ResponseEntity<com.example.demo.base.entity.Tag> createTag(@RequestBody com.example.demo.base.entity.Tag tag) {
        if (tag.getCompany() != null && tag.getCompany().getId() != null) {
            tag.setCompany(companyRepository.getReferenceById(tag.getCompany().getId()));
        }
        return ResponseEntity.ok(tagRepository.save(tag));
    }

    @PutMapping("/tags/{id}")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN', 'ENTERPRISE_ADMIN', 'BRANCH_ADMIN', 'HR_MANAGER')")
    @Transactional
    public ResponseEntity<com.example.demo.base.entity.Tag> updateTag(@PathVariable Long id, @RequestBody com.example.demo.base.entity.Tag updated) {
        com.example.demo.base.entity.Tag tag = tagRepository.findById(id).orElseThrow(() -> new ResourceNotFoundException("Tag", id));
        tag.setName(updated.getName());
        tag.setColor(updated.getColor());
        return ResponseEntity.ok(tagRepository.save(tag));
    }

    @DeleteMapping("/tags/{id}")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN', 'ENTERPRISE_ADMIN', 'BRANCH_ADMIN', 'HR_MANAGER')")
    public ResponseEntity<Map<String, String>> deleteTag(@PathVariable Long id) {
        tagRepository.deleteById(id);
        return ResponseEntity.ok(Map.of("message", "Deleted"));
    }

    // ---- Mail Templates ----

    @GetMapping("/mail-templates")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN', 'ENTERPRISE_ADMIN', 'BRANCH_ADMIN', 'HR_MANAGER')")
    @Transactional(readOnly = true)
    public ResponseEntity<List<MailTemplate>> listMailTemplates() {
        var spec = ScopeFilter.<MailTemplate>byCompany();
        return ResponseEntity.ok(spec != null ? mailTemplateRepository.findAll(spec) : mailTemplateRepository.findAll());
    }

    @PostMapping("/mail-templates")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN', 'ENTERPRISE_ADMIN', 'BRANCH_ADMIN', 'HR_MANAGER')")
    @Transactional
    public ResponseEntity<MailTemplate> createMailTemplate(@RequestBody MailTemplate template) {
        if (template.getCompany() != null && template.getCompany().getId() != null) {
            template.setCompany(companyRepository.getReferenceById(template.getCompany().getId()));
        }
        return ResponseEntity.ok(mailTemplateRepository.save(template));
    }

    @PutMapping("/mail-templates/{id}")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN', 'ENTERPRISE_ADMIN', 'BRANCH_ADMIN', 'HR_MANAGER')")
    @Transactional
    public ResponseEntity<MailTemplate> updateMailTemplate(@PathVariable Long id, @RequestBody MailTemplate updated) {
        MailTemplate t = mailTemplateRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("MailTemplate", id));
        t.setTitle(updated.getTitle());
        t.setSubject(updated.getSubject());
        t.setBody(updated.getBody());
        t.setTemplateType(updated.getTemplateType());
        return ResponseEntity.ok(mailTemplateRepository.save(t));
    }

    @DeleteMapping("/mail-templates/{id}")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN', 'ENTERPRISE_ADMIN', 'BRANCH_ADMIN', 'HR_MANAGER')")
    public ResponseEntity<Map<String, String>> deleteMailTemplate(@PathVariable Long id) {
        mailTemplateRepository.deleteById(id);
        return ResponseEntity.ok(Map.of("message", "Deleted"));
    }

    // ---- Dynamic Email Config ----

    @GetMapping("/email-config")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN', 'ENTERPRISE_ADMIN', 'BRANCH_ADMIN')")
    @Transactional(readOnly = true)
    public ResponseEntity<DynamicEmailConfig> getEmailConfig(@RequestParam Long companyId) {
        return ResponseEntity.ok(dynamicEmailConfigRepository.findFirstByCompanyId(companyId).orElse(new DynamicEmailConfig()));
    }

    @PostMapping("/email-config")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN', 'ENTERPRISE_ADMIN', 'BRANCH_ADMIN')")
    @Transactional
    public ResponseEntity<DynamicEmailConfig> saveEmailConfig(@RequestParam Long companyId, @RequestBody DynamicEmailConfig config) {
        DynamicEmailConfig existing = dynamicEmailConfigRepository.findFirstByCompanyId(companyId).orElse(config);
        existing.setHost(config.getHost());
        existing.setPort(config.getPort());
        existing.setUsername(config.getUsername());
        if (config.getPassword() != null) existing.setPassword(config.getPassword());
        existing.setFromEmail(config.getFromEmail());
        existing.setFromName(config.getFromName());
        existing.setUseTls(config.getUseTls());
        existing.setUseSsl(config.getUseSsl());
        existing.setIsActive(config.getIsActive());
        if (existing.getCompany() == null) {
            existing.setCompany(companyRepository.getReferenceById(companyId));
        }
        return ResponseEntity.ok(dynamicEmailConfigRepository.save(existing));
    }

    // ---- Email Logs ----

    @GetMapping("/email-logs")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN', 'ENTERPRISE_ADMIN', 'BRANCH_ADMIN')")
    @Transactional(readOnly = true)
    public ResponseEntity<List<EmailLog>> listEmailLogs(@RequestParam Long companyId) {
        return ResponseEntity.ok(emailLogRepository.findByCompanyIdOrderBySentAtDesc(companyId));
    }

    // ---- Announcement Views ----

    @PostMapping("/announcements/{id}/view")
    @PreAuthorize("isAuthenticated()")
    @Transactional
    public ResponseEntity<Map<String, Object>> markAnnouncementViewed(
            @PathVariable Long id, @RequestParam Long employeeId) {
        var existing = announcementViewRepository.findByAnnouncementIdAndEmployeeId(id, employeeId);
        if (existing.isEmpty()) {
            AnnouncementView view = new AnnouncementView();
            view.setAnnouncement(announcementRepository.getReferenceById(id));
            view.setEmployee(employeeRepository.getReferenceById(employeeId));
            view.setViewedAt(LocalDateTime.now());
            announcementViewRepository.save(view);
        }
        long count = announcementViewRepository.countByAnnouncementId(id);
        return ResponseEntity.ok(Map.of("viewCount", count));
    }

    @GetMapping("/announcements/{id}/views")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN', 'ENTERPRISE_ADMIN', 'BRANCH_ADMIN', 'HR_MANAGER')")
    @Transactional(readOnly = true)
    public ResponseEntity<List<AnnouncementView>> getAnnouncementViews(@PathVariable Long id) {
        return ResponseEntity.ok(announcementViewRepository.findByAnnouncementId(id));
    }

    // ---- Track Late Come / Early Out Settings ----

    @GetMapping("/attendance/track-settings")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN', 'ENTERPRISE_ADMIN', 'BRANCH_ADMIN', 'HR_MANAGER')")
    @Transactional(readOnly = true)
    public ResponseEntity<TrackLateComeEarlyOut> getTrackSettings(@RequestParam Long companyId) {
        return ResponseEntity.ok(trackLateComeEarlyOutRepository.findFirstByCompanyId(companyId)
                .orElse(new TrackLateComeEarlyOut()));
    }

    @PostMapping("/attendance/track-settings")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN', 'ENTERPRISE_ADMIN', 'BRANCH_ADMIN', 'HR_MANAGER')")
    @Transactional
    public ResponseEntity<TrackLateComeEarlyOut> saveTrackSettings(
            @RequestParam Long companyId, @RequestBody TrackLateComeEarlyOut settings) {
        TrackLateComeEarlyOut existing = trackLateComeEarlyOutRepository.findFirstByCompanyId(companyId).orElse(settings);
        existing.setMinimumLateComeMinutes(settings.getMinimumLateComeMinutes());
        existing.setMinimumEarlyOutMinutes(settings.getMinimumEarlyOutMinutes());
        existing.setEnableLateComeTracking(settings.getEnableLateComeTracking());
        existing.setEnableEarlyOutTracking(settings.getEnableEarlyOutTracking());
        if (existing.getCompany() == null) {
            existing.setCompany(companyRepository.getReferenceById(companyId));
        }
        return ResponseEntity.ok(trackLateComeEarlyOutRepository.save(existing));
    }

    // ---- Penalty Accounts ----

    @GetMapping("/penalty-accounts")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN', 'ENTERPRISE_ADMIN', 'BRANCH_ADMIN', 'HR_MANAGER')")
    @Transactional(readOnly = true)
    public ResponseEntity<List<PenaltyAccount>> listPenaltyAccounts() {
        var spec = ScopeFilter.<PenaltyAccount>byCompany();
        return ResponseEntity.ok(spec != null ? penaltyAccountRepository.findAll(spec) : penaltyAccountRepository.findAll());
    }

    @PostMapping("/penalty-accounts")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN', 'ENTERPRISE_ADMIN', 'BRANCH_ADMIN', 'HR_MANAGER')")
    @Transactional
    public ResponseEntity<PenaltyAccount> createPenaltyAccount(@RequestBody PenaltyAccount account) {
        if (account.getCompany() != null && account.getCompany().getId() != null) {
            account.setCompany(companyRepository.getReferenceById(account.getCompany().getId()));
        }
        return ResponseEntity.ok(penaltyAccountRepository.save(account));
    }

    @PutMapping("/penalty-accounts/{id}")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN', 'ENTERPRISE_ADMIN', 'BRANCH_ADMIN', 'HR_MANAGER')")
    @Transactional
    public ResponseEntity<PenaltyAccount> updatePenaltyAccount(@PathVariable Long id, @RequestBody PenaltyAccount updated) {
        PenaltyAccount account = penaltyAccountRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("PenaltyAccount", id));
        account.setTitle(updated.getTitle());
        account.setDeductFrom(updated.getDeductFrom());
        account.setDeductionAmount(updated.getDeductionAmount());
        account.setDescription(updated.getDescription());
        return ResponseEntity.ok(penaltyAccountRepository.save(account));
    }

    @DeleteMapping("/penalty-accounts/{id}")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN', 'ENTERPRISE_ADMIN', 'BRANCH_ADMIN', 'HR_MANAGER')")
    public ResponseEntity<Map<String, String>> deletePenaltyAccount(@PathVariable Long id) {
        penaltyAccountRepository.deleteById(id);
        return ResponseEntity.ok(Map.of("message", "Deleted"));
    }

    // ---- Shift Request Comments ----

    @GetMapping("/shift-requests/{id}/comments")
    @PreAuthorize("isAuthenticated()")
    @Transactional(readOnly = true)
    public ResponseEntity<List<ShiftRequestComment>> listShiftRequestComments(@PathVariable Long id) {
        return ResponseEntity.ok(shiftRequestCommentRepository.findByShiftRequestId(id));
    }

    @PostMapping("/shift-requests/{id}/comments")
    @PreAuthorize("isAuthenticated()")
    @Transactional
    public ResponseEntity<ShiftRequestComment> addShiftRequestComment(
            @PathVariable Long id, @RequestBody ShiftRequestComment comment) {
        comment.setShiftRequest(shiftRequestRepository.getReferenceById(id));
        if (comment.getEmployee() != null && comment.getEmployee().getId() != null) {
            comment.setEmployee(employeeRepository.getReferenceById(comment.getEmployee().getId()));
        }
        return ResponseEntity.ok(shiftRequestCommentRepository.save(comment));
    }

    // ---- Shift Schedules ----

    @GetMapping("/shift-schedules")
    @PreAuthorize("isAuthenticated()")
    @Transactional(readOnly = true)
    public ResponseEntity<List<ShiftSchedule>> listShiftSchedules() {
        var spec = ScopeFilter.<ShiftSchedule>byCompany();
        var schedules = spec != null ? shiftScheduleRepository.findAll(spec) : shiftScheduleRepository.findAll();
        schedules.forEach(shiftDayTimes::populate);
        return ResponseEntity.ok(schedules);
    }

    @PostMapping("/shift-schedules")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN', 'ENTERPRISE_ADMIN', 'BRANCH_ADMIN', 'HR_MANAGER')")
    @Transactional
    public ResponseEntity<ShiftSchedule> createShiftSchedule(@RequestBody ShiftSchedule s) {
        // The interceptor resolves this from X-Company-Id before the controller
        // runs. Never trust a client-supplied company here: a multi-company admin
        // can have a different profile company than the company selected in the UI.
        Long activeCompanyId = CompanyContext.get();
        if (activeCompanyId == null) {
            throw new IllegalArgumentException("Select a company before creating a shift schedule");
        }
        s.setCompany(companyRepository.getReferenceById(activeCompanyId));
        s.setId(null);
        shiftDayTimes.apply(s, s.getWeekdayTimes());
        validateWeekdayShifts(s.getId(), activeCompanyId, s.getWeekdayShiftIds());
        return ResponseEntity.ok(shiftScheduleRepository.save(s));
    }

    @PutMapping("/shift-schedules/{id}")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN', 'ENTERPRISE_ADMIN', 'BRANCH_ADMIN', 'HR_MANAGER')")
    @Transactional
    public ResponseEntity<ShiftSchedule> updateShiftSchedule(@PathVariable Long id, @RequestBody ShiftSchedule updated) {
        ShiftSchedule s = shiftScheduleRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("ShiftSchedule", id));
        var scope = com.example.demo.common.context.AccessScopeContext.get();
        if (scope == null || scope.isSelfScope() || !scope.canAccess(s.getCompany().getId())) {
            throw new org.springframework.security.access.AccessDeniedException("Shift schedule is outside your company scope");
        }
        if (updated.getWeekdayTimes() == null && updated.getWeekdayShiftIds() != null) {
            validateWeekdayShifts(id, s.getCompany().getId(), updated.getWeekdayShiftIds());
            s.setWeekdayShiftIds(updated.getWeekdayShiftIds());
        }
        s.setName(updated.getName());
        s.setStartTime(updated.getStartTime());
        s.setEndTime(updated.getEndTime());
        s.setMinimumWorkingHour(updated.getMinimumWorkingHour());
        s.setFullTime(updated.getFullTime());
        s.setOvertimeCutoff(updated.getOvertimeCutoff());
        s.setMinimumOvertimeToApprove(updated.getMinimumOvertimeToApprove());
        s.setWeeklyOffDays(updated.getWeeklyOffDays());
        shiftDayTimes.apply(s, updated.getWeekdayTimes());
        return ResponseEntity.ok(shiftScheduleRepository.save(s));
    }

    private void validateWeekdayShifts(Long baseId, Long companyId, Map<java.time.DayOfWeek, Long> configured) {
        if (configured == null) return;
        configured.forEach((day, targetId) -> {
            var target = targetId == null ? null : shiftScheduleRepository.findById(targetId).orElse(null);
            if (day == null || target == null || !target.isActive() || targetId.equals(baseId)
                    || target.getCompany() == null || !companyId.equals(target.getCompany().getId())
                    || target.getStartTime() == null || target.getEndTime() == null
                    || target.getStartTime().equals(target.getEndTime())
                    || (target.getWeekdayShiftIds() != null && target.getWeekdayShiftIds().containsKey(day))
                    || (target.getWeeklyOffDays() != null && java.util.Arrays.stream(target.getWeeklyOffDays().split(","))
                            .anyMatch(off -> day.name().equalsIgnoreCase(off.trim())))) {
                throw new com.example.demo.common.exception.BadRequestException(
                        "Select a different active shift in this company that works on " + day);
            }
        });
    }

    @DeleteMapping("/shift-schedules/{id}")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN', 'ENTERPRISE_ADMIN', 'BRANCH_ADMIN', 'HR_MANAGER')")
    public ResponseEntity<Map<String, String>> deleteShiftSchedule(@PathVariable Long id) {
        shiftScheduleRepository.deleteById(id);
        return ResponseEntity.ok(Map.of("message", "Deleted"));
    }

    // ---- Work Types ----

    private static final List<String> STANDARD_WORK_TYPES = List.of(
            "On-Site", "Hybrid", "Work From Home", "Full Time", "Part Time", "Contract"
    );

    private static String normalizeWorkTypeName(String raw) {
        if (raw == null) return "";
        return raw.trim().replaceAll("\\s+", " ");
    }

    private static String canonicalWorkTypeKey(String name) {
        return normalizeWorkTypeName(name).toLowerCase(java.util.Locale.ENGLISH).replaceAll("[\\s\\-_]+", "");
    }

    private void assertUniqueWorkTypeName(Long companyId, String candidateName, Long excludeId) {
        String key = canonicalWorkTypeKey(candidateName);
        for (WorkType existing : workTypeRepository.findByCompanyId(companyId)) {
            if (excludeId != null && excludeId.equals(existing.getId())) continue;
            if (canonicalWorkTypeKey(existing.getName()).equals(key)) {
                throw new BadRequestException("Work type \"" + existing.getName() + "\" already exists for this company.");
            }
        }
    }

    @GetMapping("/work-types")
    @PreAuthorize("isAuthenticated()")
    @Transactional(readOnly = true)
    public ResponseEntity<List<WorkType>> listWorkTypes() {
        var spec = ScopeFilter.<WorkType>byCompany();
        List<WorkType> list = spec != null ? workTypeRepository.findAll(spec) : workTypeRepository.findAll();
        Map<Long, Long> counts = new java.util.HashMap<>();
        for (Object[] row : employeeRepository.countGroupedByWorkTypeId()) {
            if (row[0] != null && row[1] != null) {
                counts.put(((Number) row[0]).longValue(), ((Number) row[1]).longValue());
            }
        }
        for (WorkType wt : list) {
            wt.setEmployeeCount(counts.getOrDefault(wt.getId(), 0L));
        }
        list.sort(java.util.Comparator.comparing(
                w -> w.getName() == null ? "" : w.getName().toLowerCase(java.util.Locale.ENGLISH)
        ));
        return ResponseEntity.ok(list);
    }

    @PostMapping("/work-types")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN', 'ENTERPRISE_ADMIN', 'BRANCH_ADMIN', 'HR_MANAGER')")
    @Transactional
    public ResponseEntity<WorkType> createWorkType(@RequestBody WorkType wt) {
        Company company = requireActiveCompany("work type");
        String cleanName = normalizeWorkTypeName(requireName(wt.getName(), "Work type name"));
        assertUniqueWorkTypeName(company.getId(), cleanName, null);
        WorkType created = new WorkType();
        created.setName(cleanName);
        created.setCompany(company);
        WorkType saved = workTypeRepository.save(created);
        saved.setEmployeeCount(0L);
        return ResponseEntity.ok(saved);
    }

    @PostMapping("/work-types/seed-defaults")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN', 'ENTERPRISE_ADMIN', 'BRANCH_ADMIN', 'HR_MANAGER')")
    @Transactional
    public ResponseEntity<Map<String, Object>> seedStandardWorkTypes() {
        Company company = requireActiveCompany("work type");
        List<WorkType> existing = workTypeRepository.findByCompanyId(company.getId());
        java.util.Set<String> existingKeys = new java.util.HashSet<>();
        for (WorkType w : existing) {
            existingKeys.add(canonicalWorkTypeKey(w.getName()));
        }
        List<String> added = new java.util.ArrayList<>();
        for (String preset : STANDARD_WORK_TYPES) {
            String key = canonicalWorkTypeKey(preset);
            if (!existingKeys.contains(key)) {
                WorkType wt = new WorkType();
                wt.setName(preset);
                wt.setCompany(company);
                workTypeRepository.save(wt);
                existingKeys.add(key);
                added.add(preset);
            }
        }
        return ResponseEntity.ok(Map.of(
                "addedCount", added.size(),
                "added", added
        ));
    }

    @PutMapping("/work-types/{id}")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN', 'ENTERPRISE_ADMIN', 'BRANCH_ADMIN', 'HR_MANAGER')")
    @Transactional
    public ResponseEntity<WorkType> updateWorkType(@PathVariable Long id, @RequestBody WorkType updated) {
        WorkType wt = workTypeRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("WorkType", id));
        Company company = requireActiveCompany("work type");
        requireOwnedByActiveCompany(wt.getCompany().getId(), company.getId(), "Work type");
        String cleanName = normalizeWorkTypeName(requireName(updated.getName(), "Work type name"));
        assertUniqueWorkTypeName(company.getId(), cleanName, id);
        wt.setName(cleanName);
        WorkType saved = workTypeRepository.save(wt);
        saved.setEmployeeCount(employeeRepository.countByWorkTypeId(saved.getId()));
        return ResponseEntity.ok(saved);
    }

    @DeleteMapping("/work-types/{id}")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN', 'ENTERPRISE_ADMIN', 'BRANCH_ADMIN', 'HR_MANAGER')")
    @Transactional
    public ResponseEntity<Map<String, String>> deleteWorkType(@PathVariable Long id) {
        WorkType wt = workTypeRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("WorkType", id));
        Company company = requireActiveCompany("work type");
        requireOwnedByActiveCompany(wt.getCompany().getId(), company.getId(), "Work type");
        long assigned = employeeRepository.countByWorkTypeId(id);
        if (assigned > 0) {
            throw new BadRequestException("Cannot delete \"" + wt.getName() + "\" because " + assigned
                    + (assigned == 1 ? " employee is" : " employees are") + " currently assigned to it. Reassign them first.");
        }
        try {
            workTypeRepository.delete(wt);
            workTypeRepository.flush();
        } catch (org.springframework.dao.DataIntegrityViolationException ex) {
            throw new BadRequestException("Cannot delete \"" + wt.getName() + "\" because it is referenced by existing contracts, attendance, or request records.");
        }
        return ResponseEntity.ok(Map.of("message", "Deleted"));
    }

    // ---- Job Positions ----

    @GetMapping("/job-positions")
    @PreAuthorize("isAuthenticated()")
    @Transactional(readOnly = true)
    public ResponseEntity<List<JobPosition>> listJobPositions() {
        var spec = ScopeFilter.<JobPosition>byCompany();
        return ResponseEntity.ok(spec != null ? jobPositionRepository.findAll(spec) : jobPositionRepository.findAll());
    }

    @PostMapping("/job-positions")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN', 'ENTERPRISE_ADMIN', 'BRANCH_ADMIN', 'HR_MANAGER')")
    @Transactional
    public ResponseEntity<JobPosition> createJobPosition(@RequestBody JobPosition jp) {
        Company company = requireActiveCompany("job position");
        Department department = requireDepartmentInCompany(jp.getDepartment(), company.getId());
        jp.setName(requireName(jp.getName(), "Job position name"));
        jp.setCompany(company);
        jp.setDepartment(department);
        return ResponseEntity.ok(jobPositionRepository.save(jp));
    }

    @PutMapping("/job-positions/{id}")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN', 'ENTERPRISE_ADMIN', 'BRANCH_ADMIN', 'HR_MANAGER')")
    @Transactional
    public ResponseEntity<JobPosition> updateJobPosition(@PathVariable Long id, @RequestBody JobPosition updated) {
        JobPosition jp = jobPositionRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("JobPosition", id));
        Company company = requireActiveCompany("job position");
        requireOwnedByActiveCompany(jp.getCompany().getId(), company.getId(), "Job position");
        jp.setName(requireName(updated.getName(), "Job position name"));
        jp.setDepartment(requireDepartmentInCompany(updated.getDepartment(), company.getId()));
        return ResponseEntity.ok(jobPositionRepository.save(jp));
    }

    @DeleteMapping("/job-positions/{id}")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN', 'ENTERPRISE_ADMIN', 'BRANCH_ADMIN', 'HR_MANAGER')")
    public ResponseEntity<Map<String, String>> deleteJobPosition(@PathVariable Long id) {
        JobPosition jp = jobPositionRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("JobPosition", id));
        Company company = requireActiveCompany("job position");
        requireOwnedByActiveCompany(jp.getCompany().getId(), company.getId(), "Job position");
        if (employeeRepository.countAssignedToPosition(id) > 0)
            throw new BadRequestException("This position is assigned to employees. Remove or replace their position assignments before deleting it.");
        jobPositionRepository.delete(jp);
        return ResponseEntity.ok(Map.of("message", "Deleted"));
    }

    // ---- Job Roles ----

    @GetMapping("/job-roles")
    @PreAuthorize("isAuthenticated()")
    @Transactional(readOnly = true)
    public ResponseEntity<List<JobRole>> listJobRoles() {
        var spec = ScopeFilter.<JobRole>byCompany();
        return ResponseEntity.ok(spec != null ? jobRoleRepository.findAll(spec) : jobRoleRepository.findAll());
    }

    @PostMapping("/job-roles")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN', 'ENTERPRISE_ADMIN', 'BRANCH_ADMIN', 'HR_MANAGER')")
    @Transactional
    public ResponseEntity<JobRole> createJobRole(@RequestBody JobRole jr) {
        Company company = requireActiveCompany("job role");
        JobPosition jobPosition = requireJobPositionInCompany(jr.getJobPosition(), company.getId());
        jr.setName(requireName(jr.getName(), "Job role name"));
        jr.setCompany(company);
        jr.setJobPosition(jobPosition);
        return ResponseEntity.ok(jobRoleRepository.save(jr));
    }

    @PutMapping("/job-roles/{id}")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN', 'ENTERPRISE_ADMIN', 'BRANCH_ADMIN', 'HR_MANAGER')")
    @Transactional
    public ResponseEntity<JobRole> updateJobRole(@PathVariable Long id, @RequestBody JobRole updated) {
        JobRole jr = jobRoleRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("JobRole", id));
        Company company = requireActiveCompany("job role");
        requireOwnedByActiveCompany(jr.getCompany().getId(), company.getId(), "Job role");
        jr.setName(requireName(updated.getName(), "Job role name"));
        jr.setJobPosition(requireJobPositionInCompany(updated.getJobPosition(), company.getId()));
        return ResponseEntity.ok(jobRoleRepository.save(jr));
    }

    @DeleteMapping("/job-roles/{id}")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN', 'ENTERPRISE_ADMIN', 'BRANCH_ADMIN', 'HR_MANAGER')")
    public ResponseEntity<Map<String, String>> deleteJobRole(@PathVariable Long id) {
        JobRole jr = jobRoleRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("JobRole", id));
        Company company = requireActiveCompany("job role");
        requireOwnedByActiveCompany(jr.getCompany().getId(), company.getId(), "Job role");
        jobRoleRepository.delete(jr);
        return ResponseEntity.ok(Map.of("message", "Deleted"));
    }

    /**
     * Base data is tenant-owned. Resolve the company from the authenticated request
     * context instead of trusting a company id supplied by a browser or mobile app.
     */
    private Company requireActiveCompany(String resource) {
        // Enterprise admins keep their head-office context in X-Company-Id and
        // select a branch through X-Filter-Company-Id. For create/update actions,
        // the selected branch is the actual owner of the record.
        AccessScopeContext.ScopeData scope = AccessScopeContext.get();
        Long companyId = scope != null && scope.getFilterCompanyId() != null
                ? scope.getFilterCompanyId()
                : CompanyContext.get();
        if (companyId == null) {
            throw new BadRequestException("Select a company before creating or changing a " + resource);
        }
        return companyRepository.findById(companyId)
                .orElseThrow(() -> new BadRequestException("The selected company no longer exists"));
    }

    private String requireName(String value, String fieldName) {
        if (value == null || value.trim().isEmpty()) {
            throw new BadRequestException(fieldName + " is required");
        }
        return value.trim();
    }

    private Department requireDepartmentInCompany(Department requestDepartment, Long companyId) {
        if (requestDepartment == null || requestDepartment.getId() == null) {
            throw new BadRequestException("Select a department before creating or changing a job position");
        }
        Department department = departmentRepository.findById(requestDepartment.getId())
                .orElseThrow(() -> new BadRequestException("Selected department was not found"));
        requireOwnedByActiveCompany(department.getCompany().getId(), companyId, "Selected department");
        return department;
    }

    private JobPosition requireJobPositionInCompany(JobPosition requestJobPosition, Long companyId) {
        if (requestJobPosition == null || requestJobPosition.getId() == null) {
            throw new BadRequestException("Select a job position before creating or changing a job role");
        }
        JobPosition jobPosition = jobPositionRepository.findById(requestJobPosition.getId())
                .orElseThrow(() -> new BadRequestException("Selected job position was not found"));
        requireOwnedByActiveCompany(jobPosition.getCompany().getId(), companyId, "Selected job position");
        return jobPosition;
    }

    private void requireOwnedByActiveCompany(Long recordCompanyId, Long activeCompanyId, String resource) {
        if (!activeCompanyId.equals(recordCompanyId)) {
            throw new BadRequestException(resource + " does not belong to the selected company");
        }
    }

    // ---- Work Type Request Comments ----

    @GetMapping("/work-type-requests/{id}/comments")
    @PreAuthorize("isAuthenticated()")
    @Transactional(readOnly = true)
    public ResponseEntity<List<WorkTypeRequestComment>> listWorkTypeRequestComments(@PathVariable Long id) {
        return ResponseEntity.ok(workTypeRequestCommentRepository.findByWorkTypeRequestId(id));
    }

    @PostMapping("/work-type-requests/{id}/comments")
    @PreAuthorize("isAuthenticated()")
    @Transactional
    public ResponseEntity<WorkTypeRequestComment> addWorkTypeRequestComment(
            @PathVariable Long id, @RequestBody WorkTypeRequestComment comment) {
        comment.setWorkTypeRequest(workTypeRequestRepository.getReferenceById(id));
        if (comment.getEmployee() != null && comment.getEmployee().getId() != null) {
            comment.setEmployee(employeeRepository.getReferenceById(comment.getEmployee().getId()));
        }
        return ResponseEntity.ok(workTypeRequestCommentRepository.save(comment));
    }

    // ---- Company Access Controls ----

    @GetMapping("/company-access-controls/user/{userId}")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN','ENTERPRISE_ADMIN','BRANCH_ADMIN')")
    @Transactional(readOnly = true)
    public ResponseEntity<?> getCompanyAccessControl(@PathVariable Long userId) {
        return ResponseEntity.ok(companyAccessControlRepository.findByUserId(userId).orElse(null));
    }

    @PostMapping("/company-access-controls")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN','ENTERPRISE_ADMIN','BRANCH_ADMIN')")
    @Transactional
    public ResponseEntity<CompanyAccessControl> saveCompanyAccessControl(@RequestBody CompanyAccessControl ctrl) {
        return ResponseEntity.ok(companyAccessControlRepository.save(ctrl));
    }

    // ---- Employee Shift Schedules ----

    @GetMapping("/shift-schedules/{shiftId}/day-schedules")
    @PreAuthorize("isAuthenticated()")
    @Transactional(readOnly = true)
    public ResponseEntity<List<EmployeeShiftSchedule>> listShiftDaySchedules(@PathVariable Long shiftId) {
        return ResponseEntity.ok(employeeShiftScheduleRepository.findByShiftId(shiftId));
    }

    @PostMapping("/shift-schedules/{shiftId}/day-schedules")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN','ENTERPRISE_ADMIN','BRANCH_ADMIN','HR_MANAGER')")
    @Transactional
    public ResponseEntity<EmployeeShiftSchedule> createShiftDaySchedule(
            @PathVariable Long shiftId, @RequestBody EmployeeShiftSchedule schedule) {
        schedule.setShift(employeeShiftRepository.getReferenceById(shiftId));
        return ResponseEntity.ok(employeeShiftScheduleRepository.save(schedule));
    }

    // ---- Notification Sounds ----

    @GetMapping("/notification-sound/employee/{employeeId}")
    @PreAuthorize("isAuthenticated()")
    @Transactional(readOnly = true)
    public ResponseEntity<?> getNotificationSound(@PathVariable Long employeeId) {
        return ResponseEntity.ok(notificationSoundRepository.findByEmployeeId(employeeId).orElse(null));
    }

    @PostMapping("/notification-sound/employee/{employeeId}/toggle")
    @PreAuthorize("isAuthenticated()")
    @Transactional
    public ResponseEntity<NotificationSound> toggleNotificationSound(@PathVariable Long employeeId) {
        NotificationSound sound = notificationSoundRepository.findByEmployeeId(employeeId).orElseGet(() -> {
            NotificationSound ns = new NotificationSound();
            ns.setEmployee(employeeRepository.getReferenceById(employeeId));
            return ns;
        });
        sound.setSoundEnabled(!sound.isSoundEnabled());
        return ResponseEntity.ok(notificationSoundRepository.save(sound));
    }

    // ---- Dynamic Pagination ----

    @GetMapping("/pagination/user/{userId}")
    @PreAuthorize("isAuthenticated()")
    @Transactional(readOnly = true)
    public ResponseEntity<?> getDynamicPagination(@PathVariable Long userId) {
        return ResponseEntity.ok(dynamicPaginationRepository.findByUserId(userId).orElse(null));
    }

    @PostMapping("/pagination/user/{userId}")
    @PreAuthorize("isAuthenticated()")
    @Transactional
    public ResponseEntity<DynamicPagination> saveDynamicPagination(
            @PathVariable Long userId, @RequestParam Integer pageSize) {
        DynamicPagination dp = dynamicPaginationRepository.findByUserId(userId).orElseGet(() -> {
            DynamicPagination d = new DynamicPagination();
            d.setUser(userRepository.getReferenceById(userId));
            return d;
        });
        dp.setPagination(pageSize);
        return ResponseEntity.ok(dynamicPaginationRepository.save(dp));
    }

    // ---- Biometric Attendance Settings ----

    @GetMapping("/biometric-attendance/company/{companyId}")
    @PreAuthorize("isAuthenticated()")
    @Transactional(readOnly = true)
    public ResponseEntity<?> getBiometricAttendance(@PathVariable Long companyId) {
        return ResponseEntity.ok(biometricAttendanceRepository.findByCompanyId(companyId).orElse(null));
    }

    @PostMapping("/biometric-attendance/company/{companyId}/toggle")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN','ENTERPRISE_ADMIN','BRANCH_ADMIN')")
    @Transactional
    public ResponseEntity<BiometricAttendance> toggleBiometricAttendance(@PathVariable Long companyId) {
        BiometricAttendance ba = biometricAttendanceRepository.findByCompanyId(companyId).orElseGet(() -> {
            BiometricAttendance b = new BiometricAttendance();
            b.setCompany(companyRepository.getReferenceById(companyId));
            return b;
        });
        ba.setInstalled(!ba.isInstalled());
        return ResponseEntity.ok(biometricAttendanceRepository.save(ba));
    }
}
