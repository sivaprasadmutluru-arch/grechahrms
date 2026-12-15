package com.example.demo.base.service;

import com.example.demo.base.entity.DynamicEmailConfig;
import com.example.demo.base.entity.EmailLog;
import com.example.demo.base.entity.MailTemplate;
import com.example.demo.base.entity.Company;
import com.example.demo.base.repository.CompanyRepository;
import com.example.demo.base.repository.DynamicEmailConfigRepository;
import com.example.demo.base.repository.EmailLogRepository;
import com.example.demo.base.repository.MailTemplateRepository;
import com.example.demo.common.service.FileUploadService;
import com.example.demo.employee.entity.Employee;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.JavaMailSenderImpl;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;

import jakarta.mail.internet.MimeMessage;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.Properties;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

@Service
@RequiredArgsConstructor
@Slf4j
public class EmailService {

    public static final String ACCOUNT_READY_TEMPLATE = "ACCOUNT_READY";
    public static final String EMPLOYEE_ACCOUNT_CREATED_TEMPLATE = "EMPLOYEE_ACCOUNT_CREATED";

    private final DynamicEmailConfigRepository emailConfigRepository;
    private final EmailLogRepository emailLogRepository;
    private final MailTemplateRepository mailTemplateRepository;
    private final ObjectProvider<JavaMailSender> platformSenders;

    @Autowired(required = false)
    private CompanyRepository companyRepository;

    @Autowired(required = false)
    private FileUploadService fileUploadService;

    @Value("${spring.mail.host:}") private String platformHost;
    @Value("${spring.mail.port:587}") private int platformPort = 587;
    @Value("${spring.mail.username:}") private String platformUsername;
    @Value("${spring.mail.password:}") private String platformPassword;
    @Value("${app.mail.from:}") private String platformFrom;
    private record Delivery(JavaMailSender sender, String fromEmail, String fromName) {}

    /** Creates editable defaults once per tenant; never overwrites a client's custom copy. */
    @Transactional
    public void ensureOnboardingTemplates(Company company) {
        ensureTemplate(company, ACCOUNT_READY_TEMPLATE, "Account ready", "Your {{companyName}} workspace is ready",
                "<h2 style=\"margin:0 0 12px;font-size:20px;line-height:1.3;color:#0F172A;\">Your workspace is ready</h2>"
                        + "<p style=\"margin:0 0 12px;\">Hello {{recipientName}},</p>"
                        + "<p style=\"margin:0 0 14px;\">Your <strong>{{companyName}}</strong> GrechaHR workspace is ready to use.</p>"
                        + "<div style=\"margin:16px 0;padding:14px 16px;background:#F8FAFC;border:1px solid #E2E8F0;border-radius:10px;\">"
                        + "<div style=\"font-size:11.5px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;color:#64748B;\">Username</div>"
                        + "<div style=\"margin-top:4px;font-size:15px;font-weight:700;color:#0F172A;\">{{username}}</div></div>"
                        + "<p style=\"margin:18px 0;\"><a href=\"{{loginUrl}}\" style=\"display:inline-block;padding:12px 24px;background:#2563EB;color:#FFFFFF;text-decoration:none;font-weight:600;border-radius:8px;font-size:14px;\">Sign in to GrechaHR</a></p>"
                        + "<p style=\"margin:0;font-size:13px;color:#64748B;\">For security, use <a href=\"{{passwordResetUrl}}\" style=\"color:#2563EB;font-weight:600;text-decoration:none;\">Forgot password</a> to set or reset your password.</p>");
        ensureTemplate(company, EMPLOYEE_ACCOUNT_CREATED_TEMPLATE, "Employee account created", "Welcome to {{companyName}} — Your GrechaHR account is ready",
                "<h2 style=\"margin:0 0 12px;font-size:20px;line-height:1.3;color:#0F172A;\">Welcome to {{companyName}}</h2>"
                        + "<p style=\"margin:0 0 12px;\">Hello {{recipientName}},</p>"
                        + "<p style=\"margin:0 0 14px;\">Your employee account for <strong>{{companyName}}</strong> has been created on GrechaHR.</p>"
                        + "<div style=\"margin:16px 0;padding:14px 16px;background:#F8FAFC;border:1px solid #E2E8F0;border-radius:10px;\">"
                        + "<div style=\"font-size:11.5px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;color:#64748B;\">Username</div>"
                        + "<div style=\"margin-top:4px;font-size:15px;font-weight:700;color:#0F172A;\">{{username}}</div></div>"
                        + "<p style=\"margin:18px 0;\"><a href=\"{{passwordResetUrl}}\" style=\"display:inline-block;padding:12px 24px;background:#2563EB;color:#FFFFFF;text-decoration:none;font-weight:600;border-radius:8px;font-size:14px;\">Set Your Password</a></p>"
                        + "<p style=\"margin:0;font-size:13px;color:#64748B;\">Once your password is set, <a href=\"{{loginUrl}}\" style=\"color:#2563EB;font-weight:600;text-decoration:none;\">sign in to GrechaHR</a> to access your profile, attendance, and payslips.</p>");
    }

