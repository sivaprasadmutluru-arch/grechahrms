package com.example.demo.performance;

import com.example.demo.base.service.BrandedEmailLayout;
import com.fasterxml.jackson.databind.JsonNode;
import org.springframework.web.util.HtmlUtils;

import java.util.List;
import java.util.Map;
import java.time.Instant;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.Locale;

final class PerformanceDocuments {
    private PerformanceDocuments() {}

    static String jobDescriptionEmail(String company, String employee, String role, String department,
                                      JsonNode version, String note) {
        return jobDescriptionEmail(BrandedEmailLayout.simpleBranding(company), company, employee, role, department, version, note);
    }

    static String jobDescriptionEmail(BrandedEmailLayout.OrgBranding branding, String company, String employee,
                                      String role, String department, JsonNode version, String note) {
        JsonNode fields = version.path("fields");
        StringBuilder inner = new StringBuilder()
                .append("<div style='padding:18px 20px;background:#F5F9FF;border:1px solid #DBEAFE;border-radius:10px;margin-bottom:20px'>")
                .append("<p style='margin:0 0 6px;color:#2563EB;font-size:11px;font-weight:700;letter-spacing:0.1em;text-transform:uppercase'>POSITION DESCRIPTION</p>")
                .append("<h1 style='margin:0;font-size:22px;line-height:1.25;color:#0F172A'>").append(escape(role)).append("</h1>")
                .append("<p style='margin:6px 0 0;font-size:13.5px;color:#475569'>").append(escape(company)).append("</p></div>");
        if (!note.isBlank()) {
            inner.append("<p style='margin:0 0 20px;padding:12px 16px;background:#F8FAFC;border-left:3px solid #2563EB;border-radius:0 8px 8px 0;color:#334155;font-size:14px'>")
                    .append(escape(note)).append("</p>");
        }
        inner.append("<table role='presentation' style='width:100%;border-collapse:collapse;margin-bottom:22px;border-top:1px solid #E2E8F0;border-bottom:1px solid #E2E8F0'><tbody>");
        if (!employee.isBlank()) row(inner, "Employee", employee);
        if (!department.isBlank()) row(inner, "Department", department);
        if (fields.hasNonNull("documentText") && !fields.path("reportingTo").asText().isBlank())
            row(inner, "Reporting manager", fields.path("reportingTo").asText());
        row(inner, "Document version", "Version " + version.path("version").asText("1"));
        row(inner, "Published", publishedDate(version.path("at").asText("")));
        inner.append("</tbody></table>");
        Map<String, String> titles = Map.ofEntries(
                Map.entry("purpose", "Role purpose"), Map.entry("reportingTo", "Reporting relationship"),
                Map.entry("responsibleFor", "Key areas of ownership"), Map.entry("responsibilities", "Roles and responsibilities"),
                Map.entry("qualifications", "Qualifications and education"), Map.entry("experience", "Experience"),
                Map.entry("skills", "Skills and competencies"), Map.entry("workConditions", "Work conditions"),
                Map.entry("successMeasures", "Role outcomes and success measures"));
        if (!fields.path("documentText").asText().isBlank()) section(inner, "Job description", fields.path("documentText").asText());
        else for (String field : PerformanceWorkflow.JD_FIELDS)
            section(inner, titles.get(field), fields.path(field).asText());
        return BrandedEmailLayout.wrap(branding != null ? branding : BrandedEmailLayout.simpleBranding(company),
                "Position Description", inner.toString(), 720, null);
    }

    private static void row(StringBuilder html, String label, String value) {
        html.append("<tr><td style='width:155px;padding:8px 12px 8px 0;color:#64748B;font-size:12.5px;vertical-align:top'>")
                .append(escape(label)).append("</td><td style='padding:8px 0;color:#0F172A;font-size:13.5px;font-weight:600'>")
                .append(escape(value.isBlank() ? "—" : value)).append("</td></tr>");
    }

    private static void section(StringBuilder html, String title, String body) {
        html.append("<section style='margin-top:20px'><h2 style='margin:0 0 8px;font-size:14.5px;font-weight:700;color:#0F172A;border-bottom:1px solid #F1F5F9;padding-bottom:6px'>")
                .append(escape(title)).append("</h2>");
        List<String> lines = body.lines().map(String::strip).filter(line -> !line.isBlank()).toList();
        boolean list = lines.size() > 1 && lines.stream().allMatch(PerformanceDocuments::isListItem);
        if (list) {
            html.append("<ul style='margin:0;padding-left:20px;color:#3f4757;font-size:14px;line-height:1.7'>");
            for (String line : lines) html.append("<li style='padding:2px 0'>").append(escape(trimListMarker(line))).append("</li>");
            html.append("</ul>");
        } else {
            html.append("<p style='margin:0;color:#3f4757;font-size:14px;line-height:1.7;white-space:pre-wrap'>")
                    .append(escape(body.isBlank() ? "—" : body)).append("</p>");
        }
        html.append("</section>");
    }

    private static boolean isListItem(String line) { return line.matches("^(?:[-*•]|\\d+[.)])\\s+.+"); }
    private static String trimListMarker(String line) { return line.replaceFirst("^(?:[-*•]|\\d+[.)])\\s+", ""); }
    private static String publishedDate(String value) {
        try {
            return DateTimeFormatter.ofPattern("d MMM yyyy", Locale.ENGLISH)
                    .withZone(ZoneId.of("Asia/Dubai")).format(Instant.parse(value));
        } catch (RuntimeException exception) {
            return value;
        }
    }
    private static String escape(String value) { return HtmlUtils.htmlEscape(value == null ? "" : value); }
}
