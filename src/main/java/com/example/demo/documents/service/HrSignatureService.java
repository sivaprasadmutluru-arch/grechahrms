package com.example.demo.documents.service;

import com.example.demo.auth.entity.Role;
import com.example.demo.auth.entity.UserRole;
import com.example.demo.auth.repository.UserRoleRepository;
import com.example.demo.base.entity.Company;
import com.example.demo.base.repository.CompanyRepository;
import com.example.demo.base.service.BrandedEmailLayout;
import com.example.demo.common.exception.ResourceNotFoundException;
import com.example.demo.common.service.FileUploadService;
import com.example.demo.common.util.ScopeFilter;
import com.example.demo.documents.entity.EmployeeDocument;
import com.example.demo.documents.repository.EmployeeDocumentRepository;
import com.example.demo.employee.entity.Employee;
import com.example.demo.employee.repository.EmployeeRepository;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.*;
import java.util.stream.Collectors;

/**
 * Resolves company HR signatories, verifies Organization Logo + HR Signature Document readiness,
 * and loads signature/stamp image bytes for HR letter PDFs.
 *
 * Signature lookup order for a selected HR signatory:
 *   1. HR employee's own uploaded Signature document in Employee Documents (title containing "signature" or "sign")
 *   2. Company / Head Office signature uploaded in Company Settings (company.signaturePath)
 *
 * Organization logo is fetched directly from Company / Head Office settings (company.logoPath).
 */
@Slf4j
@Service
public class HrSignatureService {

    private static final Set<Role.RoleName> HR_SIGNATORY_ROLES = Set.of(
            Role.RoleName.HR_MANAGER,
            Role.RoleName.COMPANY_ADMIN,
            Role.RoleName.ENTERPRISE_ADMIN,
            Role.RoleName.BRANCH_ADMIN,
            Role.RoleName.COMPANY_MANAGER,
            Role.RoleName.CEO,
            Role.RoleName.SUPER_ADMIN,
            Role.RoleName.PLATFORM_SUPER_ADMIN
    );

    private final FileUploadService fileUploadService;
    private final CompanyRepository companyRepository;
    private final EmployeeRepository employeeRepository;
    private final EmployeeDocumentRepository documentRepository;
    private final UserRoleRepository userRoleRepository;

    @Autowired
    public HrSignatureService(FileUploadService fileUploadService,
                              CompanyRepository companyRepository,
                              EmployeeRepository employeeRepository,
                              EmployeeDocumentRepository documentRepository,
                              UserRoleRepository userRoleRepository) {
        this.fileUploadService = fileUploadService;
        this.companyRepository = companyRepository;
        this.employeeRepository = employeeRepository;
        this.documentRepository = documentRepository;
        this.userRoleRepository = userRoleRepository;
    }

    public record HrSignatoryOption(
            Long employeeId,
            String name,
            String badgeId,
            String designation,
            String department,
            String photoPath,
            boolean isHrRole,
            boolean hasSignatureDocument,
            String signatureDocumentTitle
    ) {}

    public record SignatoryReadiness(
            Long hrEmployeeId,
            String hrName,
            String hrDesignation,
            boolean logoReady,
            String orgName,
            String logoDataUrl,
            boolean signatureReady,
            String signatureSource,
            String signatureDocumentTitle,
            String signatureDataUrl,
            String signatureMessage,
            boolean stampReady,
            String stampDataUrl,
            boolean ready
    ) {}

    private record ResolvedSignature(
            byte[] bytes,
            String source,
            String documentTitle,
            String message
    ) {}