    private void ensureTemplate(Company company, String type, String title, String subject, String body) {
        boolean exists = mailTemplateRepository.findByCompanyId(company.getId()).stream()
                .anyMatch(template -> type.equals(template.getTemplateType()));
        if (exists) return;
        MailTemplate template = new MailTemplate();
        template.setCompany(company);
        template.setTemplateType(type);
        template.setTitle(title);
        template.setSubject(subject);
        template.setBody(body);
        mailTemplateRepository.save(template);
    }

    /**
     * Send an email using the per-company SMTP configuration.
     * Falls back to the application-level JavaMailSender if no company config is found.
     *
     * @param companyId     company to look up SMTP config for
     * @param to            recipient email address
     * @param subject       email subject
     * @param htmlBody      HTML body
     * @param employee      optional employee to associate with the log
     */
    @Transactional
    public boolean sendEmail(Long companyId, String to, String subject, String htmlBody, Employee employee) {
        EmailLog emailLog = new EmailLog();
        emailLog.setRecipientEmail(to);
        emailLog.setSubject(subject);
        emailLog.setBody(htmlBody);
        emailLog.setEmployee(employee);
        emailLog.setSentAt(LocalDateTime.now());
        emailLog.setStatus(EmailLog.EmailStatus.PENDING);
        emailLogRepository.save(emailLog);

        try {
            Company company = resolveCompany(companyId, employee);
            BrandedEmailLayout.OrgBranding branding = BrandedEmailLayout.resolveBranding(company, companyRepository, fileUploadService);
            String finalHtml = BrandedEmailLayout.isAlreadyWrapped(htmlBody)
                    ? htmlBody
                    : BrandedEmailLayout.wrap(branding, inferCategory(subject), htmlBody);

            Delivery delivery = delivery(companyId, branding.orgName());
            JavaMailSender sender = delivery.sender();
            MimeMessage message = sender.createMimeMessage();
            MimeMessageHelper helper = new MimeMessageHelper(message, true, "UTF-8");
            helper.setTo(to);
            helper.setSubject(subject);
            helper.setText(finalHtml, true);
            attachInlineLogoIfReferenced(helper, finalHtml, branding);

            // Set from address from config
            setFrom(helper, delivery);

            sender.send(message);
            emailLog.setStatus(EmailLog.EmailStatus.SENT);
            emailLogRepository.save(emailLog);
            return true;
        } catch (Exception e) {
            emailLog.setStatus(EmailLog.EmailStatus.FAILED);
            emailLog.setErrorMessage(e.getMessage());
            log.warn("Failed to send email to {}: {}", to, e.getMessage());
        }
        emailLogRepository.save(emailLog);
        return false;
    }

