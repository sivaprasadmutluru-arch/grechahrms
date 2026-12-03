package com.example.demo.base.service;

import com.example.demo.base.entity.DynamicEmailConfig;
import com.example.demo.base.entity.EmailLog;
import com.example.demo.base.entity.MailTemplate;
import com.example.demo.base.entity.Company;
import com.example.demo.base.repository.DynamicEmailConfigRepository;
import com.example.demo.base.repository.EmailLogRepository;
import com.example.demo.base.repository.MailTemplateRepository;
import com.example.demo.employee.entity.Employee;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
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
                "<p>Hello {{recipientName}},</p><p>Your <strong>{{companyName}}</strong> GRECHA.AI workspace is ready.</p>"
                        + "<p>You can sign in at <a href=\"{{loginUrl}}\">GRECHA.AI</a> using <strong>{{username}}</strong>.</p>"
                        + "<p>For security, use <a href=\"{{passwordResetUrl}}\">Forgot password</a> to set or reset your password.</p>");
        ensureTemplate(company, EMPLOYEE_ACCOUNT_CREATED_TEMPLATE, "Employee account created", "Your GRECHA.AI employee account is ready",
                "<p>Hello {{recipientName}},</p><p>Your employee account for <strong>{{companyName}}</strong> has been created.</p>"
                        + "<p>Username: <strong>{{username}}</strong></p><p>Set your password securely using "
                        + "<a href=\"{{passwordResetUrl}}\">Forgot password</a>, then sign in at <a href=\"{{loginUrl}}\">GRECHA.AI</a>.</p>");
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
            Delivery delivery = delivery(companyId);
            JavaMailSender sender = delivery.sender();
            MimeMessage message = sender.createMimeMessage();
            MimeMessageHelper helper = new MimeMessageHelper(message, true, "UTF-8");
            helper.setTo(to);
            helper.setSubject(subject);
            helper.setText(htmlBody, true);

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
            Delivery delivery = delivery(companyId);
            JavaMailSender sender = delivery.sender();
            MimeMessage message = sender.createMimeMessage();
            MimeMessageHelper helper = new MimeMessageHelper(message, true, "UTF-8");
            helper.setTo(to);
            helper.setSubject(subject);
            helper.setText(htmlBody, true);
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

    /** Configuration readiness only; a real send can still fail and must be logged as FAILED. */
    public boolean hasActiveSmtpConfig(Long companyId) {
        return resolveActiveConfig(companyId).isPresent() || platformConfigured();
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
    private Delivery delivery(Long companyId) {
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
            return new Delivery(sender, present(config.getFromEmail()) ? config.getFromEmail() : config.getUsername(), config.getFromName());
        }
        if (!platformConfigured()) throw new IllegalStateException("No usable company or platform SMTP is configured. Contact Support.");
        return new Delivery(platformSenders.getIfAvailable(), present(platformFrom) ? platformFrom : platformUsername, null);
    }

    JavaMailSenderImpl createCompanySender() { return new JavaMailSenderImpl(); }
}