    @Transactional(readOnly = true)
    public List<HrSignatoryOption> listHrSignatories(Long activeCompanyId) {
        List<Employee> scoped = employeeRepository.findAll(ScopeFilter.<Employee>byCompanyOrAll()).stream()
                .filter(Employee::isActive)
                .toList();
        if (scoped.isEmpty()) return List.of();

        Set<Long> companyIds = scoped.stream()
                .map(e -> e.getCompany() != null ? e.getCompany().getId() : null)
                .filter(Objects::nonNull)
                .collect(Collectors.toCollection(LinkedHashSet::new));
        if (activeCompanyId != null) companyIds.add(activeCompanyId);

        // Also include parent Head Office IDs so enterprise HR roles assigned at HO match
        if (companyRepository != null && !companyIds.isEmpty()) {
            List<Long> extraHo = new ArrayList<>();
            for (Long cid : companyIds) {
                companyRepository.findByIdPublic(cid)
                        .map(Company::getParentCompanyId)
                        .ifPresent(extraHo::add);
            }
            companyIds.addAll(extraHo);
        }

        Set<Long> hrUserIds = new HashSet<>();
        if (userRoleRepository != null && !companyIds.isEmpty()) {
            try {
                for (UserRole ur : userRoleRepository.findByCompanyIdIn(new ArrayList<>(companyIds))) {
                    if (ur != null && ur.isActive()
                            && ur.getUser() != null && ur.getUser().getId() != null
                            && ur.getRole() != null && HR_SIGNATORY_ROLES.contains(ur.getRole().getName())) {
                        hrUserIds.add(ur.getUser().getId());
                    }
                }
            } catch (Exception ex) {
                log.debug("Could not resolve HR user roles for companies {}: {}", companyIds, ex.getMessage());
            }
        }

        List<Employee> hrCandidates = new ArrayList<>();
        for (Employee emp : scoped) {
            if (isHrCandidate(emp, hrUserIds)) {
                hrCandidates.add(emp);
            }
        }
        // Fallback to all active company employees if no HR role/department has been tagged yet
        List<Employee> listToReturn = hrCandidates.isEmpty() ? scoped : hrCandidates;

        return listToReturn.stream()
                .map(emp -> {
                    boolean hasRole = emp.getUser() != null && emp.getUser().getId() != null
                            && hrUserIds.contains(emp.getUser().getId());
                    EmployeeDocument sigDoc = findBestSignatureDocument(emp.getId());
                    boolean hasSig = sigDoc != null && loadValidImageBytes(sigDoc.getFilePath()) != null;
                    return new HrSignatoryOption(
                            emp.getId(),
                            fullName(emp),
                            emp.getBadgeId(),
                            designationOf(emp),
                            emp.getDepartment() != null ? emp.getDepartment().getName() : "",
                            emp.getPhotoPath(),
                            hasRole,
                            hasSig,
                            hasSig ? sigDoc.getTitle() : null
                    );
                })
                .sorted(Comparator
                        .comparing(HrSignatoryOption::isHrRole).reversed()
                        .thenComparing(Comparator.comparing(HrSignatoryOption::hasSignatureDocument).reversed())
                        .thenComparing(o -> o.name() == null ? "" : o.name().toLowerCase(Locale.ENGLISH)))
                .toList();
    }

    @Transactional(readOnly = true)
    public SignatoryReadiness checkReadiness(Long hrEmployeeId, Long activeCompanyId) {
        Employee hr = employeeRepository.findById(hrEmployeeId)
                .orElseThrow(() -> new ResourceNotFoundException("HR Employee", hrEmployeeId));

        Company company = hr.getCompany();
        if (company == null && activeCompanyId != null && companyRepository != null) {
            company = companyRepository.findByIdPublic(activeCompanyId).orElse(null);
        }
        Long companyId = company != null ? company.getId() : activeCompanyId;

        // 1. Check Organization Logo
        BrandedEmailLayout.OrgBranding branding = BrandedEmailLayout.resolveBranding(company, companyRepository, fileUploadService);
        boolean logoReady = branding != null && branding.hasInlineLogo();
        String logoDataUrl = logoReady
                ? "data:" + branding.logoMimeType() + ";base64," + Base64.getEncoder().encodeToString(branding.logoBytes())
                : null;
        String orgName = branding != null ? branding.orgName() : (company != null ? company.getName() : "Organization");

        // 2. Check HR Signature Document (with Company Settings signature fallback)
        String hrName = fullName(hr);
        ResolvedSignature sig = resolveSignatorySignature(hrEmployeeId, hrName, companyId);
        boolean signatureReady = sig.bytes() != null;

        // 3. Optional Company Stamp from Company Settings
        byte[] stampBytes = loadCompanyStampBytes(companyId);
        boolean stampReady = stampBytes != null;

        return new SignatoryReadiness(
                hr.getId(),
                hrName,
                designationOf(hr),
                logoReady,
                orgName,
                logoDataUrl,
                signatureReady,
                sig.source(),
                sig.documentTitle(),
                signatureReady ? toDataUrl(sig.bytes()) : null,
                sig.message(),
                stampReady,
                stampReady ? toDataUrl(stampBytes) : null,
                logoReady && signatureReady
        );
    }

