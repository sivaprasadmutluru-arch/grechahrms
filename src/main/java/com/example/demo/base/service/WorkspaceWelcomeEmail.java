package com.example.demo.base.service;

import com.example.demo.auth.repository.UserRepository;
import com.example.demo.base.entity.Company;
import com.example.demo.base.entity.EmailLog;
import com.example.demo.base.repository.CompanyRepository;
import com.example.demo.base.repository.EmailLogRepository;
import com.example.demo.common.service.FileUploadService;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.util.HtmlUtils;

import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.LocalDateTime;
import java.util.HexFormat;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class WorkspaceWelcomeEmail {
    private static final String PORTAL = "https://grecha.ai";
    private final ObjectProvider<JavaMailSender> senders;
    private final UserRepository users;
    private final EmailLogRepository logs;
    private final TransactionTemplate transactions;

    @Autowired(required = false)
    private CompanyRepository companyRepository;

    @Autowired(required = false)
    private FileUploadService fileUploadService;

    @Value("${spring.mail.username:}")
    private String from;
    @Value("${app.onboarding.terms-url:}")
    private String termsUrl;

    /** Called once after the provisioning job commits READY, with its tenant selected. */
    public boolean send(Company company, Long adminId) {
        var admin = users.findById(adminId).orElse(null);
        if (admin == null || !admin.isActive() || admin.getEmail() == null || admin.getEmail().isBlank()) return false;
        EmailLog delivery = new EmailLog();
        delivery.setCompany(company);
        delivery.setRecipientEmail(admin.getEmail());
        delivery.setSubject("Welcome to GrechaHR | Your workspace is ready");
        delivery.setBody("Workspace invitation. The private password setup link is not retained in this log.");
        delivery.setSentAt(LocalDateTime.now());

        String token = UUID.randomUUID().toString();
        String hash = tokenHash(token);
        try {
            JavaMailSender sender = senders.getIfAvailable();
            if (sender == null || from == null || from.isBlank()) {
                throw new IllegalStateException("Platform mail sender not configured");
            }
            transactions.executeWithoutResult(status -> {
                var locked = users.findByIdForUpdate(adminId).orElseThrow();
                locked.setResetToken(hash);
                locked.setResetTokenExpiry(LocalDateTime.now().plusHours(24));
                users.save(locked);
            });
            // Fragments aren't sent to the HTTP server or recorded in its access logs.
            String setup = PORTAL + "/forgot-password#setup=" + token;
            BrandedEmailLayout.OrgBranding branding = BrandedEmailLayout.resolveBranding(company, companyRepository, fileUploadService);
            String html = renderWithBranding(branding, company.getName(), admin.getFirstName(), admin.getUsername(), setup, termsUrl);
            var message = sender.createMimeMessage();
            var helper = new MimeMessageHelper(message, true, StandardCharsets.UTF_8.name());
            helper.setFrom(from, branding.orgName());
            helper.setTo(admin.getEmail());
            helper.setSubject(delivery.getSubject());
            String safeTermsUrl = safeTerms(termsUrl);
            String plainTermsLine = !safeTermsUrl.isEmpty()
                    ? "\nTerms and Conditions: " + safeTermsUrl
                    : ((termsUrl == null || termsUrl.isBlank()) ? "\nTerms of Service: " + PORTAL + "/terms-of-service" : "");
            helper.setText("Welcome to GrechaHR! Your workspace for " + company.getName() + " is ready.\n\n"
                    + "Portal URL: " + PORTAL + "/login\n"
                    + "Administrator Username: " + admin.getUsername() + "\n"
                    + "Set Your Password (expires in 24 hours): " + setup + "\n\n"
                    + "Privacy Policy: " + PORTAL + "/privacy-policy"
                    + plainTermsLine + "\n\n"
                    + branding.orgName() + "\n"
                    + branding.contactLine(),
                    html);
            if (branding.hasInlineLogo() && html.contains("cid:" + BrandedEmailLayout.LOGO_CID)) {
                helper.addInline(BrandedEmailLayout.LOGO_CID,
                        new ByteArrayResource(branding.logoBytes()),
                        branding.logoMimeType());
            }
            sender.send(message);
            delivery.setStatus(EmailLog.EmailStatus.SENT);
        } catch (Exception ex) {
            delivery.setStatus(EmailLog.EmailStatus.FAILED);
            delivery.setErrorMessage("Workspace invitation could not be sent. Check platform SMTP configuration.");
        }
        logs.save(delivery);
        return delivery.getStatus() == EmailLog.EmailStatus.SENT;
    }

    public static String tokenHash(String token) {
        try {
            return "invite:" + HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256")
                    .digest(token.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }

    static String render(String company, String name, String username, String setupUrl, String termsUrl) {
        return renderWithBranding(BrandedEmailLayout.simpleBranding(company), company, name, username, setupUrl, termsUrl);
    }

    private static String renderWithBranding(BrandedEmailLayout.OrgBranding branding,
                                             String company, String name, String username,
                                             String setupUrl, String termsUrl) {
        String safeCustomTerms = safeTerms(termsUrl);
        boolean termsUnconfigured = (termsUrl == null || termsUrl.isBlank());
        String effectiveTermsForFooter = !safeCustomTerms.isEmpty() ? safeCustomTerms : (termsUnconfigured ? null : "");
        String legalTermsLink = !safeCustomTerms.isEmpty()
                ? " &amp; <a href=\"" + escape(safeCustomTerms) + "\" style=\"color:#2563EB;font-weight:600;text-decoration:none;\">Terms and Conditions</a>"
                : (termsUnconfigured
                    ? " &amp; <a href=\"" + PORTAL + "/terms-of-service\" style=\"color:#2563EB;font-weight:600;text-decoration:none;\">Terms of Service</a>"
                    : "");

        String inner = "<h1 style=\"font-size:22px;line-height:1.25;margin:0 0 12px;color:#0F172A;\">Welcome to GrechaHR — Your workspace is ready</h1>"
                + "<p style=\"margin:0 0 12px;\">Hello " + escape(name == null || name.isBlank() ? "there" : name) + ",</p>"
                + "<p style=\"margin:0 0 18px;\">Your organization workspace for <strong>" + escape(company) + "</strong> has been provisioned and is ready for setup.</p>"
                // Credentials card
                + "<table role=\"presentation\" width=\"100%\" cellspacing=\"0\" cellpadding=\"0\" style=\"margin:0 0 18px;background:#F5F9FF;border:1px solid #DBEAFE;border-radius:10px;\">"
                + "<tr><td style=\"padding:14px 18px 8px;font-size:11px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#2563EB;\">Workspace Credentials</td></tr>"
                + "<tr><td style=\"padding:4px 18px;\"><span style=\"font-size:12.5px;color:#64748B;\">Organization:</span> <strong style=\"font-size:13.5px;color:#0F172A;\">" + escape(company) + "</strong></td></tr>"
                + "<tr><td style=\"padding:4px 18px;\"><span style=\"font-size:12.5px;color:#64748B;\">Portal URL:</span> <a href=\"" + PORTAL + "/login\" style=\"font-size:13.5px;font-weight:600;color:#2563EB;text-decoration:none;\">" + PORTAL + "/login</a></td></tr>"
                + "<tr><td style=\"padding:4px 18px 14px;\"><span style=\"font-size:12.5px;color:#64748B;\">Administrator Username:</span> <strong style=\"font-size:14px;color:#0F172A;\">" + escape(username) + "</strong></td></tr>"
                + "</table>"
                + BrandedEmailLayout.primaryButton(setupUrl, "Set your password")
                + "<p style=\"margin:0 0 18px;font-size:12.5px;color:#64748B;\">For your security, passwords are not emailed in plain text. This private setup link works once and expires in 24 hours — do not forward it.</p>"
                // Quick-start checklist
                + "<div style=\"margin:0 0 18px;padding:14px 18px;background:#F8FAFC;border:1px solid #E2E8F0;border-radius:10px;\">"
                + "<div style=\"font-size:12px;font-weight:700;color:#0F172A;margin-bottom:8px;\">Quick-start checklist</div>"
                + "<ol style=\"margin:0;padding-left:18px;font-size:13px;line-height:1.65;color:#334155;\">"
                + "<li>Activate your account using the button above and sign in at <a href=\"" + PORTAL + "/login\" style=\"color:#2563EB;text-decoration:none;font-weight:600;\">grecha.ai</a>.</li>"
                + "<li>Upload your company logo and verify office address &amp; working hours in Settings.</li>"
                + "<li>Add departments, shifts, and invite your team members.</li>"
                + "</ol></div>"
                // Privacy & Legal compliance notice
                + "<p style=\"margin:0;padding:12px 16px;background:#FFFFFF;border:1px solid #E2E8F0;border-left:3px solid #2563EB;border-radius:0 8px 8px 0;font-size:12.5px;line-height:1.55;color:#475569;\">"
                + "<strong>Privacy &amp; Legal:</strong> By activating and using your GrechaHR workspace, you acknowledge our "
                + "<a href=\"" + PORTAL + "/privacy-policy\" style=\"color:#2563EB;font-weight:600;text-decoration:none;\">Privacy Policy</a>"
                + legalTermsLink + ".</p>";
        return BrandedEmailLayout.wrap(branding, "Workspace Onboarding", inner, 620, effectiveTermsForFooter);
    }

    private static String escape(String value) {
        return HtmlUtils.htmlEscape(value == null ? "" : value);
    }

    private static String safeTerms(String value) {
        if (value == null || value.isBlank()) return "";
        try {
            URI uri = URI.create(value.trim());
            return "https".equalsIgnoreCase(uri.getScheme()) && uri.getHost() != null && uri.getUserInfo() == null
                    ? uri.toASCIIString() : "";
        } catch (IllegalArgumentException ex) {
            return "";
        }
    }
}
