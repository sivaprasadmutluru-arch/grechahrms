package com.example.demo.performance;

import com.example.demo.base.service.BrandedEmailLayout;
import com.fasterxml.jackson.databind.JsonNode;
import com.lowagie.text.Chunk;
import com.lowagie.text.Document;
import com.lowagie.text.DocumentException;
import com.lowagie.text.Element;
import com.lowagie.text.Font;
import com.lowagie.text.FontFactory;
import com.lowagie.text.Image;
import com.lowagie.text.PageSize;
import com.lowagie.text.Paragraph;
import com.lowagie.text.Phrase;
import com.lowagie.text.Rectangle;
import com.lowagie.text.pdf.ColumnText;
import com.lowagie.text.pdf.PdfContentByte;
import com.lowagie.text.pdf.PdfPCell;
import com.lowagie.text.pdf.PdfPTable;
import com.lowagie.text.pdf.PdfPageEventHelper;
import com.lowagie.text.pdf.PdfWriter;

import java.awt.Color;
import java.io.ByteArrayOutputStream;
import java.time.Instant;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * Generates executive-ready branded PDF documents for Employee JD & KPIs and Master JDs.
 * Uses only permission-filtered JSON records passed from PerformanceService.
 */
final class PerformancePdfExport {

    private static final Color NAVY = new Color(15, 23, 42);           // #0F172A
    private static final Color BRAND_BLUE = new Color(37, 99, 235);    // #2563EB
    private static final Color HEADER_BLUE = new Color(30, 58, 138);   // #1E3A8A
    private static final Color ICE_BG = new Color(245, 249, 255);      // #F5F9FF
    private static final Color ICE_BORDER = new Color(219, 234, 254);  // #DBEAFE
    private static final Color ZEBRA_BG = new Color(248, 250, 252);    // #F8FAFC
    private static final Color BORDER_GRAY = new Color(226, 232, 240); // #E2E8F0
    private static final Color SLATE_BODY = new Color(51, 65, 85);     // #334155
    private static final Color SLATE_MUTED = new Color(100, 116, 139); // #64748B

    private static final Color GREEN_BG = new Color(236, 253, 245);
    private static final Color GREEN_TEXT = new Color(6, 95, 70);
    private static final Color AMBER_BG = new Color(255, 251, 235);
    private static final Color AMBER_TEXT = new Color(180, 83, 9);
    private static final Color ROSE_BG = new Color(255, 241, 242);
    private static final Color ROSE_TEXT = new Color(190, 18, 60);