    @Transactional(readOnly = true)
    public byte[] loadSignatorySignatureBytes(Long hrEmployeeId, Long companyId) {
        return resolveSignatorySignature(hrEmployeeId, null, companyId).bytes();
    }

    @Transactional(readOnly = true)
    public byte[] loadCompanyStampBytes(Long companyId) {
        Company company = resolveCompany(companyId);
        if (company == null) return null;
        byte[] bytes = loadValidImageBytes(company.getStampPath());
        if (bytes != null) return bytes;
        if (company.getParentCompanyId() != null) {
            Company ho = resolveCompany(company.getParentCompanyId());
            if (ho != null) return loadValidImageBytes(ho.getStampPath());
        }
        return null;
    }

    private ResolvedSignature resolveSignatorySignature(Long hrEmployeeId, String hrName, Long companyId) {
        String nonImageNotice = null;
        if (hrEmployeeId != null && documentRepository != null) {
            EmployeeDocument doc = findBestSignatureDocument(hrEmployeeId);
            if (doc != null && doc.getFilePath() != null && !doc.getFilePath().isBlank()) {
                byte[] imgBytes = loadValidImageBytes(doc.getFilePath());
                if (imgBytes != null) {
                    return new ResolvedSignature(
                            imgBytes,
                            "EMPLOYEE_DOCUMENT",
                            doc.getTitle(),
                            "Fetched from " + (hrName != null ? hrName + "'s" : "HR") + " Employee Documents (" + doc.getTitle() + ")"
                    );
                }
                nonImageNotice = "Found '" + doc.getTitle() + "' in Employee Documents, but signature must be a PNG or JPG image.";
            }
        }

        // Fallback to Company Settings signature if uploaded there
        byte[] companySig = loadCompanyProfileSignatureBytes(companyId);
        if (companySig != null) {
            return new ResolvedSignature(
                    companySig,
                    "COMPANY_PROFILE",
                    "Organization Signature (Company Settings)",
                    "Fetched from Organization Signature in Company Settings"
            );
        }

        String label = hrName != null && !hrName.isBlank() ? hrName : "this HR";
        String msg = nonImageNotice != null
                ? nonImageNotice
                : "Upload a 'Signature' image (PNG/JPG) under " + label + "'s Employee Documents (or Company Settings).";
        return new ResolvedSignature(null, "NONE", null, msg);
    }

    private EmployeeDocument findBestSignatureDocument(Long employeeId) {
        if (employeeId == null || documentRepository == null) return null;
        List<EmployeeDocument> docs = documentRepository.findByEmployeeId(employeeId);
        if (docs == null || docs.isEmpty()) return null;

        return docs.stream()
                .filter(d -> d != null && d.isActive())
                .filter(d -> d.getStatus() != EmployeeDocument.DocumentStatus.REJECTED)
                .filter(d -> d.getFilePath() != null && !d.getFilePath().isBlank())
                .filter(d -> isSignatureTitle(d.getTitle()))
                .max(Comparator
                        .comparingInt((EmployeeDocument d) -> statusRank(d.getStatus()))
                        .thenComparing(d -> d.getCreatedAt() != null ? d.getCreatedAt() : java.time.LocalDateTime.MIN)
                        .thenComparingLong(d -> d.getId() != null ? d.getId() : 0L))
                .orElse(null);
    }

    private static boolean isSignatureTitle(String title) {
        if (title == null || title.isBlank()) return false;
        String t = title.trim().toLowerCase(Locale.ENGLISH);
        return t.contains("signature") || t.equals("sign") || t.startsWith("sign ")
                || t.endsWith(" sign") || t.contains("e-sign") || t.contains("esign");
    }