    /** Sends a company-scoped email with one in-memory attachment. */
    @Transactional
    public boolean sendEmailWithAttachment(Long companyId, String to, String subject, String htmlBody,
                                           Employee employee, String filename, byte[] attachment) {
        EmailLog emailLog = new EmailLog();
        emailLog.setRecipientEmail(to);
        emailLog.setSubject(subject);
        emailLog.setBody(htmlBody);
        emailLog.setEmployee(employee);
        emailLog.setSentAt(LocalDateTime.now());
        emailLog.setStatus(EmailLog.EmailStatus.PENDING);
        emailLogRepository.save(emailLog);

        try {
            Company company = resolveCompany(companyId, employee);
            BrandedEmailLayout.OrgBranding branding = BrandedEmailLayout.resolveBranding(company, companyRepository, fileUploadService);
            String finalHtml = BrandedEmailLayout.isAlreadyWrapped(htmlBody)
                    ? htmlBody
                    : BrandedEmailLayout.wrap(branding, inferCategory(subject), htmlBody);

            Delivery delivery = delivery(companyId, branding.orgName());
            JavaMailSender sender = delivery.sender();
            MimeMessage message = sender.createMimeMessage();
            MimeMessageHelper helper = new MimeMessageHelper(message, true, "UTF-8");
            helper.setTo(to);
            helper.setSubject(subject);
            helper.setText(finalHtml, true);
            attachInlineLogoIfReferenced(helper, finalHtml, branding);
            setFrom(helper, delivery);
            helper.addAttachment(filename, new ByteArrayResource(attachment));
            sender.send(message);
            emailLog.setStatus(EmailLog.EmailStatus.SENT);
            emailLogRepository.save(emailLog);
            return true;
        } catch (Exception e) {
            emailLog.setStatus(EmailLog.EmailStatus.FAILED);
            emailLog.setErrorMessage(e.getMessage());
            log.warn("Failed to send email with attachment to {}: {}", to, e.getMessage());
            emailLogRepository.save(emailLog);
            return false;
        }
    }

    private Company resolveCompany(Long companyId, Employee employee) {
        if (companyId != null && companyRepository != null) {
            try {
                Company found = companyRepository.findByIdPublic(companyId).orElse(null);
                if (found != null) return found;
            } catch (Exception ignored) {
                // Fall back to employee company below
            }
        }
        return employee != null ? employee.getCompany() : null;
    }

    private void attachInlineLogoIfReferenced(MimeMessageHelper helper,
                                              String html,
                                              BrandedEmailLayout.OrgBranding branding) {
        if (html == null || branding == null || !branding.hasInlineLogo()) return;
        if (!html.contains("cid:" + BrandedEmailLayout.LOGO_CID)) return;
        try {
            helper.addInline(BrandedEmailLayout.LOGO_CID,
                    new ByteArrayResource(branding.logoBytes()),
                    branding.logoMimeType());
        } catch (Exception ex) {
            log.debug("Could not attach inline org logo: {}", ex.getMessage());
        }
    }

    private static String inferCategory(String subject) {
        if (subject == null || subject.isBlank()) return "HR Portal";
        String lower = subject.toLowerCase();
        if (lower.contains("password")) return "Account Security";
        if (lower.contains("attendance")) return "Attendance Report";
        if (lower.contains("payslip") || lower.contains("payroll")) return "Payroll";
        if (lower.contains("job description")) return "Position Description";
        if (lower.contains("leave")) return "Leave Management";
        if (lower.contains("offer")) return "Onboarding";
        if (lower.contains("account") || lower.contains("workspace") || lower.contains("welcome")) return "Workspace Onboarding";
        if (lower.contains("disciplinary")) return "HR Notice";
        return "HR Portal";
    }

    /** Configuration readiness only; a real send can still fail and must be logged as FAILED. */
    public boolean hasActiveSmtpConfig(Long companyId) {
        return resolveActiveConfig(companyId).isPresent() || platformConfigured();
    }

    public BrandedEmailLayout.OrgBranding brandingFor(Company company) {
        return BrandedEmailLayout.resolveBranding(company, companyRepository, fileUploadService);
    }

    private java.util.Optional<DynamicEmailConfig> resolveActiveConfig(Long companyId) {
        if (companyId == null) return java.util.Optional.empty();
        // Never borrow another company's credentials as a substitute for platform SMTP.
        return emailConfigRepository.findAllByCompanyId(companyId).stream()
                .filter(config -> config.getCompany() != null && companyId.equals(config.getCompany().getId()))
                .filter(config -> Boolean.TRUE.equals(config.getIsActive())
                        && present(config.getHost()) && present(config.getUsername()) && present(config.getPassword())
                        && (config.getPort() == null || config.getPort() > 0 && config.getPort() <= 65535))
                .min(java.util.Comparator.comparing(DynamicEmailConfig::getId,
                        java.util.Comparator.nullsLast(java.util.Comparator.naturalOrder())));
    }

