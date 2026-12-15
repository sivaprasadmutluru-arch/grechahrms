package com.example.demo.documents.service;

import com.example.demo.base.entity.Company;
import com.example.demo.base.repository.CompanyRepository;
import com.example.demo.base.service.BrandedEmailLayout;
import com.example.demo.base.service.EmailService;
import com.example.demo.common.exception.BadRequestException;
import com.example.demo.common.exception.ResourceNotFoundException;
import com.example.demo.common.service.FileUploadService;
import com.example.demo.employee.entity.Employee;
import com.example.demo.employee.repository.EmployeeRepository;
import com.example.demo.notification.entity.Notification;
import com.example.demo.notification.service.NotificationService;
import com.example.demo.payroll.entity.Contract;
import com.example.demo.payroll.repository.ContractRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.web.util.HtmlUtils;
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
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.awt.Color;
import java.io.ByteArrayOutputStream;
import java.math.BigDecimal;
import java.text.NumberFormat;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;

/**
 * Generates executive, organization-branded HR letters (Offer Letter, Salary Certificate,
 * No Objection Certificate, and Experience Letter) as ready-to-print A4 PDFs and emails them.
 */
@Service
@Transactional(readOnly = true)
public class HrLetterPdfService {

    private static final ZoneId ZONE = ZoneId.of("Asia/Dubai");
    private static final DateTimeFormatter DISPLAY_DATE = DateTimeFormatter.ofPattern("d MMMM yyyy", Locale.ENGLISH);

    private static final Color NAVY = new Color(15, 23, 42);
    private static final Color BRAND_BLUE = new Color(37, 99, 235);
    private static final Color ICE_BG = new Color(245, 249, 255);
    private static final Color ICE_BORDER = new Color(219, 234, 254);
    private static final Color BORDER_GRAY = new Color(226, 232, 240);
    private static final Color SLATE_BODY = new Color(51, 65, 85);
    private static final Color SLATE_MUTED = new Color(100, 116, 139);

