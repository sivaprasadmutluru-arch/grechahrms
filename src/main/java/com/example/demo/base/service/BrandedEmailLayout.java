package com.example.demo.base.service;

import com.example.demo.base.entity.Company;
import com.example.demo.base.repository.CompanyRepository;
import com.example.demo.common.service.FileUploadService;
import org.springframework.core.io.ClassPathResource;
import org.springframework.web.util.HtmlUtils;

import java.net.URI;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Year;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/**
 * Shared executive HTML email shell for all GrechaHR outgoing emails.
 * Renders the organization's logo (embedded inline via CID so Gmail/Outlook/Apple Mail
 * display it without auth), Enterprise Blue accents, and a branded organization footer.
 */
public final class BrandedEmailLayout {

    public static final String LAYOUT_MARKER = "data-grecha-email-layout";
    public static final String LOGO_CID = "orgLogo";
    public static final String PORTAL_URL = "https://grecha.ai";
    public static final String PLATFORM_ADDRESS = "Ontario Tower, Business Bay, P.O. Box 31436, Dubai, United Arab Emirates";
    public static final String PLATFORM_CONTACT = "+971 50 161 9355 · info@thegreaterchange.com";
    public static final String PLATFORM_WEBSITE = "https://thegreaterchange.com";

    public record OrgBranding(
            String orgName,
            String contactLine,
            String websiteUrl,
            byte[] logoBytes,
            String logoMimeType
    ) {
        public boolean hasInlineLogo() {
            return logoBytes != null && logoBytes.length > 0 && logoMimeType != null && !logoMimeType.isBlank();
        }
    }

    private BrandedEmailLayout() {}

    public static boolean isAlreadyWrapped(String html) {
        return html != null && html.contains(LAYOUT_MARKER);
    }

    public static OrgBranding resolveBranding(Company company,
                                              CompanyRepository companyRepository,
                                              FileUploadService fileUploadService) {
        String orgName = (company != null && present(company.getName())) ? company.getName().trim() : "GrechaHR";

        List<String> addressParts = new ArrayList<>();
        List<String> contactParts = new ArrayList<>();
        if (company != null) {
            String rawAddr = present(company.getAddress()) ? company.getAddress().trim() : "";
            String lowerAddr = rawAddr.toLowerCase(Locale.ROOT);
            if (!rawAddr.isEmpty()) addressParts.add(rawAddr);
            if (present(company.getCity()) && !lowerAddr.contains(company.getCity().trim().toLowerCase(Locale.ROOT))) {
                addressParts.add(company.getCity().trim());
            }
            if (present(company.getState()) && !lowerAddr.contains(company.getState().trim().toLowerCase(Locale.ROOT))) {
                addressParts.add(company.getState().trim());
            }
            if (present(company.getZip()) && !lowerAddr.contains(company.getZip().trim().toLowerCase(Locale.ROOT))) {
                addressParts.add(company.getZip().trim());
            }
            if (present(company.getCountry()) && !lowerAddr.contains(company.getCountry().trim().toLowerCase(Locale.ROOT))) {
                addressParts.add(company.getCountry().trim());
            }
            String fullAddress = String.join(", ", addressParts);
            if (!fullAddress.isBlank()) contactParts.add(fullAddress);
            if (present(company.getPhone())) contactParts.add(company.getPhone().trim());
            if (present(company.getEmail())) contactParts.add(company.getEmail().trim());
        }
        String contactLine = String.join(" · ", contactParts);
        if (contactLine.isBlank()) {
            contactLine = PLATFORM_ADDRESS + " · " + PLATFORM_CONTACT;
        }
        String websiteUrl = company != null ? safeHttpsUrl(company.getWebsite()) : "";
        if (websiteUrl.isBlank() && ("GrechaHR".equalsIgnoreCase(orgName) || orgName.toLowerCase(Locale.ROOT).contains("greater change"))) {
            websiteUrl = PLATFORM_WEBSITE;
        }

        LogoAsset logo = resolveLogo(company, companyRepository, fileUploadService);
        return new OrgBranding(orgName, contactLine, websiteUrl, logo.bytes(), logo.mimeType());
    }

    public static OrgBranding simpleBranding(String orgName) {
        String safeName = present(orgName) ? orgName.trim() : "GrechaHR";
        LogoAsset fallback = loadClasspathFallbackLogo();
        String defaultContact = PLATFORM_ADDRESS + " · " + PLATFORM_CONTACT;
        String defaultSite = ("GrechaHR".equalsIgnoreCase(safeName) || safeName.toLowerCase(Locale.ROOT).contains("greater change"))
                ? PLATFORM_WEBSITE : "";
        return new OrgBranding(safeName, defaultContact, defaultSite, fallback.bytes(), fallback.mimeType());
    }