    private static boolean present(String value) { return value != null && !value.isBlank(); }

    private boolean platformConfigured() {
        return present(platformHost) && platformPort > 0 && platformPort <= 65535
                && present(platformUsername) && present(platformPassword)
                && platformSenders.getIfAvailable() != null;
    }

    private void setFrom(MimeMessageHelper helper, Delivery delivery) throws Exception {
        if (present(delivery.fromName())) helper.setFrom(delivery.fromEmail(), delivery.fromName());
        else helper.setFrom(delivery.fromEmail());
    }

    /**
     * Send an email using a named mail template, with variable substitution.
     * Template variables are in {{variableName}} format.
     *
     * @param companyId    company ID for SMTP config and template lookup
     * @param templateType template type name (matches MailTemplate.templateType)
     * @param to           recipient email
     * @param variables    map of variable name → value for substitution
     * @param employee     optional employee for log
     */
    @Transactional
    public void sendFromTemplate(Long companyId, String templateType, String to,
                                  Map<String, String> variables, Employee employee) {
        List<MailTemplate> templates = mailTemplateRepository.findByCompanyId(companyId);
        MailTemplate template = templates.stream()
                .filter(t -> templateType.equals(t.getTemplateType()))
                .findFirst()
                .orElse(null);

        if (template == null) {
            log.warn("No mail template found for type '{}' in company {}", templateType, companyId);
            return;
        }

        String subject = renderTemplate(template.getSubject(), variables);
        String body = renderTemplate(template.getBody(), variables);
        sendEmail(companyId, to, subject, body, employee);
    }

    /**
     * Substitute {{key}} placeholders in a template string.
     */
    private String renderTemplate(String template, Map<String, String> variables) {
        if (template == null) return "";
        Pattern pattern = Pattern.compile("\\{\\{(\\w+)\\}\\}");
        Matcher matcher = pattern.matcher(template);
        StringBuffer result = new StringBuffer();
        while (matcher.find()) {
            String key = matcher.group(1);
            String value = variables.getOrDefault(key, "");
            matcher.appendReplacement(result, Matcher.quoteReplacement(value));
        }
        matcher.appendTail(result);
        return result.toString();
    }

    /**
     * Build a JavaMailSender configured from the company's DynamicEmailConfig.
     * Falls back only to the configured platform sender. Never retries a failed company send
     * through another sender: an ambiguous delivery failure could otherwise duplicate email.
     */
    private Delivery delivery(Long companyId, String defaultFromName) {
        DynamicEmailConfig config = resolveActiveConfig(companyId).orElse(null);
        if (config != null) {
            JavaMailSenderImpl sender = createCompanySender();
            sender.setHost(config.getHost());
            sender.setPort(config.getPort() != null ? config.getPort() : 587);
            sender.setUsername(config.getUsername());
            sender.setPassword(config.getPassword());

            Properties props = sender.getJavaMailProperties();
            props.put("mail.transport.protocol", "smtp");
            props.put("mail.smtp.auth", "true");
            props.put("mail.smtp.connectiontimeout", "10000");
            props.put("mail.smtp.timeout", "10000");
            props.put("mail.smtp.writetimeout", "10000");
            if (Boolean.TRUE.equals(config.getUseTls())) {
                props.put("mail.smtp.starttls.enable", "true");
            }
            if (Boolean.TRUE.equals(config.getUseSsl())) {
                props.put("mail.smtp.ssl.enable", "true");
            }
            return new Delivery(sender, present(config.getFromEmail()) ? config.getFromEmail() : config.getUsername(),
                    present(config.getFromName()) ? config.getFromName() : defaultFromName);
        }
        if (!platformConfigured()) throw new IllegalStateException("No usable company or platform SMTP is configured. Contact Support.");
        return new Delivery(platformSenders.getIfAvailable(), present(platformFrom) ? platformFrom : platformUsername,
                present(defaultFromName) ? defaultFromName : "GrechaHR");
    }

    JavaMailSenderImpl createCompanySender() { return new JavaMailSenderImpl(); }
}
