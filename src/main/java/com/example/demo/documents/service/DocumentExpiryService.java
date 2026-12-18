package com.example.demo.documents.service;

import com.example.demo.auth.entity.Role;
import com.example.demo.auth.entity.User;
import com.example.demo.auth.entity.UserRole;
import com.example.demo.auth.repository.UserRoleRepository;
import com.example.demo.base.entity.Company;
import com.example.demo.base.service.BrandedEmailLayout;
import com.example.demo.base.service.EmailService;
import com.example.demo.common.exception.BadRequestException;
import com.example.demo.common.exception.ResourceNotFoundException;
import com.example.demo.common.util.ScopeFilter;
import com.example.demo.documents.entity.EmployeeDocument;
import com.example.demo.documents.repository.EmployeeDocumentRepository;
import com.example.demo.employee.entity.Employee;
import com.example.demo.employee.repository.EmployeeRepository;
import com.example.demo.notification.entity.Notification;
import com.example.demo.notification.service.NotificationService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.util.HtmlUtils;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;
import java.util.*;

/**
 * Tracks UAE & compliance employee documents (Passport, Visa, Emirates ID, Labour Card, Health Insurance)
 * with urgency tiers, quick-add tracking, on-demand alerts, and daily automated reminders.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class DocumentExpiryService {

    private static final ZoneId ZONE = ZoneId.of("Asia/Dubai");
    private static final Set<Long> ALERT_MILESTONES = Set.of(60L, 30L, 15L, 7L, 1L, 0L);
    private static final Set<Role.RoleName> HR_RECIPIENT_ROLES = Set.of(
            Role.RoleName.HR_MANAGER,
            Role.RoleName.BRANCH_ADMIN,
            Role.RoleName.ENTERPRISE_ADMIN,
            Role.RoleName.COMPANY_ADMIN,
            Role.RoleName.SUPER_ADMIN,
            Role.RoleName.PLATFORM_SUPER_ADMIN
    );

    private final EmployeeDocumentRepository documentRepository;
    private final EmployeeRepository employeeRepository;
    private final UserRoleRepository userRoleRepository;
    private final NotificationService notificationService;
    private final EmailService emailService;

    public record ExpiryItem(
            Long id,
            Long employeeId,
            String employeeName,
            String employeeCode,
            String employeePhotoPath,
            String department,
            String designation,
            String title,
            String category,
            LocalDate issueDate,
            LocalDate expiryDate,
            long daysRemaining,
            String urgency,
            String status,
            Integer notifyBeforeDays,
            LocalDateTime createdAt,
            String documentType,
            String filePath
    ) {}

    public record ExpiryDashboard(
            long expiredCount,
            long criticalCount,
            long expiringSoonCount,
            long upcomingCount,
            long validCount,
            int totalTracked,
            List<ExpiryItem> items
    ) {}

    public record QuickAddRequest(
            Long employeeId,
            String title,
            LocalDate issueDate,
            LocalDate expiryDate,
            Integer notifyBeforeDays,
            String documentType,
            String filePath
    ) {}

    @Transactional(readOnly = true)
    public ExpiryDashboard getDashboard(int windowDays) {
        int clampedWindow = Math.max(7, Math.min(windowDays, 3650));
        var spec = ScopeFilter.<EmployeeDocument>byEmployeeCompany();
        List<EmployeeDocument> docs = spec != null ? documentRepository.findAll(spec) : documentRepository.findAll();

        LocalDate today = LocalDate.now(ZONE);
        long expired = 0, critical = 0, soon = 0, upcoming = 0, valid = 0;
        List<ExpiryItem> items = new ArrayList<>();

        for (EmployeeDocument doc : docs) {
            if (!doc.isActive() || doc.getExpiryDate() == null || doc.getEmployee() == null || !doc.getEmployee().isActive()) {
                continue;
            }
            long days = ChronoUnit.DAYS.between(today, doc.getExpiryDate());
            String urgency = classifyUrgency(days);
            switch (urgency) {
                case "EXPIRED" -> expired++;
                case "CRITICAL" -> critical++;
                case "EXPIRING_SOON" -> soon++;
                case "UPCOMING" -> upcoming++;
                default -> valid++;
            }
            if (days <= clampedWindow) {
                Employee emp = doc.getEmployee();
                items.add(new ExpiryItem(
                        doc.getId(),
                        emp.getId(),
                        fullName(emp),
                        Objects.toString(emp.getBadgeId(), ""),
                        Objects.toString(emp.getPhotoPath(), ""),
                        emp.getDepartment() != null ? emp.getDepartment().getName() : "",
                        emp.getJobPosition() != null ? emp.getJobPosition().getName()
                                : (emp.getJobRole() != null ? emp.getJobRole().getName() : ""),
                        doc.getTitle(),
                        categorize(doc.getDocumentType(), doc.getTitle()),
                        doc.getIssueDate(),
                        doc.getExpiryDate(),
                        days,
                        urgency,
                        doc.getStatus() != null ? doc.getStatus().name() : "APPROVED",
                        doc.getNotifyBeforeDays(),
                        doc.getCreatedAt(),
                        doc.getDocumentType(),
                        doc.getFilePath()
                ));
            }
        }
        items.sort(Comparator.comparingLong(ExpiryItem::daysRemaining).thenComparing(ExpiryItem::employeeName));
        return new ExpiryDashboard(expired, critical, soon, upcoming, valid, items.size(), items);
    }

    @Transactional
    public ExpiryItem quickAdd(QuickAddRequest req) {
        if (req == null || req.employeeId() == null) throw new BadRequestException("Select an employee.");
        if (req.title() == null || req.title().isBlank()) throw new BadRequestException("Enter a document title (e.g., Emirates ID, Passport, Residence Visa).");
        if (req.expiryDate() == null) throw new BadRequestException("Select an expiry date.");
        if (req.issueDate() != null && req.expiryDate().isBefore(req.issueDate())) {
            throw new BadRequestException("Expiry date cannot be before issue date.");
        }
        Employee emp = employeeRepository.findById(req.employeeId())
                .orElseThrow(() -> new ResourceNotFoundException("Employee", req.employeeId()));

        EmployeeDocument doc = new EmployeeDocument();
        doc.setEmployee(emp);
        doc.setCompany(emp.getCompany());
        doc.setTitle(req.title().trim());
        if (req.documentType() != null && !req.documentType().isBlank()) {
            doc.setDocumentType(req.documentType().trim());
        }
        if (req.filePath() != null && !req.filePath().isBlank()) {
            doc.setFilePath(req.filePath().trim());
        }
        doc.setIssueDate(req.issueDate());
        doc.setExpiryDate(req.expiryDate());
        doc.setNotifyBeforeDays(req.notifyBeforeDays() != null && req.notifyBeforeDays() > 0 ? req.notifyBeforeDays() : 30);
        doc.setStatus(EmployeeDocument.DocumentStatus.APPROVED);
        EmployeeDocument saved = documentRepository.save(doc);

        long days = ChronoUnit.DAYS.between(LocalDate.now(ZONE), saved.getExpiryDate());
        if (shouldAlert(saved, days)) {
            notifyExpiry(saved, days);
        }
        return new ExpiryItem(
                saved.getId(), emp.getId(), fullName(emp),
                Objects.toString(emp.getBadgeId(), ""), Objects.toString(emp.getPhotoPath(), ""),
                emp.getDepartment() != null ? emp.getDepartment().getName() : "",
                emp.getJobPosition() != null ? emp.getJobPosition().getName() : "",
                saved.getTitle(), categorize(saved.getDocumentType(), saved.getTitle()),
                saved.getIssueDate(), saved.getExpiryDate(),
                days, classifyUrgency(days), saved.getStatus().name(), saved.getNotifyBeforeDays(), saved.getCreatedAt(),
                saved.getDocumentType(), saved.getFilePath()
        );
    }

    @Transactional
    public Map<String, Object> sendManualReminder(Long documentId) {
        EmployeeDocument doc = documentRepository.findById(documentId)
                .orElseThrow(() -> new ResourceNotFoundException("EmployeeDocument", documentId));
        if (doc.getEmployee() == null || doc.getExpiryDate() == null) {
            throw new BadRequestException("Document has no employee or expiry date configured.");
        }
        long days = ChronoUnit.DAYS.between(LocalDate.now(ZONE), doc.getExpiryDate());
        String recipient = resolveEmail(doc.getEmployee());
        NotifyResult res = notifyExpiry(doc, days);
        boolean anyEmailed = res.employeeEmailed() || res.hrEmailedCount() > 0;
        List<String> targets = new ArrayList<>();
        if (res.hrEmailedCount() > 0) targets.add("HR (" + String.join(", ", res.hrEmails()) + ")");
        if (res.employeeEmailed()) targets.add(recipient);
        String msg = anyEmailed
                ? "Expiry reminder emailed to " + String.join(" and ", targets) + " (and in-app alerts sent)."
                : "In-app alert sent to HR and " + fullName(doc.getEmployee())
                        + (recipient.isBlank() && res.hrEmails().isEmpty()
                                ? " (no email addresses on file)."
                                : " (email delivery skipped — check SMTP settings).");
        return Map.of(
                "notified", true,
                "emailed", anyEmailed,
                "employeeEmailed", res.employeeEmailed(),
                "hrEmailedCount", res.hrEmailedCount(),
                "email", recipient,
                "hrEmails", res.hrEmails(),
                "message", msg
        );
    }

    @Transactional
    public int runDailyRemindersForCompany(Long companyId) {
        LocalDate today = LocalDate.now(ZONE);
        List<EmployeeDocument> docs = documentRepository.findAll();
        int alerted = 0;
        for (EmployeeDocument doc : docs) {
            if (!doc.isActive() || doc.getExpiryDate() == null || doc.getEmployee() == null || !doc.getEmployee().isActive()) {
                continue;
            }
            Company co = doc.getCompany() != null ? doc.getCompany() : doc.getEmployee().getCompany();
            if (co == null || !Objects.equals(co.getId(), companyId)) continue;
            long days = ChronoUnit.DAYS.between(today, doc.getExpiryDate());
            if (shouldAlert(doc, days)) {
                notifyExpiry(doc, days);
                alerted++;
            }
        }
        return alerted;
    }

    private static boolean shouldAlert(EmployeeDocument doc, long days) {
        Integer customDays = doc.getNotifyBeforeDays();
        return ALERT_MILESTONES.contains(days)
                || (customDays != null && days == customDays.longValue())
                || days == -1L || days == -7L;
    }

    private record NotifyResult(boolean employeeEmailed, int hrEmailedCount, List<String> hrEmails) {}

    private record HrRecipient(Long userId, String name, String email, Employee employee) {}

    private List<HrRecipient> resolveHrRecipients(Company co, LocalDate today) {
        if (co == null) return List.of();
        Long parent = co.getParentCompanyId();
        List<Long> companyIds = parent == null ? List.of(co.getId()) : List.of(co.getId(), parent);
        Map<Long, HrRecipient> byUserId = new LinkedHashMap<>();
        try {
            for (UserRole ur : userRoleRepository.findByCompanyIdIn(companyIds)) {
                if (!ur.isEffectiveOn(today) || ur.getUser() == null || !ur.getUser().isActive()) continue;
                if (ur.getRole() == null || !HR_RECIPIENT_ROLES.contains(ur.getRole().getName())) continue;
                if (ur.getAccessScope() == UserRole.AccessScope.SELF || ur.getAccessScope() == UserRole.AccessScope.DEPARTMENT) continue;
                if (ur.getCompany() == null || (!Objects.equals(ur.getCompany().getId(), co.getId())
                        && ur.getAccessScope() != UserRole.AccessScope.ENTERPRISE
                        && ur.getAccessScope() != UserRole.AccessScope.HEAD_OFFICE)) continue;

                User u = ur.getUser();
                if (byUserId.containsKey(u.getId())) continue;
                Employee hrEmp = employeeRepository.findByUserId(u.getId()).orElse(null);
                String email = resolveEmail(hrEmp);
                if (email.isBlank() && u.getEmail() != null) email = u.getEmail().trim();
                String name = hrEmp != null && !fullName(hrEmp).isBlank() ? fullName(hrEmp) : Objects.toString(u.getUsername(), "HR Team");
                byUserId.put(u.getId(), new HrRecipient(u.getId(), name, email, hrEmp));
            }
        } catch (Exception ex) {
            log.debug("Unable to resolve HR recipients for company {}: {}", co.getId(), ex.getMessage());
        }
        return List.copyOf(byUserId.values());
    }

    private NotifyResult notifyExpiry(EmployeeDocument doc, long days) {
        Employee emp = doc.getEmployee();
        Company co = doc.getCompany() != null ? doc.getCompany() : emp.getCompany();
        String statusText = days < 0
                ? "expired " + Math.abs(days) + " day(s) ago (" + doc.getExpiryDate() + ")"
                : days == 0
                ? "expires today (" + doc.getExpiryDate() + ")"
                : "expires in " + days + " day(s) (" + doc.getExpiryDate() + ")";
        String empName = fullName(emp);
        String title = days <= 0 ? "Document Expired: " + doc.getTitle() : "Document Expiring Soon: " + doc.getTitle();
        String empMsg = "Your " + doc.getTitle() + " " + statusText + ". Please submit your renewed copy to HR.";
        String hrTitle = (days <= 0 ? "Employee Document Expired: " : "Employee Document Expiring: ") + empName + " — " + doc.getTitle();
        String hrMsg = empName + "'s " + doc.getTitle() + " " + statusText + ".";

        if (emp.getUser() != null) {
            try {
                notificationService.send(emp.getUser().getId(), title, empMsg,
                        Notification.NotificationType.GENERAL, "DOCUMENT_EXPIRY", doc.getId(), co);
            } catch (Exception ex) {
                log.debug("In-app expiry notification failed for doc {}: {}", doc.getId(), ex.getMessage());
            }
        }
        if (emp.getReportingManager() != null && emp.getReportingManager().getUser() != null && days <= 15) {
            try {
                notificationService.send(emp.getReportingManager().getUser().getId(),
                        "Team " + title, hrMsg,
                        Notification.NotificationType.GENERAL, "DOCUMENT_EXPIRY", doc.getId(), co);
            } catch (Exception ignored) {}
        }

        boolean smtpReady = co != null && emailService.hasActiveSmtpConfig(co.getId());
        String badgeColor = days <= 0 ? "#DC2626" : days <= 15 ? "#D97706" : "#2563EB";

        // 1. Notify & email HR person(s) for this company
        List<HrRecipient> hrRecipients = resolveHrRecipients(co, LocalDate.now(ZONE));
        int hrEmailedCount = 0;
        List<String> hrEmailedAddresses = new ArrayList<>();
        Set<String> seenEmails = new HashSet<>();
        for (HrRecipient hr : hrRecipients) {
            if (emp.getUser() != null && Objects.equals(emp.getUser().getId(), hr.userId())) {
                // HR person is also the employee; still allow HR notification if no separate employee alert, or skip duplicate in-app
            } else {
                try {
                    notificationService.send(hr.userId(), hrTitle, hrMsg,
                            Notification.NotificationType.GENERAL, "DOCUMENT_EXPIRY", doc.getId(), co);
                } catch (Exception ex) {
                    log.debug("HR in-app expiry notification failed for doc {}: {}", doc.getId(), ex.getMessage());
                }
            }
            if (smtpReady && !hr.email().isBlank() && seenEmails.add(hr.email().toLowerCase(Locale.ROOT))) {
                try {
                    String dept = emp.getDepartment() != null ? emp.getDepartment().getName() : "";
                    String hrBody = "<h2 style=\"margin:0 0 12px;font-size:20px;line-height:1.3;color:#0F172A;\">"
                            + HtmlUtils.htmlEscape(hrTitle) + "</h2>"
                            + "<p style=\"margin:0 0 14px;\">Hello " + HtmlUtils.htmlEscape(hr.name()) + ",</p>"
                            + "<p style=\"margin:0 0 16px;\">Compliance alert for <strong>" + HtmlUtils.htmlEscape(empName) + "</strong>"
                            + (dept.isBlank() ? "" : " (" + HtmlUtils.htmlEscape(dept) + ")")
                            + ": their <strong>" + HtmlUtils.htmlEscape(doc.getTitle()) + "</strong> "
                            + "<span style=\"color:" + badgeColor + ";font-weight:700;\">" + HtmlUtils.htmlEscape(statusText) + "</span>.</p>"
                            + "<div style=\"margin:0 0 18px;padding:14px 16px;background:#F8FAFC;border:1px solid #E2E8F0;border-left:3px solid " + badgeColor + ";border-radius:0 10px 10px 0;\">"
                            + "<p style=\"margin:0;font-size:13.5px;color:#334155;\">Please follow up with the employee and update the renewed document in the HR Documents &amp; Expiry Hub.</p></div>"
                            + BrandedEmailLayout.primaryButton(BrandedEmailLayout.PORTAL_URL + "/documents/hub", "Open Expiry Hub");
                    if (emailService.sendEmail(co.getId(), hr.email(), hrTitle, hrBody, hr.employee() != null ? hr.employee() : emp)) {
                        hrEmailedCount++;
                        hrEmailedAddresses.add(hr.email());
                    }
                } catch (Exception ex) {
                    log.debug("HR expiry email alert skipped for doc {} ({}): {}", doc.getId(), hr.email(), ex.getMessage());
                }
            }
        }

        // 2. Email the employee (if email is available)
        boolean employeeEmailed = false;
        String empEmail = resolveEmail(emp);
        if (smtpReady && !empEmail.isBlank()) {
            try {
                String body = "<h2 style=\"margin:0 0 12px;font-size:20px;line-height:1.3;color:#0F172A;\">"
                        + HtmlUtils.htmlEscape(title) + "</h2>"
                        + "<p style=\"margin:0 0 14px;\">Hello " + HtmlUtils.htmlEscape(empName) + ",</p>"
                        + "<p style=\"margin:0 0 16px;\">This is an automated compliance reminder that your <strong>"
                        + HtmlUtils.htmlEscape(doc.getTitle()) + "</strong> <span style=\"color:" + badgeColor + ";font-weight:700;\">"
                        + HtmlUtils.htmlEscape(statusText) + "</span>.</p>"
                        + "<div style=\"margin:0 0 18px;padding:14px 16px;background:#F8FAFC;border:1px solid #E2E8F0;border-left:3px solid " + badgeColor + ";border-radius:0 10px 10px 0;\">"
                        + "<p style=\"margin:0;font-size:13.5px;color:#334155;\">Please arrange renewal and upload the updated copy in GrechaHR or share it with your HR team promptly.</p></div>"
                        + BrandedEmailLayout.primaryButton(BrandedEmailLayout.PORTAL_URL + "/documents/my", "Open My Documents");
                employeeEmailed = emailService.sendEmail(co.getId(), empEmail, title, body, emp);
            } catch (Exception ex) {
                log.debug("Employee expiry email alert skipped for doc {}: {}", doc.getId(), ex.getMessage());
            }
        }

        return new NotifyResult(employeeEmailed, hrEmailedCount, List.copyOf(hrEmailedAddresses));
    }

    private static String resolveEmail(Employee emp) {
        if (emp == null) return "";
        if (emp.getWorkEmail() != null && !emp.getWorkEmail().isBlank()) return emp.getWorkEmail().trim();
        if (emp.getEmail() != null && !emp.getEmail().isBlank()) return emp.getEmail().trim();
        return "";
    }

    static String classifyUrgency(long daysRemaining) {
        if (daysRemaining < 0) return "EXPIRED";
        if (daysRemaining <= 15) return "CRITICAL";
        if (daysRemaining <= 30) return "EXPIRING_SOON";
        if (daysRemaining <= 60) return "UPCOMING";
        return "VALID";
    }

    static String categorize(String documentType, String title) {
        if (documentType != null && !documentType.isBlank()) {
            return switch (documentType.trim().toUpperCase(Locale.ENGLISH)) {
                case "EMIRATES_ID" -> "Emirates ID";
                case "PASSPORT" -> "Passport";
                case "RESIDENCE_VISA" -> "Visa / Residence";
                case "LABOUR_CARD" -> "Labour Card";
                case "HEALTH_INSURANCE" -> "Health Insurance";
                case "DRIVING_LICENSE" -> "Driving License";
                case "OFFER_LETTER" -> "Offer Letter";
                case "EMPLOYMENT_CONTRACT" -> "Employment Contract";
                case "EDUCATIONAL_CERTIFICATE" -> "Educational Certificate";
                case "EXPERIENCE_CERTIFICATE" -> "Experience Certificate";
                case "BANK_DETAILS" -> "Bank Details";
                case "NOC" -> "NOC";
                default -> categorize(title);
            };
        }
        return categorize(title);
    }

    static String categorize(String title) {
        String lower = title == null ? "" : title.toLowerCase(Locale.ENGLISH);
        if (lower.contains("emirates") || lower.contains("eid")) return "Emirates ID";
        if (lower.contains("passport")) return "Passport";
        if (lower.contains("visa") || lower.contains("residence") || lower.contains("permit")) return "Visa / Residence";
        if (lower.contains("labour") || lower.contains("labor") || lower.contains("work permit")) return "Labour Card";
        if (lower.contains("insurance") || lower.contains("medical")) return "Health Insurance";
        if (lower.contains("license") || lower.contains("licence") || lower.contains("driving")) return "Driving License";
        return "Compliance Document";
    }

    private static String fullName(Employee e) {
        if (e == null) return "";
        return (Objects.toString(e.getFirstName(), "") + " " + Objects.toString(e.getLastName(), "")).trim();
    }
}