    private static final Font F_ORG_NAME = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 14f, NAVY);
    private static final Font F_ORG_META = FontFactory.getFont(FontFactory.HELVETICA, 8f, SLATE_MUTED);
    private static final Font F_CATEGORY = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 8.5f, BRAND_BLUE);
    private static final Font F_DOC_TITLE = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 15f, NAVY);
    private static final Font F_DOC_SUB = FontFactory.getFont(FontFactory.HELVETICA, 8.5f, SLATE_MUTED);

    private static final Font F_SECTION = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 11.5f, NAVY);
    private static final Font F_SECTION_META = FontFactory.getFont(FontFactory.HELVETICA, 8.5f, SLATE_MUTED);
    private static final Font F_SUBHEAD = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 9.5f, HEADER_BLUE);
    private static final Font F_LABEL = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 8f, SLATE_MUTED);
    private static final Font F_VALUE = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 9.5f, NAVY);
    private static final Font F_BODY = FontFactory.getFont(FontFactory.HELVETICA, 9.2f, SLATE_BODY);
    private static final Font F_BODY_BOLD = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 9.2f, NAVY);
    private static final Font F_SMALL = FontFactory.getFont(FontFactory.HELVETICA, 8.2f, SLATE_MUTED);
    private static final Font F_SMALL_ITALIC = FontFactory.getFont(FontFactory.HELVETICA_OBLIQUE, 8f, AMBER_TEXT);
    private static final Font F_TH = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 8.5f, Color.WHITE);
    private static final Font F_FOOTER = FontFactory.getFont(FontFactory.HELVETICA, 7.8f, SLATE_MUTED);

    private static final DateTimeFormatter DISPLAY_DATE = DateTimeFormatter.ofPattern("d MMM yyyy", Locale.ENGLISH);

    private static final Map<String, String> JD_TITLES = new LinkedHashMap<>();
    static {
        JD_TITLES.put("purpose", "Role Purpose");
        JD_TITLES.put("reportingTo", "Reporting Relationship");
        JD_TITLES.put("responsibleFor", "Key Areas of Ownership");
        JD_TITLES.put("responsibilities", "Roles & Responsibilities");
        JD_TITLES.put("qualifications", "Qualifications & Education");
        JD_TITLES.put("experience", "Experience");
        JD_TITLES.put("skills", "Skills & Competencies");
        JD_TITLES.put("workConditions", "Work Conditions");
        JD_TITLES.put("successMeasures", "Role Outcomes & Success Measures");
    }

    private PerformancePdfExport() {}

    static byte[] employeePerformancePdf(JsonNode record, BrandedEmailLayout.OrgBranding branding) {
        BrandedEmailLayout.OrgBranding effective = resolveEffectiveBranding(branding, record.path("company").asText(""));
        ByteArrayOutputStream baos = new ByteArrayOutputStream();
        Document doc = new Document(PageSize.A4, 36, 36, 44, 48);
        try {
            PdfWriter writer = PdfWriter.getInstance(doc, baos);
            writer.setPageEvent(new BrandedPageChrome(effective));
            doc.open();

            JsonNode period = record.path("settings");
            String cycleRange = formatDate(period.path("start").asText("")) + " – " + formatDate(period.path("end").asText(""));
            addBrandedHeader(doc, effective, "PERFORMANCE RECORD", "Job Description & KPIs", "Cycle: " + cycleRange);

            JsonNode latestJd = PerformanceWorkflow.latest(record.path("jd"));
            JsonNode cycle = record.path("cycle");
            JsonNode approvedKpis = PerformanceWorkflow.latest(cycle.path("approved"));
            boolean hasApprovedKpis = !approvedKpis.isMissingNode();
            JsonNode kpiPlan = hasApprovedKpis ? approvedKpis : cycle.path("draft");
            boolean hasKpis = kpiPlan.path("items").isArray() && !kpiPlan.path("items").isEmpty();

            String jdStatusLabel = !latestJd.isMissingNode()
                    ? "Published (v" + latestJd.path("version").asText("1") + ")"
                    : (record.path("jd").has("draft") ? "Draft (not published)" : "Not assigned");
            String kpiStatusLabel = hasApprovedKpis
                    ? (approvedKpis.has("acknowledgement") ? "Acknowledged (v" + approvedKpis.path("version").asText("1") + ")"
                    : "Approved (v" + approvedKpis.path("version").asText("1") + ")")
                    : friendlyStatus(cycle.path("status").asText("NOT_ASSIGNED"));

            // Employee & Cycle Summary Card
            addMetadataGrid(doc, new String[][]{
                    {"Employee", clean(record.path("name").asText("—")), "Employee ID", clean(record.path("employeeCode").asText("—"))},
                    {"Job Position", clean(record.path("designation").asText("—")), "Department", clean(record.path("department").asText("—"))},
                    {"Reporting Manager", clean(record.path("manager").asText("Unassigned")), "Review Cycle", cycleRange},
                    {"JD Status", jdStatusLabel, "KPI Status", kpiStatusLabel}
            });

            // Section 1: Job Description
            String jdMeta = !latestJd.isMissingNode()
                    ? "Version " + latestJd.path("version").asText("1") + " · Updated " + formatDate(latestJd.path("at").asText(""))
                    : "";
            addSectionHeading(doc, "1. Job Description", jdMeta);

            if (!latestJd.isMissingNode()) {
                addJdBody(doc, latestJd.path("fields"));
            } else {
                addMutedNotice(doc, "No published job description is available for this employee yet.");
            }

            // Section 2: Key Performance Indicators
            String kpiMeta = hasApprovedKpis
                    ? "Approved Version " + approvedKpis.path("version").asText("1")
                    + (approvedKpis.path("custom").asBoolean() ? " · Custom weights" : " · Equal weights")
                    : (hasKpis ? "Draft KPI Plan (not yet approved)" : "");
            addSectionHeading(doc, "2. Key Performance Indicators (KPIs)", kpiMeta);

            if (hasKpis) {
                addKpiTable(doc, kpiPlan, cycle, period, hasApprovedKpis);
                if (hasApprovedKpis && approvedKpis.has("acknowledgement")) {
                    String ackDate = formatDate(approvedKpis.path("acknowledgement").path("at").asText(""));
                    String ackComment = clean(approvedKpis.path("acknowledgement").path("comment").asText(""));
                    String msg = "Employee acknowledged these KPIs on " + ackDate
                            + (ackComment.isBlank() ? "." : " — \"" + ackComment + "\"");
                    addStatusBanner(doc, msg, GREEN_BG, GREEN_TEXT);
                }
            } else {
                addMutedNotice(doc, "No KPIs are available for this performance cycle yet.");
            }

            // Section 3: Performance Review (if visible in permission-filtered record)
            JsonNode review = cycle.path("review");
            if (review.isObject() && review.hasNonNull("status") && !review.path("status").asText().isBlank()) {
                addReviewSection(doc, review, period);
            }

            // Sign-off Block
            addSignOffBlock(doc, clean(record.path("name").asText("")), clean(record.path("manager").asText("")));

            doc.close();
            return baos.toByteArray();
        } catch (DocumentException ex) {
            throw new IllegalStateException("Could not generate performance PDF: " + ex.getMessage(), ex);
        }
    }

    static byte[] masterJdPdf(JsonNode masterDoc, BrandedEmailLayout.OrgBranding branding) {
        BrandedEmailLayout.OrgBranding effective = resolveEffectiveBranding(branding, masterDoc.path("company").asText(""));
        ByteArrayOutputStream baos = new ByteArrayOutputStream();
        Document doc = new Document(PageSize.A4, 36, 36, 44, 48);
        try {
            PdfWriter writer = PdfWriter.getInstance(doc, baos);
            writer.setPageEvent(new BrandedPageChrome(effective));
            doc.open();

            String roleName = clean(masterDoc.path("roleName").asText("Job Description"));
            String department = clean(masterDoc.path("department").asText("—"));
            boolean isDraft = masterDoc.path("draft").asBoolean(false);
            String versionText = isDraft ? "Draft (not published)" : "Version " + masterDoc.path("version").asText("1");
            String publishedAt = isDraft ? "Unpublished" : formatDate(masterDoc.path("publishedAt").asText(""));

            addBrandedHeader(doc, effective, "MASTER JOB DESCRIPTION", roleName,
                    (department.isBlank() || "—".equals(department)) ? versionText : department + " · " + versionText);

            JsonNode fields = masterDoc.path("fields");
            String reportingTo = clean(fields.path("reportingTo").asText("—"));

            addMetadataGrid(doc, new String[][]{
                    {"Job Position", roleName, "Department", department},
                    {"Reporting To", reportingTo.isBlank() ? "—" : reportingTo, "Status", isDraft ? "Draft" : "Ready to use"},
                    {"Document Version", versionText, "Last Updated", publishedAt}
            });

            addSectionHeading(doc, "Position Description", "");
            addJdBody(doc, fields);

            doc.close();
            return baos.toByteArray();
        } catch (DocumentException ex) {
            throw new IllegalStateException("Could not generate master JD PDF: " + ex.getMessage(), ex);
        }
    }

    private static void addBrandedHeader(Document doc,
                                         BrandedEmailLayout.OrgBranding branding,
                                         String categoryLabel,
                                         String docTitle,
                                         String docSubtitle) throws DocumentException {
        Image logoImg = tryLoadPdfImage(branding);
        PdfPTable header = logoImg != null ? new PdfPTable(3) : new PdfPTable(2);
        header.setWidthPercentage(100);
        header.setWidths(logoImg != null ? new float[]{0.32f, 1.18f, 1.1f} : new float[]{1.25f, 1f});
        header.setSpacingAfter(8f);

        if (logoImg != null) {
            PdfPCell imgCell = new PdfPCell();
            imgCell.setBorder(Rectangle.NO_BORDER);
            imgCell.setPadding(0);
            imgCell.setPaddingRight(8f);
            imgCell.setVerticalAlignment(Element.ALIGN_MIDDLE);
            logoImg.setAlignment(Image.ALIGN_LEFT);
            imgCell.addElement(logoImg);
            header.addCell(imgCell);
        }

        // Org Name + Contact
        PdfPCell leftCell = new PdfPCell();
        leftCell.setBorder(Rectangle.NO_BORDER);
        leftCell.setPadding(0);
        leftCell.setVerticalAlignment(Element.ALIGN_MIDDLE);
        leftCell.addElement(new Paragraph(clean(branding.orgName()), F_ORG_NAME));
        if (branding.contactLine() != null && !branding.contactLine().isBlank()) {
            Paragraph contactP = new Paragraph(clean(branding.contactLine()), F_ORG_META);
            contactP.setSpacingBefore(2f);
            leftCell.addElement(contactP);
        }
        if (branding.websiteUrl() != null && !branding.websiteUrl().isBlank()) {
            String cleanSite = branding.websiteUrl().replaceFirst("^https?://", "").replaceFirst("/$", "");
            Paragraph siteP = new Paragraph(clean(cleanSite), F_ORG_META);
            siteP.setSpacingBefore(1f);
            leftCell.addElement(siteP);
        }
        header.addCell(leftCell);

        // Right: Category + Title + Subtitle
        PdfPCell rightCell = new PdfPCell();
        rightCell.setBorder(Rectangle.NO_BORDER);
        rightCell.setPadding(0);
        rightCell.setHorizontalAlignment(Element.ALIGN_RIGHT);
        rightCell.setVerticalAlignment(Element.ALIGN_MIDDLE);

        Paragraph catP = new Paragraph(clean(categoryLabel), F_CATEGORY);
        catP.setAlignment(Element.ALIGN_RIGHT);
        rightCell.addElement(catP);

        Paragraph titleP = new Paragraph(clean(docTitle), F_DOC_TITLE);
        titleP.setAlignment(Element.ALIGN_RIGHT);
        titleP.setSpacingBefore(2f);
        rightCell.addElement(titleP);

        if (docSubtitle != null && !docSubtitle.isBlank()) {
            Paragraph subP = new Paragraph(clean(docSubtitle), F_DOC_SUB);
            subP.setAlignment(Element.ALIGN_RIGHT);
            subP.setSpacingBefore(2f);
            rightCell.addElement(subP);
        }
        header.addCell(rightCell);
        doc.add(header);

        // Divider rule
        PdfPTable rule = new PdfPTable(1);
        rule.setWidthPercentage(100);
        rule.setSpacingAfter(12f);
        PdfPCell ruleCell = new PdfPCell(new Phrase(""));
        ruleCell.setBorder(Rectangle.BOTTOM);
        ruleCell.setBorderColorBottom(ICE_BORDER);
        ruleCell.setBorderWidthBottom(1.5f);
        ruleCell.setFixedHeight(2f);
        ruleCell.setPadding(0);
        rule.addCell(ruleCell);
        doc.add(rule);
    }

    private static void addMetadataGrid(Document doc, String[][] rows) throws DocumentException {
        PdfPTable table = new PdfPTable(4);
        table.setWidthPercentage(100);
        table.setWidths(new float[]{0.85f, 1.45f, 0.85f, 1.45f});
        table.setSpacingAfter(14f);

        for (String[] pair : rows) {
            for (int i = 0; i < 4; i += 2) {
                PdfPCell lbl = new PdfPCell(new Phrase(clean(pair[i]), F_LABEL));
                lbl.setBackgroundColor(ICE_BG);
                lbl.setBorderColor(ICE_BORDER);
                lbl.setBorderWidth(0.5f);
                lbl.setPadding(6f);
                lbl.setVerticalAlignment(Element.ALIGN_MIDDLE);
                table.addCell(lbl);

                String val = pair[i + 1] == null || pair[i + 1].isBlank() ? "—" : pair[i + 1];
                PdfPCell valCell = new PdfPCell(new Phrase(clean(val), F_VALUE));
                valCell.setBackgroundColor(Color.WHITE);
                valCell.setBorderColor(ICE_BORDER);
                valCell.setBorderWidth(0.5f);
                valCell.setPadding(6f);
                valCell.setVerticalAlignment(Element.ALIGN_MIDDLE);
                table.addCell(valCell);
            }
        }
        doc.add(table);
    }

    private static void addSectionHeading(Document doc, String title, String meta) throws DocumentException {
        PdfPTable bar = new PdfPTable(2);
        bar.setWidthPercentage(100);
        bar.setWidths(new float[]{1.4f, 1f});
        bar.setSpacingBefore(6f);
        bar.setSpacingAfter(8f);
        bar.setKeepTogether(true);

        PdfPCell left = new PdfPCell(new Phrase(clean(title), F_SECTION));
        left.setBorder(Rectangle.LEFT | Rectangle.BOTTOM);
        left.setBorderColorLeft(BRAND_BLUE);
        left.setBorderWidthLeft(3f);
        left.setBorderColorBottom(BORDER_GRAY);
        left.setBorderWidthBottom(0.6f);
        left.setPaddingLeft(8f);
        left.setPaddingTop(4f);
        left.setPaddingBottom(5f);
        left.setVerticalAlignment(Element.ALIGN_MIDDLE);
        bar.addCell(left);

        PdfPCell right = new PdfPCell(new Phrase(clean(meta), F_SECTION_META));
        right.setBorder(Rectangle.BOTTOM);
        right.setBorderColorBottom(BORDER_GRAY);
        right.setBorderWidthBottom(0.6f);
        right.setHorizontalAlignment(Element.ALIGN_RIGHT);
        right.setVerticalAlignment(Element.ALIGN_MIDDLE);
        right.setPaddingBottom(5f);
        bar.addCell(right);

        doc.add(bar);
    }

    private static void addJdBody(Document doc, JsonNode fields) throws DocumentException {
        String documentText = fields.path("documentText").asText("").strip();
        if (!documentText.isBlank()) {
            String reportingTo = fields.path("reportingTo").asText("").strip();
            if (!reportingTo.isBlank()) {
                addJdSection(doc, "Reporting Relationship", reportingTo);
            }
            addJdSection(doc, "Role Description", documentText);
            return;
        }
        boolean anyRendered = false;
        for (String key : PerformanceWorkflow.JD_FIELDS) {
            String value = fields.path(key).asText("").strip();
            if (value.isBlank()) continue;
            anyRendered = true;
            addJdSection(doc, JD_TITLES.getOrDefault(key, key), value);
        }
        if (!anyRendered) {
            addMutedNotice(doc, "No job description content has been entered yet.");
        }
    }

    private static void addJdSection(Document doc, String heading, String body) throws DocumentException {
        Paragraph titleP = new Paragraph(clean(heading), F_SUBHEAD);
        titleP.setSpacingBefore(5f);
        titleP.setSpacingAfter(3f);
        titleP.setKeepTogether(true);
        doc.add(titleP);

        List<String> lines = body.lines().map(String::strip).filter(s -> !s.isBlank()).toList();
        boolean isList = lines.size() > 1 && lines.stream().allMatch(PerformancePdfExport::isListItem);
        if (isList) {
            for (String line : lines) {
                Paragraph itemP = new Paragraph();
                itemP.setIndentationLeft(12f);
                itemP.setFirstLineIndent(-8f);
                itemP.setLeading(13.5f);
                itemP.setSpacingAfter(2.5f);
                itemP.add(new Chunk("•  ", F_SUBHEAD));
                itemP.add(new Chunk(clean(trimListMarker(line)), F_BODY));
                doc.add(itemP);
            }
        } else {
            for (String para : body.split("\\r?\\n")) {
                String trimmed = para.strip();
                if (trimmed.isEmpty()) continue;
                Paragraph p;
                if (isListItem(trimmed)) {
                    p = new Paragraph();
                    p.setIndentationLeft(12f);
                    p.setFirstLineIndent(-8f);
                    p.add(new Chunk("•  ", F_SUBHEAD));
                    p.add(new Chunk(clean(trimListMarker(trimmed)), F_BODY));
                } else {
                    p = new Paragraph(clean(trimmed), F_BODY);
                }
                p.setLeading(13.5f);
                p.setSpacingAfter(3f);
                doc.add(p);
            }
        }
    }

    private static void addKpiTable(Document doc,
                                    JsonNode plan,
                                    JsonNode cycle,
                                    JsonNode period,
                                    boolean isApproved) throws DocumentException {
        boolean weighted = plan.path("custom").asBoolean(false);
        int planVersion = plan.path("version").asInt(-1);
        JsonNode progressLog = cycle.path("progress");

        PdfPTable table = weighted ? new PdfPTable(5) : new PdfPTable(4);
        table.setWidthPercentage(100);
        table.setWidths(weighted ? new float[]{0.35f, 2.55f, 1.15f, 0.55f, 1.4f} : new float[]{0.35f, 2.75f, 1.25f, 1.55f});
        table.setHeaderRows(1);
        table.setSplitLate(false);
        table.setSpacingAfter(8f);

        addHeaderCell(table, "#", Element.ALIGN_CENTER);
        addHeaderCell(table, "KPI & Agreed Target", Element.ALIGN_LEFT);
        addHeaderCell(table, "Timeline", Element.ALIGN_LEFT);
        if (weighted) addHeaderCell(table, "Weight", Element.ALIGN_CENTER);
        addHeaderCell(table, "Latest Progress & Update", Element.ALIGN_LEFT);

        int idx = 0;
        for (JsonNode item : plan.path("items")) {
            idx++;
            Color rowBg = (idx % 2 == 0) ? ZEBRA_BG : Color.WHITE;

            // #
            PdfPCell numCell = createBodyCell(rowBg, Element.ALIGN_CENTER);
            numCell.addElement(new Paragraph(String.valueOf(idx), F_BODY_BOLD));
            table.addCell(numCell);

            // Description + Target
            PdfPCell descCell = createBodyCell(rowBg, Element.ALIGN_LEFT);
            Paragraph titleP = new Paragraph(clean(item.path("description").asText("—")), F_BODY_BOLD);
            titleP.setLeading(12.5f);
            descCell.addElement(titleP);
            String target = item.path("target").asText("").strip();
            if (!target.isBlank()) {
                Paragraph targetP = new Paragraph();
                targetP.setSpacingBefore(3f);
                targetP.setLeading(12f);
                targetP.add(new Chunk("Target: ", F_LABEL));
                targetP.add(new Chunk(clean(target), F_BODY));
                descCell.addElement(targetP);
            }
            table.addCell(descCell);

            // Timeline
            PdfPCell timeCell = createBodyCell(rowBg, Element.ALIGN_LEFT);
            String start = formatDate(item.path("startDate").asText(period.path("start").asText("")));
            String deadline = formatDate(item.path("deadline").asText(period.path("end").asText("")));
            Paragraph sP = new Paragraph();
            sP.setLeading(12f);
            sP.add(new Chunk("Start: ", F_LABEL));
            sP.add(new Chunk(start, F_BODY));
            timeCell.addElement(sP);

            Paragraph dP = new Paragraph();
            dP.setSpacingBefore(2f);
            dP.setLeading(12f);
            dP.add(new Chunk("Due: ", F_LABEL));
            dP.add(new Chunk(deadline, F_BODY_BOLD));
            timeCell.addElement(dP);

            if (item.hasNonNull("previousDeadline") && !item.path("previousDeadline").asText().isBlank()) {
                String extText = "Extended from " + formatDate(item.path("previousDeadline").asText(""));
                String reason = item.path("extensionReason").asText("").strip();
                if (!reason.isBlank()) extText += " (" + reason + ")";
                Paragraph extP = new Paragraph(clean(extText), F_SMALL_ITALIC);
                extP.setSpacingBefore(3f);
                extP.setLeading(11f);
                timeCell.addElement(extP);
            }
            table.addCell(timeCell);

            // Weight
            if (weighted) {
                PdfPCell wtCell = createBodyCell(rowBg, Element.ALIGN_CENTER);
                Paragraph wtP = new Paragraph(clean(item.path("weight").asText("0")) + "%", F_BODY_BOLD);
                wtP.setAlignment(Element.ALIGN_CENTER);
                wtCell.addElement(wtP);
                table.addCell(wtCell);
            }

            // Latest Progress & Comment
            PdfPCell progCell = createBodyCell(rowBg, Element.ALIGN_LEFT);
            JsonNode latestUpdate = latestProgressForItem(progressLog, item.path("id").asText(""), isApproved ? planVersion : -1);
            if (latestUpdate != null) {
                String statusCode = latestUpdate.path("status").asText("");
                boolean showPct = period == null || period.path("showProgressPercentage").asBoolean(true);
                String customLabel = latestUpdate.path("statusLabel").asText("");
                if (customLabel.isBlank()) customLabel = PerformanceWorkflow.progressStatusLabel(period, statusCode);
                String pctStr = !showPct ? "" : (latestUpdate.hasNonNull("progressPercent")
                        ? " (" + latestUpdate.path("progressPercent").asInt() + "%)"
                        : ("COMPLETED".equals(statusCode) ? " (100%)" : ""));
                Font statusFont = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 8.5f, progressColor(statusCode));
                Paragraph stP = new Paragraph((customLabel.isBlank() ? friendlyStatus(statusCode) : customLabel) + pctStr, statusFont);
                stP.setLeading(12f);
                progCell.addElement(stP);

                String note = latestUpdate.path("comment").asText("").strip();
                if (!note.isBlank()) {
                    Paragraph noteP = new Paragraph(clean(note), F_BODY);
                    noteP.setSpacingBefore(2.5f);
                    noteP.setLeading(11.8f);
                    progCell.addElement(noteP);
                }

                String actorTag = formatActorTag(latestUpdate);
                if (!actorTag.isBlank()) {
                    Paragraph metaP = new Paragraph(clean(actorTag), F_SMALL);
                    metaP.setSpacingBefore(2.5f);
                    metaP.setLeading(10.5f);
                    progCell.addElement(metaP);
                }
            } else {
                progCell.addElement(new Paragraph(isApproved ? "No updates yet" : "Pending approval", F_SMALL));
            }
            table.addCell(progCell);
        }

        doc.add(table);
    }

    private static void addReviewSection(Document doc, JsonNode review, JsonNode period) throws DocumentException {
        String status = review.path("status").asText("");
        addSectionHeading(doc, "3. Performance Review", friendlyStatus(status));

        String ratingText = review.hasNonNull("finalRating")
                ? review.path("finalRating").asText() + " / 3" + ratingLabelSuffix(review, period, review.path("finalRating").asInt(0))
                : (review.hasNonNull("recommendation") ? review.path("recommendation").asText() + " / 3 (recommended)" : "Pending");
        String scoreText = review.hasNonNull("score")
                ? String.format(Locale.ENGLISH, "%.2f / 3.00", review.path("score").asDouble())
                : "—";

        addMetadataGrid(doc, new String[][]{
                {"Review Status", friendlyStatus(status), "Computed Score", scoreText},
                {"Overall Rating", ratingText, "Employee Sign-off",
                        review.has("acknowledgement") ? "Acknowledged " + formatDate(review.path("acknowledgement").path("at").asText("")) : "Pending"}
        });

        String calibration = review.path("calibrationReason").asText("").strip();
        if (!calibration.isBlank()) {
            addStatusBanner(doc, "Calibration note: " + calibration, AMBER_BG, AMBER_TEXT);
        }

        JsonNode ratings = review.path("ratings");
        JsonNode items = review.path("snapshot").path("items");
        if (ratings.isObject() && items.isArray() && !items.isEmpty()) {
            PdfPTable table = new PdfPTable(3);
            table.setWidthPercentage(100);
            table.setWidths(new float[]{2.2f, 0.75f, 2.35f});
            table.setHeaderRows(1);
            table.setSplitLate(false);
            table.setSpacingAfter(10f);

            addHeaderCell(table, "KPI", Element.ALIGN_LEFT);
            addHeaderCell(table, "Rating", Element.ALIGN_CENTER);
            addHeaderCell(table, "Reviewer Comments", Element.ALIGN_LEFT);

            int idx = 0;
            for (JsonNode item : items) {
                idx++;
                Color bg = (idx % 2 == 0) ? ZEBRA_BG : Color.WHITE;
                JsonNode row = ratings.path(item.path("id").asText(""));

                PdfPCell c1 = createBodyCell(bg, Element.ALIGN_LEFT);
                c1.addElement(new Paragraph(clean(item.path("description").asText("—")), F_BODY_BOLD));
                table.addCell(c1);

                PdfPCell c2 = createBodyCell(bg, Element.ALIGN_CENTER);
                String rVal = row.hasNonNull("rating") ? row.path("rating").asText() + " / 3" : "—";
                Paragraph rP = new Paragraph(rVal, F_BODY_BOLD);
                rP.setAlignment(Element.ALIGN_CENTER);
                c2.addElement(rP);
                table.addCell(c2);

                PdfPCell c3 = createBodyCell(bg, Element.ALIGN_LEFT);
                String cmt = row.path("comment").asText("").strip();
                c3.addElement(new Paragraph(cmt.isBlank() ? "—" : clean(cmt), F_BODY));
                table.addCell(c3);
            }
            doc.add(table);
        }
    }

    private static void addSignOffBlock(Document doc, String employeeName, String managerName) throws DocumentException {
        PdfPTable sig = new PdfPTable(2);
        sig.setWidthPercentage(100);
        sig.setWidths(new float[]{1f, 1f});
        sig.setSpacingBefore(18f);
        sig.setKeepTogether(true);

        sig.addCell(signatureCell("Employee", employeeName));
        sig.addCell(signatureCell("Reporting Manager / HR", managerName));
        doc.add(sig);
    }

    private static PdfPCell signatureCell(String roleLabel, String personName) {
        PdfPCell cell = new PdfPCell();
        cell.setBorder(Rectangle.NO_BORDER);
        cell.setPaddingTop(14f);
        cell.setPaddingRight(18f);

        Paragraph line = new Paragraph("________________________________________", F_SMALL);
        cell.addElement(line);

        String display = (personName == null || personName.isBlank()) ? roleLabel : roleLabel + " — " + personName;
        Paragraph labelP = new Paragraph(clean(display), F_LABEL);
        labelP.setSpacingBefore(4f);
        cell.addElement(labelP);

        Paragraph dateP = new Paragraph("Signature & Date", F_SMALL);
        dateP.setSpacingBefore(1f);
        cell.addElement(dateP);
        return cell;
    }

    private static void addHeaderCell(PdfPTable table, String text, int align) {
        PdfPCell cell = new PdfPCell(new Phrase(clean(text), F_TH));
        cell.setBackgroundColor(HEADER_BLUE);
        cell.setBorderColor(HEADER_BLUE);
        cell.setBorderWidth(0.5f);
        cell.setPaddingTop(7f);
        cell.setPaddingBottom(7f);
        cell.setPaddingLeft(6f);
        cell.setPaddingRight(6f);
        cell.setHorizontalAlignment(align);
        cell.setVerticalAlignment(Element.ALIGN_MIDDLE);
        table.addCell(cell);
    }

    private static PdfPCell createBodyCell(Color bg, int align) {
        PdfPCell cell = new PdfPCell();
        cell.setBackgroundColor(bg);
        cell.setBorderColor(BORDER_GRAY);
        cell.setBorderWidth(0.5f);
        cell.setPadding(6f);
        cell.setHorizontalAlignment(align);
        cell.setVerticalAlignment(Element.ALIGN_TOP);
        return cell;
    }

    private static void addMutedNotice(Document doc, String text) throws DocumentException {
        PdfPTable box = new PdfPTable(1);
        box.setWidthPercentage(100);
        box.setSpacingAfter(10f);
        PdfPCell cell = new PdfPCell(new Phrase(clean(text), F_SMALL));
        cell.setBackgroundColor(ZEBRA_BG);
        cell.setBorderColor(BORDER_GRAY);
        cell.setBorderWidth(0.5f);
        cell.setPadding(10f);
        box.addCell(cell);
        doc.add(box);
    }

    private static void addStatusBanner(Document doc, String text, Color bg, Color fg) throws DocumentException {
        PdfPTable box = new PdfPTable(1);
        box.setWidthPercentage(100);
        box.setSpacingAfter(10f);
        Font font = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 8.5f, fg);
        PdfPCell cell = new PdfPCell(new Phrase(clean(text), font));
        cell.setBackgroundColor(bg);
        cell.setBorderColor(fg);
        cell.setBorderWidth(0.5f);
        cell.setPadding(8f);
        box.addCell(cell);
        doc.add(box);
    }

    static JsonNode latestProgressForItem(JsonNode progressArray, String itemId, int version) {
        if (!progressArray.isArray() || itemId == null || itemId.isBlank()) return null;
        JsonNode latestMatch = null;
        for (JsonNode entry : progressArray) {
            if (!itemId.equals(entry.path("id").asText(""))) continue;
            if (version > 0 && entry.has("version") && entry.path("version").asInt(-1) != version) continue;
            latestMatch = entry;
        }
        return latestMatch;
    }

    static String formatActorTag(JsonNode entry) {
        if (entry == null || entry.isMissingNode()) return "";
        String role = "EMPLOYEE".equalsIgnoreCase(entry.path("actorRole").asText("")) ? "Employee" : "Manager";
        String actorName = entry.path("actorName").asText("").strip();
        String dateStr = formatDate(entry.path("date").asText(entry.path("at").asText("")));
        StringBuilder sb = new StringBuilder(role);
        if (!actorName.isBlank()) sb.append(" (").append(actorName).append(")");
        if (!dateStr.isBlank() && !"—".equals(dateStr)) sb.append(" · ").append(dateStr);
        return sb.toString();
    }

    static String friendlyStatus(String code) {
        if (code == null || code.isBlank()) return "Not started";
        return switch (code.trim().toUpperCase(Locale.ENGLISH)) {
            case "ON_TRACK" -> "On track";
            case "COMPLETED" -> "Completed";
            case "AT_RISK" -> "At risk";
            case "BLOCKED" -> "Blocked";
            case "OFF_TRACK" -> "Off track";
            case "PUBLISHED" -> "Published";
            case "APPROVED" -> "Approved";
            case "ACKNOWLEDGED" -> "Acknowledged";
            case "SUBMITTED" -> "Pending approval";
            case "CHANGES_REQUESTED" -> "Changes requested";
            case "RELEASED" -> "Released";
            case "DRAFT" -> "Draft";
            case "NOT_ASSIGNED" -> "Not assigned";
            case "NOT_STARTED" -> "Not started";
            case "NOT_COMPLETED" -> "Not completed";
            case "NOT_RELEASED" -> "Not released";
            default -> code.replace('_', ' ');
        };
    }

    private static Color progressColor(String code) {
        return switch (code == null ? "" : code.toUpperCase(Locale.ENGLISH)) {
            case "ON_TRACK", "COMPLETED" -> GREEN_TEXT;
            case "AT_RISK" -> AMBER_TEXT;
            case "NOT_COMPLETED", "BLOCKED", "OFF_TRACK" -> ROSE_TEXT;
            default -> SLATE_MUTED;
        };
    }

    private static String ratingLabelSuffix(JsonNode review, JsonNode period, int rating) {
        if (rating <= 0) return "";
        JsonNode scale = review.path("scale").isArray() ? review.path("scale") : period.path("scale");
        if (scale.isArray()) {
            for (JsonNode s : scale) {
                if (s.path("value").asInt(-1) == rating || s.path("score").asInt(-1) == rating) {
                    String lbl = s.path("label").asText("").strip();
                    if (!lbl.isBlank()) return " (" + lbl + ")";
                }
            }
        }
        return "";
    }

    private static BrandedEmailLayout.OrgBranding resolveEffectiveBranding(BrandedEmailLayout.OrgBranding branding, String fallbackCompany) {
        if (branding != null) return branding;
        return BrandedEmailLayout.simpleBranding(fallbackCompany == null || fallbackCompany.isBlank() ? "GrechaHR" : fallbackCompany);
    }

    private static Image tryLoadPdfImage(BrandedEmailLayout.OrgBranding branding) {
        if (branding == null || !branding.hasInlineLogo()) return null;
        String mime = branding.logoMimeType().toLowerCase(Locale.ENGLISH);
        if (mime.contains("svg") || mime.contains("webp")) return null;
        try {
            Image img = Image.getInstance(branding.logoBytes());
            img.scaleToFit(42f, 42f);
            return img;
        } catch (Exception ignored) {
            return null;
        }
    }

    private static boolean isListItem(String line) {
        return line.matches("^(?:[-*•]|\\d+[.)])\\s+.+");
    }

    private static String trimListMarker(String line) {
        return line.replaceFirst("^(?:[-*•]|\\d+[.)])\\s+", "");
    }

    static String formatDate(String raw) {
        if (raw == null || raw.isBlank()) return "—";
        String trimmed = raw.strip();
        try {
            if (trimmed.length() == 10) {
                return DISPLAY_DATE.format(LocalDate.parse(trimmed));
            }
            return DISPLAY_DATE.withZone(PerformanceWorkflow.ZONE).format(Instant.parse(trimmed));
        } catch (RuntimeException ex) {
            return trimmed;
        }
    }

    static String safeFileSlug(String raw, String fallback) {
        if (raw == null || raw.isBlank()) return fallback;
        String slug = raw.trim().toLowerCase(Locale.ENGLISH)
                .replaceAll("[^a-z0-9]+", "-")
                .replaceAll("^-+|-+$", "");
        if (slug.isBlank()) return fallback;
        return slug.length() > 48 ? slug.substring(0, 48).replaceAll("-+$", "") : slug;
    }

    private static String clean(String input) {
        if (input == null) return "";
        return input
                .replace("\u2192", "->")
                .replace("\u2190", "<-")
                .replace("\u2018", "'")
                .replace("\u2019", "'")
                .replace("\u201C", "\"")
                .replace("\u201D", "\"")
                .replace("\u2026", "...")
                .replace("\r", "");
    }

    private static final class BrandedPageChrome extends PdfPageEventHelper {
        private final String orgName;
        private final String generatedDate;

        private BrandedPageChrome(BrandedEmailLayout.OrgBranding branding) {
            this.orgName = branding != null && branding.orgName() != null && !branding.orgName().isBlank()
                    ? branding.orgName() : "GrechaHR";
            this.generatedDate = DISPLAY_DATE.format(LocalDate.now(PerformanceWorkflow.ZONE));
        }

        @Override
        public void onEndPage(PdfWriter writer, Document document) {
            PdfContentByte cb = writer.getDirectContent();
            Rectangle page = document.getPageSize();

            // Top Enterprise Blue accent bar
            cb.saveState();
            cb.setColorFill(BRAND_BLUE);
            cb.rectangle(0, page.getTop() - 5f, page.getWidth(), 5f);
            cb.fill();

            // Footer divider line
            float footerY = 30f;
            cb.setColorStroke(BORDER_GRAY);
            cb.setLineWidth(0.6f);
            cb.moveTo(document.leftMargin(), footerY + 10f);
            cb.lineTo(page.getRight() - document.rightMargin(), footerY + 10f);
            cb.stroke();
            cb.restoreState();

            String leftFooter = clean(orgName)
                    + ("GrechaHR".equalsIgnoreCase(orgName) ? " · Confidential HR Document" : " · Powered by GrechaHR");
            String rightFooter = "Generated " + generatedDate + " · Page " + writer.getPageNumber();

            ColumnText.showTextAligned(cb, Element.ALIGN_LEFT, new Phrase(leftFooter, F_FOOTER),
                    document.leftMargin(), footerY - 2f, 0);
            ColumnText.showTextAligned(cb, Element.ALIGN_RIGHT, new Phrase(rightFooter, F_FOOTER),
                    page.getRight() - document.rightMargin(), footerY - 2f, 0);
        }
    }
}