    public static String wrap(OrgBranding branding, String categoryLabel, String innerHtml) {
        return wrap(branding, categoryLabel, innerHtml, 620, null);
    }

    public static String wrap(OrgBranding branding,
                              String categoryLabel,
                              String innerHtml,
                              int maxWidthPx,
                              String customTermsUrl) {
        OrgBranding effective = branding != null ? branding : simpleBranding("GrechaHR");
        String orgNameEsc = escape(effective.orgName());
        String categoryEsc = escape(present(categoryLabel) ? categoryLabel.trim().toUpperCase(Locale.ENGLISH) : "HR PORTAL");
        String body = innerHtml != null ? innerHtml : "";

        String logoCell = effective.hasInlineLogo()
                ? "<td width=\"52\" valign=\"middle\" style=\"padding-right:14px;\">"
                  + "<div style=\"width:44px;height:44px;border-radius:10px;border:1px solid #E2E8F0;background:#FFFFFF;text-align:center;line-height:44px;overflow:hidden;\">"
                  + "<img src=\"cid:" + LOGO_CID + "\" alt=\"" + orgNameEsc + " logo\" width=\"38\" height=\"38\" "
                  + "style=\"display:inline-block;vertical-align:middle;max-width:38px;max-height:38px;width:auto;height:auto;border:0;\" />"
                  + "</div></td>"
                : "";

        String footerLogoCell = effective.hasInlineLogo()
                ? "<td width=\"48\" valign=\"top\" style=\"padding-right:12px;\">"
                  + "<div style=\"width:38px;height:38px;border-radius:9px;border:1px solid #BAE6FD;background:#FFFFFF;text-align:center;line-height:38px;overflow:hidden;\">"
                  + "<img src=\"cid:" + LOGO_CID + "\" alt=\"" + orgNameEsc + " logo\" width=\"32\" height=\"32\" "
                  + "style=\"display:inline-block;vertical-align:middle;max-width:32px;max-height:32px;width:auto;height:auto;border:0;\" />"
                  + "</div></td>"
                : "";

        // Split address from phone/email so the address stays cleanly aligned on its own line
        String addressHtml = "";
        String phoneEmailHtml = "";
        if (present(effective.contactLine())) {
            String[] segments = effective.contactLine().split("\\s*·\\s*");
            List<String> addrSegs = new ArrayList<>();
            List<String> commSegs = new ArrayList<>();
            for (String seg : segments) {
                String trimmed = seg.trim();
                if (trimmed.isEmpty()) continue;
                if (trimmed.contains("@") || trimmed.startsWith("+") || trimmed.matches("^[0-9()\\s-]{7,}$")) {
                    if (trimmed.contains("@")) {
                        commSegs.add("<a href=\"mailto:" + escape(trimmed) + "\" style=\"color:#0369A1;text-decoration:none;font-weight:500;\">" + escape(trimmed) + "</a>");
                    } else {
                        String telHref = trimmed.replaceAll("[^+0-9]", "");
                        commSegs.add("<a href=\"tel:" + escape(telHref) + "\" style=\"color:#0369A1;text-decoration:none;font-weight:500;\">" + escape(trimmed) + "</a>");
                    }
                } else {
                    addrSegs.add(escape(trimmed));
                }
            }
            if (!addrSegs.isEmpty()) {
                addressHtml = "<p style=\"margin:4px 0 0;font-size:12px;line-height:1.5;color:#1E3A5F;\">"
                        + String.join(" &middot; ", addrSegs) + "</p>";
            }
            if (!commSegs.isEmpty()) {
                phoneEmailHtml = "<p style=\"margin:3px 0 0;font-size:12px;line-height:1.5;color:#0369A1;\">"
                        + String.join(" &nbsp;&middot;&nbsp; ", commSegs) + "</p>";
            }
        }

        StringBuilder footerLinks = new StringBuilder();
        if (present(effective.websiteUrl())) {
            String displaySite = effective.websiteUrl().replaceFirst("^https?://", "").replaceFirst("/$", "");
            footerLinks.append("<a href=\"").append(escape(effective.websiteUrl()))
                    .append("\" style=\"color:#0369A1;text-decoration:none;font-weight:600;\">")
                    .append(escape(displaySite)).append("</a> &nbsp;&middot;&nbsp; ");
        }
        footerLinks.append("<a href=\"").append(PORTAL_URL).append("/login\" style=\"color:#0369A1;text-decoration:none;font-weight:600;\">Sign in</a>")
                .append(" &nbsp;&middot;&nbsp; ")
                .append("<a href=\"").append(PORTAL_URL).append("/privacy-policy\" style=\"color:#0369A1;text-decoration:none;\">Privacy Policy</a>");

        String safeTerms = safeHttpsUrl(customTermsUrl);
        if (!safeTerms.isEmpty()) {
            footerLinks.append(" &nbsp;&middot;&nbsp; ")
                    .append("<a href=\"").append(escape(safeTerms))
                    .append("\" style=\"color:#0369A1;text-decoration:none;\">Terms and Conditions</a>");
        } else if (customTermsUrl == null) {
            footerLinks.append(" &nbsp;&middot;&nbsp; ")
                    .append("<a href=\"").append(PORTAL_URL)
                    .append("/terms-of-service\" style=\"color:#0369A1;text-decoration:none;\">Terms of Service</a>");
        }

        String copyrightLine = "&copy; " + Year.now().getValue() + " " + orgNameEsc
                + ("GrechaHR".equalsIgnoreCase(effective.orgName()) ? "" : " &middot; Powered by GrechaHR");

        return "<!doctype html>"
                + "<html lang=\"en\" " + LAYOUT_MARKER + "=\"v2\">"
                + "<head><meta charset=\"UTF-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1.0\"></head>"
                + "<body style=\"margin:0;padding:0;background-color:#F1F5F9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#334155;-webkit-font-smoothing:antialiased;\">"
                + "<table role=\"presentation\" width=\"100%\" cellspacing=\"0\" cellpadding=\"0\" border=\"0\" style=\"background-color:#F1F5F9;\">"
                + "<tr><td align=\"center\" style=\"padding:28px 14px;\">"
                + "<table role=\"presentation\" width=\"100%\" cellspacing=\"0\" cellpadding=\"0\" border=\"0\" "
                + "style=\"max-width:" + maxWidthPx + "px;background-color:#FFFFFF;border:1px solid #E2E8F0;border-radius:14px;overflow:hidden;box-shadow:0 2px 10px rgba(15,23,42,0.05);\">"
                // Enterprise Blue top accent bar
                + "<tr><td style=\"height:4px;background-color:#2563EB;font-size:0;line-height:0;\">&nbsp;</td></tr>"
                // Organization Header with inline logo
                + "<tr><td style=\"padding:22px 30px 18px;background-color:#FFFFFF;border-bottom:1px solid #E2E8F0;\">"
                + "<table role=\"presentation\" width=\"100%\" cellspacing=\"0\" cellpadding=\"0\" border=\"0\"><tr>"
                + logoCell
                + "<td valign=\"middle\">"
                + "<div style=\"font-size:17px;font-weight:700;line-height:1.25;color:#0F172A;letter-spacing:-0.01em;\">" + orgNameEsc + "</div>"
                + "<div style=\"margin-top:3px;font-size:10.5px;font-weight:700;letter-spacing:0.1em;color:#2563EB;text-transform:uppercase;\">" + categoryEsc + "</div>"
                + "</td></tr></table>"
                + "</td></tr>"
                // Main Content Body
                + "<tr><td style=\"padding:28px 30px;font-size:14.5px;line-height:1.65;color:#334155;\">"
                + body
                + "</td></tr>"
                // Sky-Blue Branded Organization Footer with Logo & Clean Address Alignment
                + "<tr><td style=\"padding:22px 30px;background-color:#E0F2FE;border-top:2px solid #7DD3FC;border-radius:0 0 14px 14px;\">"
                + "<table role=\"presentation\" width=\"100%\" cellspacing=\"0\" cellpadding=\"0\" border=\"0\"><tr>"
                + footerLogoCell
                + "<td valign=\"top\">"
                + "<p style=\"margin:0;font-size:14px;font-weight:700;line-height:1.3;color:#0F172A;\">" + orgNameEsc + "</p>"
                + addressHtml
                + phoneEmailHtml
                + "</td></tr></table>"
                + "<div style=\"margin-top:14px;padding-top:12px;border-top:1px solid #BAE6FD;\">"
                + "<p style=\"margin:0;font-size:12px;line-height:1.6;color:#0369A1;\">" + footerLinks + "</p>"
                + "<p style=\"margin:6px 0 0;font-size:11.5px;color:#475569;\">" + copyrightLine + "</p>"
                + "</div>"
                + "</td></tr>"
                + "</table>"
                + "</td></tr></table>"
                + "</body></html>";
    }

