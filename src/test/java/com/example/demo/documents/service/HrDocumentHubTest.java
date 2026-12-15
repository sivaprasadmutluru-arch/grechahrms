package com.example.demo.documents.service;

import com.example.demo.base.entity.Company;
import com.example.demo.base.entity.Department;
import com.example.demo.base.entity.JobPosition;
import com.example.demo.base.repository.CompanyRepository;
import com.example.demo.base.service.EmailService;
import com.example.demo.common.service.FileUploadService;
import com.example.demo.documents.entity.EmployeeDocument;
import com.example.demo.documents.repository.EmployeeDocumentRepository;
import com.example.demo.employee.entity.Employee;
import com.example.demo.employee.repository.EmployeeRepository;
import com.example.demo.notification.service.NotificationService;
import com.example.demo.payroll.entity.Contract;
import com.example.demo.payroll.repository.ContractRepository;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class HrDocumentHubTest {

    @Test
    void generatesValidBrandedPdfsForAllFourHrLetterTypes() {
        EmployeeRepository empRepo = mock(EmployeeRepository.class);
        ContractRepository contractRepo = mock(ContractRepository.class);
        CompanyRepository companyRepo = mock(CompanyRepository.class);
        FileUploadService files = mock(FileUploadService.class);

        Company co = new Company();
        co.setId(1L);
        co.setName("The Greater Change");
        co.setCurrency("AED");
        co.setAddress("Ontario Tower, Business Bay");
        co.setCity("Dubai");
        co.setCountry("United Arab Emirates");

        Department dept = new Department();
        dept.setName("HR Department");
        JobPosition pos = new JobPosition();
        pos.setName("Client HR Manager");

        Employee emp = new Employee();
        emp.setId(10L);
        emp.setFirstName("Lakshmi");
        emp.setLastName("Ravindrakumar");
        emp.setBadgeId("TGC06");
        emp.setNationality("Indian");
        emp.setDateJoining(LocalDate.of(2025, 3, 1));
        emp.setCompany(co);
        emp.setDepartment(dept);
        emp.setJobPosition(pos);

        Contract contract = new Contract();
        contract.setActive(true);
        contract.setContractStatus(Contract.ContractStatus.ACTIVE);
        contract.setWage(new BigDecimal("18500.00"));

        when(empRepo.findById(10L)).thenReturn(Optional.of(emp));
        when(contractRepo.findByEmployeeId(10L)).thenReturn(List.of(contract));

        HrLetterPdfService service = new HrLetterPdfService(empRepo, contractRepo, companyRepo, files);

        for (String type : List.of("OFFER_LETTER", "SALARY_CERTIFICATE", "NOC", "EXPERIENCE_LETTER")) {
            var res = service.generate(new HrLetterPdfService.LetterRequest(
                    10L, type, "Emirates NBD Bank", "Bank account opening",
                    "Poonam Dabur", "Sr. Partner", "Issued on request.", null, null
            ));
            assertTrue(res.filename().endsWith(".pdf"));
            assertTrue(res.pdfBytes().length > 600);
            assertEquals("%PDF-", new String(res.pdfBytes(), 0, 5, StandardCharsets.US_ASCII));
        }
    }

    @Test
    void classifiesUaeDocumentUrgencyAndCategoriesAccurately() {
        assertEquals("EXPIRED", DocumentExpiryService.classifyUrgency(-3));
        assertEquals("CRITICAL", DocumentExpiryService.classifyUrgency(0));
        assertEquals("CRITICAL", DocumentExpiryService.classifyUrgency(15));
        assertEquals("EXPIRING_SOON", DocumentExpiryService.classifyUrgency(25));
        assertEquals("UPCOMING", DocumentExpiryService.classifyUrgency(45));
        assertEquals("VALID", DocumentExpiryService.classifyUrgency(120));

        assertEquals("Emirates ID", DocumentExpiryService.categorize("Emirates ID Front & Back"));
        assertEquals("Passport", DocumentExpiryService.categorize("Passport Copy"));
        assertEquals("Visa / Residence", DocumentExpiryService.categorize("UAE Residence Visa"));
        assertEquals("Labour Card", DocumentExpiryService.categorize("MOHRE Labour Card"));
        assertEquals("Health Insurance", DocumentExpiryService.categorize("Health Insurance Card"));
    }

    @Test
    void emailsBrandedPdfHrLetterToEmployeeWithAttachment() {
        EmployeeRepository empRepo = mock(EmployeeRepository.class);
        ContractRepository contractRepo = mock(ContractRepository.class);
        CompanyRepository companyRepo = mock(CompanyRepository.class);
        FileUploadService files = mock(FileUploadService.class);
        EmailService emailService = mock(EmailService.class);
        NotificationService notificationService = mock(NotificationService.class);

        Company co = new Company();
        co.setId(7L);
        co.setName("The Greater Change");
        co.setCurrency("AED");

        Employee emp = new Employee();
        emp.setId(10L);
        emp.setFirstName("Lakshmi");
        emp.setLastName("Ravindrakumar");
        emp.setWorkEmail("lakshmi@thegreaterchange.com");
        emp.setCompany(co);

        when(empRepo.findById(10L)).thenReturn(Optional.of(emp));
        when(contractRepo.findByEmployeeId(10L)).thenReturn(List.of());
        when(emailService.sendEmailWithAttachment(eq(7L), eq("lakshmi@thegreaterchange.com"),
                anyString(), anyString(), eq(emp), anyString(), any(byte[].class))).thenReturn(true);

        HrLetterPdfService service = new HrLetterPdfService(empRepo, contractRepo, companyRepo, files, emailService, notificationService);
        var res = service.emailToEmployee(new HrLetterPdfService.EmailLetterRequest(
                10L, "SALARY_CERTIFICATE", "Emirates NBD", "Bank account",
                "Poonam Dabur", "Sr. Partner", "", null, "AED",
                null, null, "Please find your certificate attached."
        ));

        assertEquals(true, res.get("sent"));
        assertEquals("lakshmi@thegreaterchange.com", res.get("to"));
        assertTrue(String.valueOf(res.get("filename")).endsWith(".pdf"));
        verify(emailService).sendEmailWithAttachment(eq(7L), eq("lakshmi@thegreaterchange.com"),
                contains("Salary Certificate"), contains("Please find your certificate attached."),
                eq(emp), eq("salary-certificate-lakshmi-ravindrakumar.pdf"), any(byte[].class));
    }

    @Test
    void embedsSavedHrSignatureAndCompanyStampIntoGeneratedPdf() throws Exception {
        EmployeeRepository empRepo = mock(EmployeeRepository.class);
        ContractRepository contractRepo = mock(ContractRepository.class);
        CompanyRepository companyRepo = mock(CompanyRepository.class);
        FileUploadService files = mock(FileUploadService.class);
        HrSignatureService sigService = mock(HrSignatureService.class);

        java.awt.image.BufferedImage tiny = new java.awt.image.BufferedImage(40, 16, java.awt.image.BufferedImage.TYPE_INT_ARGB);
        java.io.ByteArrayOutputStream png = new java.io.ByteArrayOutputStream();
        javax.imageio.ImageIO.write(tiny, "png", png);
        byte[] pngBytes = png.toByteArray();

        Company co = new Company();
        co.setId(7L);
        co.setName("The Greater Change");
        co.setCurrency("AED");

        Employee emp = new Employee();
        emp.setId(10L);
        emp.setFirstName("Arushi");
        emp.setLastName("Jain");
        emp.setCompany(co);

        when(empRepo.findById(10L)).thenReturn(Optional.of(emp));
        when(contractRepo.findByEmployeeId(10L)).thenReturn(List.of());
        when(sigService.loadSignatorySignatureBytes(99L, 7L)).thenReturn(pngBytes);
        when(sigService.loadCompanyStampBytes(7L)).thenReturn(pngBytes);

        HrLetterPdfService service = new HrLetterPdfService(empRepo, contractRepo, companyRepo, files, null, null, sigService);
        var withSig = service.generate(new HrLetterPdfService.LetterRequest(
                10L, 99L, "NOC", "Emirates NBD", "Travel", "Poonam Dabur", "Sr. Partner", "", null, "AED", true, true
        ));
        var withoutSig = service.generate(new HrLetterPdfService.LetterRequest(
                10L, 99L, "NOC", "Emirates NBD", "Travel", "Poonam Dabur", "Sr. Partner", "", null, "AED", false, false
        ));

        assertEquals("%PDF-", new String(withSig.pdfBytes(), 0, 5, StandardCharsets.US_ASCII));
        assertTrue(withSig.pdfBytes().length > withoutSig.pdfBytes().length, "Signed PDF should embed signature & stamp images");
        verify(sigService).loadSignatorySignatureBytes(99L, 7L);
        verify(sigService).loadCompanyStampBytes(7L);
    }

    @Test
    void verifiesOrganizationLogoAndSelectedHrSignatureDocumentReadiness() throws Exception {
        java.nio.file.Path tmpDir = java.nio.file.Files.createTempDirectory("hr-sig-readiness-test");
        try {
            FileUploadService files = mock(FileUploadService.class);
            when(files.resolve(anyString())).thenAnswer(inv -> tmpDir.resolve(inv.getArgument(0, String.class)));

            java.awt.image.BufferedImage img = new java.awt.image.BufferedImage(16, 16, java.awt.image.BufferedImage.TYPE_INT_ARGB);
            java.io.ByteArrayOutputStream baos = new java.io.ByteArrayOutputStream();
            javax.imageio.ImageIO.write(img, "png", baos);
            byte[] pngBytes = baos.toByteArray();

            java.nio.file.Path logoFile = tmpDir.resolve("tgc/logos/logo.png");
            java.nio.file.Path hrSigFile = tmpDir.resolve("docs/poonam-signature.png");
            java.nio.file.Files.createDirectories(logoFile.getParent());
            java.nio.file.Files.createDirectories(hrSigFile.getParent());
            java.nio.file.Files.write(logoFile, pngBytes);
            java.nio.file.Files.write(hrSigFile, pngBytes);

            Company company = new Company();
            company.setId(7L);
            company.setName("The Greater Change");
            company.setLogoPath("tgc/logos/logo.png");

            Employee hr = new Employee();
            hr.setId(99L);
            hr.setFirstName("Poonam");
            hr.setLastName("Dabur");
            hr.setCompany(company);

            EmployeeDocument sigDoc = new EmployeeDocument();
            sigDoc.setId(501L);
            sigDoc.setTitle("HR Signature");
            sigDoc.setEmployee(hr);
            sigDoc.setFilePath("docs/poonam-signature.png");
            sigDoc.setStatus(EmployeeDocument.DocumentStatus.APPROVED);

            CompanyRepository companyRepo = mock(CompanyRepository.class);
            EmployeeRepository empRepo = mock(EmployeeRepository.class);
            EmployeeDocumentRepository docRepo = mock(EmployeeDocumentRepository.class);
            com.example.demo.auth.repository.UserRoleRepository userRoleRepo = mock(com.example.demo.auth.repository.UserRoleRepository.class);

            when(companyRepo.findByIdPublic(7L)).thenReturn(Optional.of(company));
            when(empRepo.findById(99L)).thenReturn(Optional.of(hr));
            when(docRepo.findByEmployeeId(99L)).thenReturn(List.of(sigDoc));

            HrSignatureService sigService = new HrSignatureService(files, companyRepo, empRepo, docRepo, userRoleRepo);

            var readiness = sigService.checkReadiness(99L, 7L);
            assertTrue(readiness.logoReady(), "Organization logo should be verified");
            assertTrue(readiness.signatureReady(), "HR signature document should be verified");
            assertEquals("EMPLOYEE_DOCUMENT", readiness.signatureSource());
            assertEquals("HR Signature", readiness.signatureDocumentTitle());
            assertTrue(readiness.ready(), "Both logo & signature should mark readiness true");

            // Without HR signature document and without company signature -> signatureReady false
            when(docRepo.findByEmployeeId(99L)).thenReturn(List.of());
            var missingSig = sigService.checkReadiness(99L, 7L);
            assertTrue(missingSig.logoReady());
            assertFalse(missingSig.signatureReady());
            assertEquals("NONE", missingSig.signatureSource());
            assertFalse(missingSig.ready());
        } finally {
            try (var walk = java.nio.file.Files.walk(tmpDir)) {
                walk.sorted(java.util.Comparator.reverseOrder()).forEach(p -> {
                    try { java.nio.file.Files.deleteIfExists(p); } catch (Exception ignored) {}
                });
            }
        }
    }
}