    private static final Font F_ORG_NAME = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 14f, NAVY);
    private static final Font F_ORG_META = FontFactory.getFont(FontFactory.HELVETICA, 8f, SLATE_MUTED);
    private static final Font F_CATEGORY = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 8.5f, BRAND_BLUE);
    private static final Font F_REF = FontFactory.getFont(FontFactory.HELVETICA, 8.5f, SLATE_MUTED);
    private static final Font F_TITLE = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 14.5f, NAVY);
    private static final Font F_LABEL = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 8.5f, SLATE_MUTED);
    private static final Font F_VALUE = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 9.5f, NAVY);
    private static final Font F_BODY = FontFactory.getFont(FontFactory.HELVETICA, 10.2f, SLATE_BODY);
    private static final Font F_BODY_BOLD = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 10.2f, NAVY);
    private static final Font F_FOOTER = FontFactory.getFont(FontFactory.HELVETICA, 7.8f, SLATE_MUTED);

    private final EmployeeRepository employeeRepository;
    private final ContractRepository contractRepository;
    private final CompanyRepository companyRepository;
    private final FileUploadService fileUploadService;
    private final EmailService emailService;
    private final NotificationService notificationService;
    private final HrSignatureService signatureService;

    @Autowired
    public HrLetterPdfService(EmployeeRepository employeeRepository,
                              ContractRepository contractRepository,
                              CompanyRepository companyRepository,
                              FileUploadService fileUploadService,
                              EmailService emailService,
                              NotificationService notificationService,
                              HrSignatureService signatureService) {
        this.employeeRepository = employeeRepository;
        this.contractRepository = contractRepository;
        this.companyRepository = companyRepository;
        this.fileUploadService = fileUploadService;
        this.emailService = emailService;
        this.notificationService = notificationService;
        this.signatureService = signatureService;
    }

    public HrLetterPdfService(EmployeeRepository employeeRepository,
                              ContractRepository contractRepository,
                              CompanyRepository companyRepository,
                              FileUploadService fileUploadService,
                              EmailService emailService,
                              NotificationService notificationService) {
        this(employeeRepository, contractRepository, companyRepository, fileUploadService, emailService, notificationService, null);
    }

    public HrLetterPdfService(EmployeeRepository employeeRepository,
                              ContractRepository contractRepository,
                              CompanyRepository companyRepository,
                              FileUploadService fileUploadService) {
        this(employeeRepository, contractRepository, companyRepository, fileUploadService, null, null, null);
    }

    public record LetterRequest(
            Long employeeId,
            Long hrEmployeeId,
            String letterType,
            String addressedTo,
            String purpose,
            String signatoryName,
            String signatoryTitle,
            String customNotes,
            BigDecimal overrideMonthlySalary,
            String currency,
            Boolean includeSignature,
            Boolean includeStamp
    ) {
        public LetterRequest(Long employeeId, String letterType, String addressedTo, String purpose,
                             String signatoryName, String signatoryTitle, String customNotes,
                             BigDecimal overrideMonthlySalary, String currency) {
            this(employeeId, null, letterType, addressedTo, purpose, signatoryName, signatoryTitle,
                    customNotes, overrideMonthlySalary, currency, Boolean.TRUE, Boolean.TRUE);
        }
    }

    public record EmailLetterRequest(
            Long employeeId,
            Long hrEmployeeId,
            String letterType,
            String addressedTo,
            String purpose,
            String signatoryName,
            String signatoryTitle,
            String customNotes,
            BigDecimal overrideMonthlySalary,
            String currency,
            String recipientEmail,
            String subject,
            String emailMessage,
            Boolean includeSignature,
            Boolean includeStamp
    ) {
        public EmailLetterRequest(Long employeeId, String letterType, String addressedTo, String purpose,
                                  String signatoryName, String signatoryTitle, String customNotes,
                                  BigDecimal overrideMonthlySalary, String currency,
                                  String recipientEmail, String subject, String emailMessage) {
            this(employeeId, null, letterType, addressedTo, purpose, signatoryName, signatoryTitle,
                    customNotes, overrideMonthlySalary, currency, recipientEmail, subject, emailMessage,
                    Boolean.TRUE, Boolean.TRUE);
        }
    }

    public record GeneratedLetter(String filename, byte[] pdfBytes) {}

    @Transactional
    public Map<String, Object> emailToEmployee(EmailLetterRequest req) {
        if (req == null || req.employeeId() == null) {
            throw new BadRequestException("Select an employee before sending an HR letter.");
        }
        Employee emp = employeeRepository.findById(req.employeeId())
                .orElseThrow(() -> new ResourceNotFoundException("Employee", req.employeeId()));

        String recipient = present(req.recipientEmail()) ? req.recipientEmail().trim()
                : present(emp.getWorkEmail()) ? emp.getWorkEmail().trim()
                : present(emp.getEmail()) ? emp.getEmail().trim() : "";
        if (recipient.isBlank() || !recipient.contains("@")) {
            throw new BadRequestException("Enter a valid recipient email address (employee has no email on file).");
        }

        LetterRequest letterReq = new LetterRequest(
                req.employeeId(), req.hrEmployeeId(), req.letterType(), req.addressedTo(), req.purpose(),
                req.signatoryName(), req.signatoryTitle(), req.customNotes(),
                req.overrideMonthlySalary(), req.currency(),
                req.includeSignature(), req.includeStamp()
        );
        GeneratedLetter generated = generate(letterReq);

        Company company = emp.getCompany();
        BrandedEmailLayout.OrgBranding branding = BrandedEmailLayout.resolveBranding(company, companyRepository, fileUploadService);
        String type = req.letterType() == null ? "" : req.letterType().trim().toUpperCase(Locale.ENGLISH);
        String title = letterTitle(type);
        String empName = fullName(emp);
        String subject = present(req.subject()) ? req.subject().trim() : title + " — " + branding.orgName();
        String todayLabel = DISPLAY_DATE.format(LocalDate.now(ZONE));

        StringBuilder body = new StringBuilder();
        body.append("<h2 style=\"margin:0 0 12px;font-size:20px;line-height:1.3;color:#0F172A;\">")
                .append(HtmlUtils.htmlEscape(title)).append("</h2>")
                .append("<p style=\"margin:0 0 14px;\">Hello ").append(HtmlUtils.htmlEscape(empName)).append(",</p>")
                .append("<p style=\"margin:0 0 16px;\">Please find attached your official <strong>")
                .append(HtmlUtils.htmlEscape(title)).append("</strong> issued by <strong>")
                .append(HtmlUtils.htmlEscape(branding.orgName())).append("</strong>.</p>");

        if (present(req.emailMessage())) {
            body.append("<div style=\"margin:0 0 16px;padding:12px 16px;background:#F8FAFC;border:1px solid #E2E8F0;border-left:3px solid #2563EB;border-radius:0 10px 10px 0;\">")
                    .append("<p style=\"margin:0;font-size:13.5px;color:#334155;white-space:pre-line;\">")
                    .append(HtmlUtils.htmlEscape(req.emailMessage().trim())).append("</p></div>");
        }

        body.append("<div style=\"margin:0 0 18px;padding:14px 16px;background:#F8FAFC;border:1px solid #E2E8F0;border-radius:10px;\">")
                .append("<p style=\"margin:0 0 6px;font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.06em;color:#64748B;\">Document Details</p>")
                .append("<p style=\"margin:0 0 4px;font-size:13.5px;color:#0F172A;\"><strong>Document:</strong> ").append(HtmlUtils.htmlEscape(title)).append("</p>")
                .append("<p style=\"margin:0 0 4px;font-size:13.5px;color:#0F172A;\"><strong>Attachment:</strong> ").append(HtmlUtils.htmlEscape(generated.filename())).append("</p>")
                .append("<p style=\"margin:0;font-size:13.5px;color:#0F172A;\"><strong>Date Issued:</strong> ").append(HtmlUtils.htmlEscape(todayLabel)).append("</p>")
                .append("</div>")
                .append("<p style=\"margin:0;font-size:13px;color:#64748B;\">If you need any updates or stamped originals, please reply to your HR team.</p>");

        if (emailService == null) {
            throw new BadRequestException("Email service is unavailable.");
        }
        Long companyId = company != null ? company.getId() : null;
        boolean sent = emailService.sendEmailWithAttachment(
                companyId, recipient, subject, body.toString(), emp, generated.filename(), generated.pdfBytes());
        if (!sent) {
            throw new BadRequestException("Could not deliver email to " + recipient + ". Please verify your SMTP email configuration.");
        }

        if (notificationService != null && emp.getUser() != null) {
            try {
                notificationService.send(
                        emp.getUser().getId(),
                        title + " Sent to Your Email",
                        "Your " + title + " (" + generated.filename() + ") has been emailed to " + recipient + ".",
                        Notification.NotificationType.GENERAL,
                        "HR_LETTER",
                        emp.getId(),
                        company
                );
            } catch (Exception ignored) {
                // Email already delivered
            }
        }

        return Map.of(
                "sent", true,
                "to", recipient,
                "filename", generated.filename(),
                "message", title + " PDF emailed to " + recipient + "."
        );
    }

    public GeneratedLetter generate(LetterRequest req) {
        if (req == null || req.employeeId() == null) {
            throw new BadRequestException("Select an employee to generate an HR letter.");
        }
        String type = req.letterType() == null ? "" : req.letterType().trim().toUpperCase(Locale.ENGLISH);
        if (!List.of("OFFER_LETTER", "SALARY_CERTIFICATE", "NOC", "EXPERIENCE_LETTER").contains(type)) {
            throw new BadRequestException("Unsupported HR letter type: " + type);
        }

        Employee emp = employeeRepository.findById(req.employeeId())
                .orElseThrow(() -> new ResourceNotFoundException("Employee", req.employeeId()));
        Company company = emp.getCompany();
        BrandedEmailLayout.OrgBranding branding = BrandedEmailLayout.resolveBranding(company, companyRepository, fileUploadService);

        Employee hrEmp = req.hrEmployeeId() != null ? employeeRepository.findById(req.hrEmployeeId()).orElse(null) : null;

        Contract activeContract = contractRepository.findByEmployeeId(emp.getId()).stream()
                .filter(c -> c.isActive() && c.getContractStatus() == Contract.ContractStatus.ACTIVE)
                .findFirst()
                .orElseGet(() -> contractRepository.findByEmployeeId(emp.getId()).stream().findFirst().orElse(null));

        String currency = present(req.currency()) ? req.currency().trim().toUpperCase(Locale.ENGLISH)
                : (company != null && present(company.getCurrency()) ? company.getCurrency().trim().toUpperCase(Locale.ENGLISH) : "AED");
        BigDecimal monthlySalary = req.overrideMonthlySalary() != null
                ? req.overrideMonthlySalary()
                : (activeContract != null ? activeContract.getWage() : null);

        String empName = fullName(emp);
        String badgeId = present(emp.getBadgeId()) ? emp.getBadgeId().trim() : "EMP-" + emp.getId();
        String designation = emp.getJobPosition() != null ? emp.getJobPosition().getName()
                : (emp.getJobRole() != null ? emp.getJobRole().getName() : "Employee");
        String department = emp.getDepartment() != null ? emp.getDepartment().getName() : "Operations";
        String joiningDate = emp.getDateJoining() != null ? DISPLAY_DATE.format(emp.getDateJoining()) : DISPLAY_DATE.format(LocalDate.now(ZONE));
        String nationality = present(emp.getNationality()) ? emp.getNationality().trim() : "";
        String managerName = emp.getReportingManager() != null ? fullName(emp.getReportingManager()) : "";

        LocalDate today = LocalDate.now(ZONE);
        String refCode = "REF: GHR-" + today.getYear() + "-" + badgeId.replaceAll("[^A-Za-z0-9]", "") + "-" + shortCode(type);
        String heading = letterTitle(type);
        String addressedTo = present(req.addressedTo()) ? req.addressedTo().trim() : "To Whom It May Concern";
        String defaultHrName = hrEmp != null ? fullName(hrEmp) : "Human Resources Department";
        String defaultHrTitle = hrEmp != null && hrEmp.getJobPosition() != null && present(hrEmp.getJobPosition().getName())
                ? hrEmp.getJobPosition().getName()
                : branding.orgName();
        String signatoryName = present(req.signatoryName()) ? req.signatoryName().trim() : defaultHrName;
        String signatoryTitle = present(req.signatoryTitle()) ? req.signatoryTitle().trim() : defaultHrTitle;

        Long companyId = company != null ? company.getId() : null;
        byte[] signatureBytes = (signatureService != null && !Boolean.FALSE.equals(req.includeSignature()))
                ? signatureService.loadSignatorySignatureBytes(req.hrEmployeeId(), companyId) : null;
        byte[] stampBytes = (signatureService != null && !Boolean.FALSE.equals(req.includeStamp()))
                ? signatureService.loadCompanyStampBytes(companyId) : null;

        byte[] pdf = renderPdf(branding, heading, refCode, DISPLAY_DATE.format(today), type,
                empName, badgeId, designation, department, joiningDate, nationality, managerName,
                monthlySalary, currency, addressedTo, req.purpose(), req.customNotes(),
                signatoryName, signatoryTitle, signatureBytes, stampBytes);

        String slug = (type.toLowerCase(Locale.ENGLISH).replace('_', '-') + "-"
                + empName.toLowerCase(Locale.ENGLISH).replaceAll("[^a-z0-9]+", "-").replaceAll("^-+|-+$", ""))
                .replaceAll("-+", "-");
        return new GeneratedLetter(slug + ".pdf", pdf);
    }

    private byte[] renderPdf(BrandedEmailLayout.OrgBranding branding,
                             String heading,
                             String refCode,
                             String dateLabel,
                             String type,
                             String empName,
                             String badgeId,
                             String designation,
                             String department,
                             String joiningDate,
                             String nationality,
                             String managerName,
                             BigDecimal monthlySalary,
                             String currency,
                             String addressedTo,
                             String purpose,
                             String customNotes,
                             String signatoryName,
                             String signatoryTitle,
                             byte[] signatureBytes,
                             byte[] stampBytes) {
        ByteArrayOutputStream baos = new ByteArrayOutputStream();
        Document doc = new Document(PageSize.A4, 44, 44, 46, 56);
        try {
            PdfWriter writer = PdfWriter.getInstance(doc, baos);
            writer.setPageEvent(new LetterChrome(branding));
            doc.open();

            addLetterhead(doc, branding, refCode, dateLabel);

            // Title Banner
            Paragraph titleP = new Paragraph(clean(heading.toUpperCase(Locale.ENGLISH)), F_TITLE);
            titleP.setAlignment(Element.ALIGN_CENTER);
            titleP.setSpacingBefore(6f);
            titleP.setSpacingAfter(14f);
            doc.add(titleP);

            // Addressee
            if (!"OFFER_LETTER".equals(type)) {
                Paragraph addrP = new Paragraph(clean(addressedTo) + ",", F_BODY_BOLD);
                addrP.setSpacingAfter(12f);
                doc.add(addrP);
            } else {
                Paragraph dearP = new Paragraph("Dear " + clean(empName) + ",", F_BODY_BOLD);
                dearP.setSpacingAfter(12f);
                doc.add(dearP);
            }

            // Body paragraphs per letter type
            String salaryFormatted = monthlySalary != null ? formatMoney(monthlySalary, currency) : "As per employment contract";
            switch (type) {
                case "OFFER_LETTER" -> {
                    addPara(doc, "We are pleased to formally offer you the position of " + designation + " in the "
                            + department + " department at " + branding.orgName()
                            + ". We were impressed by your skills and experience and look forward to welcoming you to our team.");
                    addInfoCard(doc, new String[][]{
                            {"Candidate Name", empName, "Employee ID", badgeId},
                            {"Position", designation, "Department", department},
                            {"Commencement Date", joiningDate, "Monthly Compensation", salaryFormatted},
                            {"Reporting Manager", managerName.isBlank() ? "As assigned" : managerName, "Employment Status", "Full-Time"}
                    });
                    addPara(doc, "Your employment will be governed by the company policies, code of conduct, and applicable UAE labour regulations. "
                            + "Please confirm your acceptance of this offer by signing and returning a copy of this letter.");
                }
                case "SALARY_CERTIFICATE" -> {
                    addPara(doc, "This is to certify that " + empName + (nationality.isBlank() ? "" : " (" + nationality + " national)")
                            + ", Employee ID " + badgeId + ", is currently employed with " + branding.orgName()
                            + " in the capacity of " + designation + " (" + department + ") since " + joiningDate + ".");
                    addInfoCard(doc, new String[][]{
                            {"Employee Name", empName, "Employee ID", badgeId},
                            {"Designation", designation, "Department", department},
                            {"Date of Joining", joiningDate, "Monthly Gross Salary", salaryFormatted}
                    });
                    addPara(doc, "This certificate has been issued at the request of the employee for official purposes"
                            + (present(purpose) ? " (" + purpose.trim() + ")" : "")
                            + ", without any financial liability or obligation on the part of " + branding.orgName() + ".");
                }
                case "NOC" -> {
                    String nocPurpose = present(purpose) ? purpose.trim() : "official / personal requirements";
                    addPara(doc, "This is to confirm that " + empName + " (Employee ID: " + badgeId + ") is a full-time employee of "
                            + branding.orgName() + ", currently serving as " + designation + " in the " + department
                            + " department since " + joiningDate + ".");
                    addInfoCard(doc, new String[][]{
                            {"Employee Name", empName, "Employee ID", badgeId},
                            {"Designation", designation, "Department", department},
                            {"Date of Joining", joiningDate, "Purpose of NOC", nocPurpose}
                    });
                    addPara(doc, branding.orgName() + " has no objection to " + empName + " proceeding with " + nocPurpose
                            + ". This No Objection Certificate is issued solely upon the employee's request without any legal or financial responsibility on the company.");
                }
                case "EXPERIENCE_LETTER" -> {
                    addPara(doc, "This is to certify that " + empName + " (Employee ID: " + badgeId + ") has been employed with "
                            + branding.orgName() + " since " + joiningDate + ", holding the position of " + designation
                            + " within the " + department + " department.");
                    addInfoCard(doc, new String[][]{
                            {"Employee Name", empName, "Employee ID", badgeId},
                            {"Designation", designation, "Department", department},
                            {"Date of Joining", joiningDate, "Standing", "Good Standing"}
                    });
                    addPara(doc, "Throughout their tenure with us, " + empName + " has demonstrated professionalism, dedication, "
                            + "and strong contribution to team objectives. We wish them continued success in all future endeavors.");
                }
                default -> throw new BadRequestException("Unsupported letter type");
            }

            if (present(customNotes)) {
                addPara(doc, customNotes.trim());
            }

            Paragraph closingP = new Paragraph("Yours sincerely,", F_BODY);
            closingP.setSpacingBefore(14f);
            closingP.setSpacingAfter(signatureBytes != null ? 8f : 26f);
            doc.add(closingP);

            // Signature & optional Company Stamp block
            Image sigImg = tryBuildImage(signatureBytes, 145f, 46f);
            Image stampImg = tryBuildImage(stampBytes, 72f, 72f);

            boolean isOffer = "OFFER_LETTER".equals(type);
            int cols = isOffer ? (stampImg != null ? 3 : 2) : (stampImg != null ? 2 : 1);
            PdfPTable sigTable = new PdfPTable(cols);
            sigTable.setWidthPercentage(100);
            sigTable.setKeepTogether(true);
            if (cols == 3) {
                sigTable.setWidths(new float[]{1.35f, 0.7f, 1.25f});
            } else if (cols == 2 && !isOffer) {
                sigTable.setWidths(new float[]{1.5f, 1f});
            }

            PdfPCell hrCell = new PdfPCell();
            hrCell.setBorder(Rectangle.NO_BORDER);
            hrCell.setPadding(0);
            hrCell.setVerticalAlignment(Element.ALIGN_BOTTOM);
            if (sigImg != null) {
                sigImg.setSpacingAfter(4f);
                hrCell.addElement(sigImg);
            }
            hrCell.addElement(new Paragraph("____________________________________", F_ORG_META));
            Paragraph sName = new Paragraph(clean(signatoryName), F_BODY_BOLD);
            sName.setSpacingBefore(4f);
            hrCell.addElement(sName);
            hrCell.addElement(new Paragraph(clean(signatoryTitle), F_ORG_META));
            hrCell.addElement(new Paragraph(clean(branding.orgName()), F_ORG_META));
            if (sigImg != null) {
                Paragraph signedNote = new Paragraph("Digitally signed on " + clean(dateLabel), F_FOOTER);
                signedNote.setSpacingBefore(3f);
                hrCell.addElement(signedNote);
            }
            sigTable.addCell(hrCell);

            if (stampImg != null) {
                PdfPCell stampCell = new PdfPCell();
                stampCell.setBorder(Rectangle.NO_BORDER);
                stampCell.setPaddingLeft(8f);
                stampCell.setVerticalAlignment(Element.ALIGN_MIDDLE);
                stampCell.setHorizontalAlignment(isOffer ? Element.ALIGN_CENTER : Element.ALIGN_LEFT);
                stampImg.setAlignment(isOffer ? Element.ALIGN_CENTER : Element.ALIGN_LEFT);
                stampCell.addElement(stampImg);
                sigTable.addCell(stampCell);
            }

            if (isOffer) {
                PdfPCell empCell = new PdfPCell();
                empCell.setBorder(Rectangle.NO_BORDER);
                empCell.setPaddingLeft(10f);
                empCell.setVerticalAlignment(Element.ALIGN_BOTTOM);
                empCell.addElement(new Paragraph("____________________________________", F_ORG_META));
                Paragraph eName = new Paragraph("Accepted by: " + clean(empName), F_BODY_BOLD);
                eName.setSpacingBefore(4f);
                empCell.addElement(eName);
                empCell.addElement(new Paragraph("Signature & Date", F_ORG_META));
                sigTable.addCell(empCell);
            }
            doc.add(sigTable);

            doc.close();
            return baos.toByteArray();
        } catch (DocumentException ex) {
            throw new IllegalStateException("Could not generate HR letter PDF: " + ex.getMessage(), ex);
        }
    }

    private static Image tryBuildImage(byte[] bytes, float maxWidth, float maxHeight) {
        if (bytes == null || bytes.length == 0) return null;
        try {
            Image img = Image.getInstance(bytes);
            img.scaleToFit(maxWidth, maxHeight);
            return img;
        } catch (Exception ignored) {
            return null;
        }
    }

    private static void addLetterhead(Document doc, BrandedEmailLayout.OrgBranding branding, String refCode, String dateLabel)
            throws DocumentException {
        Image logoImg = tryLoadImage(branding);
        PdfPTable header = logoImg != null ? new PdfPTable(3) : new PdfPTable(2);
        header.setWidthPercentage(100);
        header.setWidths(logoImg != null ? new float[]{0.28f, 1.32f, 0.9f} : new float[]{1.45f, 0.9f});
        header.setSpacingAfter(8f);

        if (logoImg != null) {
            PdfPCell imgCell = new PdfPCell();
            imgCell.setBorder(Rectangle.NO_BORDER);
            imgCell.setPadding(0);
            imgCell.setPaddingRight(8f);
            imgCell.setVerticalAlignment(Element.ALIGN_MIDDLE);
            imgCell.addElement(logoImg);
            header.addCell(imgCell);
        }

        PdfPCell orgCell = new PdfPCell();
        orgCell.setBorder(Rectangle.NO_BORDER);
        orgCell.setPadding(0);
        orgCell.setVerticalAlignment(Element.ALIGN_MIDDLE);
        orgCell.addElement(new Paragraph(clean(branding.orgName()), F_ORG_NAME));
        if (present(branding.contactLine())) {
            Paragraph cP = new Paragraph(clean(branding.contactLine()), F_ORG_META);
            cP.setSpacingBefore(2f);
            orgCell.addElement(cP);
        }
        if (present(branding.websiteUrl())) {
            Paragraph wP = new Paragraph(clean(branding.websiteUrl().replaceFirst("^https?://", "").replaceFirst("/$", "")), F_ORG_META);
            wP.setSpacingBefore(1f);
            orgCell.addElement(wP);
        }
        header.addCell(orgCell);

        PdfPCell metaCell = new PdfPCell();
        metaCell.setBorder(Rectangle.NO_BORDER);
        metaCell.setPadding(0);
        metaCell.setHorizontalAlignment(Element.ALIGN_RIGHT);
        metaCell.setVerticalAlignment(Element.ALIGN_MIDDLE);

        Paragraph catP = new Paragraph("OFFICIAL HR DOCUMENT", F_CATEGORY);
        catP.setAlignment(Element.ALIGN_RIGHT);
        metaCell.addElement(catP);
        Paragraph rP = new Paragraph(clean(refCode), F_REF);
        rP.setAlignment(Element.ALIGN_RIGHT);
        rP.setSpacingBefore(3f);
        metaCell.addElement(rP);
        Paragraph dP = new Paragraph("Date: " + clean(dateLabel), F_REF);
        dP.setAlignment(Element.ALIGN_RIGHT);
        dP.setSpacingBefore(2f);
        metaCell.addElement(dP);
        header.addCell(metaCell);

        doc.add(header);

        PdfPTable rule = new PdfPTable(1);
        rule.setWidthPercentage(100);
        rule.setSpacingAfter(14f);
        PdfPCell rc = new PdfPCell(new Phrase(""));
        rc.setBorder(Rectangle.BOTTOM);
        rc.setBorderColorBottom(ICE_BORDER);
        rc.setBorderWidthBottom(1.5f);
        rc.setFixedHeight(2f);
        rc.setPadding(0);
        rule.addCell(rc);
        doc.add(rule);
    }

    private static void addInfoCard(Document doc, String[][] rows) throws DocumentException {
        PdfPTable table = new PdfPTable(4);
        table.setWidthPercentage(100);
        table.setWidths(new float[]{0.95f, 1.35f, 1.0f, 1.3f});
        table.setSpacingBefore(6f);
        table.setSpacingAfter(14f);
        for (String[] row : rows) {
            for (int i = 0; i < 4; i += 2) {
                PdfPCell l = new PdfPCell(new Phrase(clean(row[i]), F_LABEL));
                l.setBackgroundColor(ICE_BG);
                l.setBorderColor(ICE_BORDER);
                l.setBorderWidth(0.5f);
                l.setPadding(7f);
                table.addCell(l);

                PdfPCell v = new PdfPCell(new Phrase(clean(present(row[i + 1]) ? row[i + 1] : "—"), F_VALUE));
                v.setBackgroundColor(Color.WHITE);
                v.setBorderColor(ICE_BORDER);
                v.setBorderWidth(0.5f);
                v.setPadding(7f);
                table.addCell(v);
            }
        }
        doc.add(table);
    }

    private static void addPara(Document doc, String text) throws DocumentException {
        Paragraph p = new Paragraph(clean(text), F_BODY);
        p.setLeading(16f);
        p.setSpacingAfter(10f);
        doc.add(p);
    }

    private static Image tryLoadImage(BrandedEmailLayout.OrgBranding branding) {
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

    private static String formatMoney(BigDecimal amount, String currency) {
        NumberFormat nf = NumberFormat.getNumberInstance(Locale.US);
        nf.setMinimumFractionDigits(2);
        nf.setMaximumFractionDigits(2);
        return currency + " " + nf.format(amount);
    }

    private static String letterTitle(String type) {
        return switch (type) {
            case "OFFER_LETTER" -> "Offer of Employment";
            case "SALARY_CERTIFICATE" -> "Salary Certificate";
            case "NOC" -> "No Objection Certificate";
            case "EXPERIENCE_LETTER" -> "Employment & Experience Certificate";
            default -> "Official HR Letter";
        };
    }

    private static String shortCode(String type) {
        return switch (type) {
            case "OFFER_LETTER" -> "OFR";
            case "SALARY_CERTIFICATE" -> "SAL";
            case "NOC" -> "NOC";
            case "EXPERIENCE_LETTER" -> "EXP";
            default -> "LTR";
        };
    }

    private static String fullName(Employee e) {
        if (e == null) return "";
        return (Objects.toString(e.getFirstName(), "") + " " + Objects.toString(e.getLastName(), "")).trim();
    }

    private static boolean present(String s) { return s != null && !s.isBlank(); }

    private static String clean(String input) {
        if (input == null) return "";
        return input.replace("\u2018", "'").replace("\u2019", "'")
                .replace("\u201C", "\"").replace("\u201D", "\"")
                .replace("\u2026", "...").replace("\r", "");
    }

    private static final class LetterChrome extends PdfPageEventHelper {
        private final String footerLeft;

        private LetterChrome(BrandedEmailLayout.OrgBranding branding) {
            String org = branding != null && present(branding.orgName()) ? branding.orgName() : "GrechaHR";
            this.footerLeft = clean(org + (present(branding != null ? branding.contactLine() : "") ? " · " + branding.contactLine() : ""));
        }

        @Override
        public void onEndPage(PdfWriter writer, Document document) {
            PdfContentByte cb = writer.getDirectContent();
            Rectangle page = document.getPageSize();
            cb.saveState();
            cb.setColorFill(BRAND_BLUE);
            cb.rectangle(0, page.getTop() - 5f, page.getWidth(), 5f);
            cb.fill();
            float y = 34f;
            cb.setColorStroke(BORDER_GRAY);
            cb.setLineWidth(0.6f);
            cb.moveTo(document.leftMargin(), y + 10f);
            cb.lineTo(page.getRight() - document.rightMargin(), y + 10f);
            cb.stroke();
            cb.restoreState();

            String trimmedLeft = footerLeft.length() > 95 ? footerLeft.substring(0, 92) + "..." : footerLeft;
            ColumnText.showTextAligned(cb, Element.ALIGN_LEFT, new Phrase(trimmedLeft, F_FOOTER),
                    document.leftMargin(), y - 2f, 0);
            ColumnText.showTextAligned(cb, Element.ALIGN_RIGHT, new Phrase("Page " + writer.getPageNumber(), F_FOOTER),
                    page.getRight() - document.rightMargin(), y - 2f, 0);
        }
    }
}