    public static String primaryButton(String url, String label) {
        return "<table role=\"presentation\" cellspacing=\"0\" cellpadding=\"0\" border=\"0\" style=\"margin:20px 0;\">"
                + "<tr><td style=\"border-radius:8px;background-color:#2563EB;\">"
                + "<a href=\"" + escape(url) + "\" target=\"_blank\" "
                + "style=\"display:inline-block;padding:12px 24px;font-size:14px;font-weight:600;color:#FFFFFF;text-decoration:none;border-radius:8px;\">"
                + escape(label) + "</a></td></tr></table>";
    }

    public static String safeHttpsUrl(String value) {
        if (value == null || value.isBlank()) return "";
        String trimmed = value.trim();
        if (!trimmed.contains("://") && trimmed.matches("^[a-zA-Z0-9.-]+\\.[a-zA-Z]{2,}(/.*)?$")) {
            trimmed = "https://" + trimmed;
        }
        try {
            URI uri = URI.create(trimmed);
            return "https".equalsIgnoreCase(uri.getScheme()) && uri.getHost() != null && uri.getUserInfo() == null
                    ? uri.toASCIIString() : "";
        } catch (IllegalArgumentException ex) {
            return "";
        }
    }

    private record LogoAsset(byte[] bytes, String mimeType) {}