    private static int statusRank(EmployeeDocument.DocumentStatus status) {
        if (status == EmployeeDocument.DocumentStatus.APPROVED) return 3;
        if (status == EmployeeDocument.DocumentStatus.SUBMITTED) return 2;
        return 1;
    }

    private boolean isHrCandidate(Employee emp, Set<Long> hrUserIds) {
        if (emp.getUser() != null && emp.getUser().getId() != null && hrUserIds.contains(emp.getUser().getId())) {
            return true;
        }
        String dept = emp.getDepartment() != null && emp.getDepartment().getName() != null
                ? emp.getDepartment().getName().toLowerCase(Locale.ENGLISH) : "";
        String pos = designationOf(emp).toLowerCase(Locale.ENGLISH);
        return dept.contains("hr") || dept.contains("human resource")
                || pos.contains("hr") || pos.contains("human resource")
                || pos.contains("partner") || pos.contains("director") || pos.contains("ceo");
    }

    private byte[] loadCompanyProfileSignatureBytes(Long companyId) {
        Company company = resolveCompany(companyId);
        if (company == null) return null;
        byte[] bytes = loadValidImageBytes(company.getSignaturePath());
        if (bytes != null) return bytes;
        if (company.getParentCompanyId() != null) {
            Company ho = resolveCompany(company.getParentCompanyId());
            if (ho != null) return loadValidImageBytes(ho.getSignaturePath());
        }
        return null;
    }

    private Company resolveCompany(Long companyId) {
        if (companyId == null || companyRepository == null) return null;
        try {
            return companyRepository.findByIdPublic(companyId).orElse(null);
        } catch (Exception ex) {
            log.debug("Could not resolve company {}: {}", companyId, ex.getMessage());
            return null;
        }
    }

    private byte[] loadValidImageBytes(String relativePath) {
        if (relativePath == null || relativePath.isBlank()) return null;
        String lower = relativePath.trim().toLowerCase(Locale.ENGLISH);
        if (lower.endsWith(".pdf") || lower.endsWith(".svg") || lower.endsWith(".doc") || lower.endsWith(".docx")) {
            return null;
        }
        try {
            Path resolved = fileUploadService.resolve(relativePath.trim());
            if (resolved == null || !Files.isRegularFile(resolved)) return null;
            byte[] raw = Files.readAllBytes(resolved);
            if (raw.length == 0) return null;
            BufferedImage img = ImageIO.read(new ByteArrayInputStream(raw));
            if (img == null || img.getWidth() <= 0 || img.getHeight() <= 0) return null;
            return raw;
        } catch (Exception ex) {
            log.debug("Could not load image {}: {}", relativePath, ex.getMessage());
            return null;
        }
    }

    private static String toDataUrl(byte[] bytes) {
        String mime = detectMime(bytes);
        return "data:" + mime + ";base64," + Base64.getEncoder().encodeToString(bytes);
    }

    private static String detectMime(byte[] bytes) {
        if (bytes.length >= 3 && (bytes[0] & 0xFF) == 0xFF && (bytes[1] & 0xFF) == 0xD8 && (bytes[2] & 0xFF) == 0xFF) {
            return "image/jpeg";
        }
        if (bytes.length >= 4 && bytes[0] == 'G' && bytes[1] == 'I' && bytes[2] == 'F') {
            return "image/gif";
        }
        return "image/png";
    }

    private static String fullName(Employee emp) {
        if (emp == null) return "";
        String f = emp.getFirstName() != null ? emp.getFirstName().trim() : "";
        String l = emp.getLastName() != null ? emp.getLastName().trim() : "";
        return (f + " " + l).trim();
    }

    private static String designationOf(Employee emp) {
        if (emp == null) return "HR Manager";
        if (emp.getJobPosition() != null && emp.getJobPosition().getName() != null) {
            return emp.getJobPosition().getName();
        }
        if (emp.getJobRole() != null && emp.getJobRole().getName() != null) {
            return emp.getJobRole().getName();
        }
        return "HR Manager";
    }
}