    private static LogoAsset resolveLogo(Company company,
                                         CompanyRepository companyRepository,
                                         FileUploadService fileUploadService) {
        if (company != null && fileUploadService != null) {
            LogoAsset own = readRasterLogo(company.getLogoPath(), fileUploadService);
            if (own.bytes() != null) return own;

            if (company.getParentCompanyId() != null && companyRepository != null) {
                try {
                    Company parent = companyRepository.findByIdPublic(company.getParentCompanyId()).orElse(null);
                    if (parent != null) {
                        LogoAsset parentLogo = readRasterLogo(parent.getLogoPath(), fileUploadService);
                        if (parentLogo.bytes() != null) return parentLogo;
                    }
                } catch (Exception ignored) {
                    // Fall through to default logo
                }
            }
        }
        return loadClasspathFallbackLogo();
    }

    private static LogoAsset readRasterLogo(String logoPath, FileUploadService fileUploadService) {
        if (!present(logoPath)) return new LogoAsset(null, null);
        String mime = rasterMimeFor(logoPath);
        if (mime == null) return new LogoAsset(null, null);
        try {
            Path resolved = fileUploadService.resolve(logoPath.trim());
            if (Files.isRegularFile(resolved)) {
                byte[] bytes = Files.readAllBytes(resolved);
                if (bytes.length > 0 && bytes.length <= 2 * 1024 * 1024) {
                    return new LogoAsset(bytes, mime);
                }
            }
        } catch (Exception ignored) {
            // Fall through to fallback
        }
        return new LogoAsset(null, null);
    }

    private static LogoAsset loadClasspathFallbackLogo() {
        for (String resourcePath : List.of("static/pwa-192.png", "static/grecha-favicon.png")) {
            try {
                ClassPathResource res = new ClassPathResource(resourcePath);
                if (res.exists()) {
                    try (var in = res.getInputStream()) {
                        byte[] bytes = in.readAllBytes();
                        if (bytes.length > 0) return new LogoAsset(bytes, "image/png");
                    }
                }
            } catch (Exception ignored) {
                // Try next fallback
            }
        }
        return new LogoAsset(null, null);
    }

    private static String rasterMimeFor(String path) {
        String lower = path.toLowerCase(Locale.ROOT);
        if (lower.endsWith(".png")) return "image/png";
        if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
        if (lower.endsWith(".gif")) return "image/gif";
        if (lower.endsWith(".webp")) return "image/webp";
        return null;
    }

    private static String joinNonBlank(String delimiter, String... values) {
        List<String> parts = new ArrayList<>();
        for (String v : values) {
            if (present(v)) parts.add(v.trim());
        }
        return String.join(delimiter, parts);
    }

    private static boolean present(String value) {
        return value != null && !value.isBlank();
    }

    private static String escape(String value) {
        return HtmlUtils.htmlEscape(value == null ? "" : value);
    }
}
