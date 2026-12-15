package com.example.demo.base.service;

import com.example.demo.base.entity.Company;
import com.example.demo.base.entity.Department;
import com.example.demo.base.entity.JobPosition;
import com.example.demo.base.entity.Organization;
import com.example.demo.base.repository.CompanyRepository;
import com.example.demo.base.repository.DepartmentRepository;
import com.example.demo.base.repository.JobPositionRepository;
import com.example.demo.common.tenant.TenantContext;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

/**
 * Seeds starter Departments and Job Positions for an organization/company based on its industry.
 * Always idempotent and non-destructive: existing departments and positions are never overwritten or duplicated.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class IndustryTemplateService {

    private final DepartmentRepository departmentRepository;
    private final JobPositionRepository jobPositionRepository;
    private final CompanyRepository companyRepository;

    @org.springframework.context.annotation.Lazy
    @org.springframework.beans.factory.annotation.Autowired
    private IndustryTemplateService self;

    public record SeedResult(
            String industry,
            String industryLabel,
            int departmentsCreated,
            int positionsCreated,
            int departmentsSkipped,
            int positionsSkipped
    ) {}

    /**
     * Called inside an active tenant transaction (e.g. TenantProvisioningService) for a brand-new company.
     * Skips cleanly if the company already has departments. All industries include common positions.
     */
    @Transactional
    public SeedResult seedForCompanyIfEmpty(Company company, String industryCode) {
        if (company == null || company.getId() == null) {
            return new SeedResult("GENERAL", "General Business", 0, 0, 0, 0);
        }
        String normalized = IndustryTemplateCatalog.normalizeCode(industryCode);
        IndustryTemplateCatalog.IndustryTemplate template = IndustryTemplateCatalog.find(normalized);
        if (template.departments().isEmpty()) {
            return new SeedResult(template.code(), template.label(), 0, 0, 0, 0);
        }
        List<Department> existingDepts = departmentRepository.findByCompanyIdAndIsActiveTrue(company.getId());
        if (!existingDepts.isEmpty()) {
            return new SeedResult(template.code(), template.label(), 0, 0, existingDepts.size(), 0);
        }
        return seedForCompany(company, normalized);
    }

    /**
     * Idempotently seeds missing starter Departments and Job Positions for a single company
     * in the currently active TenantContext.
     */
    @Transactional
    public SeedResult seedForCompany(Company company, String industryCode) {
        String normalized = IndustryTemplateCatalog.normalizeCode(industryCode);
        IndustryTemplateCatalog.IndustryTemplate template = IndustryTemplateCatalog.find(normalized);
        if (template.departments().isEmpty()) {
            return new SeedResult(template.code(), template.label(), 0, 0, 0, 0);
        }

        // Load existing active departments & positions for this company so we never duplicate
        Map<String, Department> deptByName = new HashMap<>();
        for (Department dept : departmentRepository.findByCompanyId(company.getId())) {
            if (dept.getName() == null) continue;
            String key = normalizeName(dept.getName());
            if (dept.isActive() || !deptByName.containsKey(key)) {
                deptByName.put(key, dept);
            }
        }

        Map<Long, Set<String>> existingPosByDept = new HashMap<>();
        for (JobPosition pos : jobPositionRepository.findByCompanyId(company.getId())) {
            if (!pos.isActive() || pos.getDepartment() == null || pos.getName() == null) continue;
            existingPosByDept
                    .computeIfAbsent(pos.getDepartment().getId(), k -> new HashSet<>())
                    .add(normalizeName(pos.getName()));
        }

        int deptsCreated = 0;
        int deptsSkipped = 0;
        int posCreated = 0;
        int posSkipped = 0;

        for (IndustryTemplateCatalog.DepartmentTemplate deptTpl : template.departments()) {
            String deptKey = normalizeName(deptTpl.name());
            Department dept = deptByName.get(deptKey);
            if (dept == null) {
                dept = new Department();
                dept.setName(deptTpl.name());
                dept.setCompany(company);
                dept.setActive(true);
                dept = departmentRepository.save(dept);
                deptByName.put(deptKey, dept);
                deptsCreated++;
            } else if (!dept.isActive()) {
                dept.setActive(true);
                dept = departmentRepository.save(dept);
                deptsCreated++;
            } else {
                deptsSkipped++;
            }

            Set<String> existingPos = existingPosByDept.computeIfAbsent(dept.getId(), k -> new HashSet<>());
            for (String posName : deptTpl.positions()) {
                String posKey = normalizeName(posName);
                if (existingPos.contains(posKey)) {
                    posSkipped++;
                    continue;
                }
                JobPosition pos = new JobPosition();
                pos.setName(posName);
                pos.setDepartment(dept);
                pos.setCompany(company);
                pos.setActive(true);
                jobPositionRepository.save(pos);
                existingPos.add(posKey);
                posCreated++;
            }
        }

        log.info("[IndustryTemplate] Seeded company {} ({}) with industry {}: +{} depts, +{} positions",
                company.getId(), company.getName(), template.code(), deptsCreated, posCreated);
        return new SeedResult(template.code(), template.label(), deptsCreated, posCreated, deptsSkipped, posSkipped);
    }

    /**
     * Seeds all active companies belonging to an Organization (switching TenantContext per company schema).
     */
    public SeedResult seedForOrganization(Organization organization, String industryCode) {
        String normalized = IndustryTemplateCatalog.normalizeCode(industryCode);
        IndustryTemplateCatalog.IndustryTemplate template = IndustryTemplateCatalog.find(normalized);
        List<Company> orgCompanies = companyRepository.findByOrganizationId(organization.getId()).stream()
                .filter(c -> c.isActive() && c.getArchivedAt() == null)
                .toList();

        int totalDeptsCreated = 0;
        int totalPosCreated = 0;
        int totalDeptsSkipped = 0;
        int totalPosSkipped = 0;

        String previousTenant = TenantContext.getTenant();
        try {
            for (Company company : orgCompanies) {
                String schema = resolveSchema(company);
                if (schema == null || schema.isBlank()) continue;
                TenantContext.setTenant(schema);
                SeedResult res = self.seedCompanyInNewTransaction(company.getId(), normalized);
                totalDeptsCreated += res.departmentsCreated();
                totalPosCreated += res.positionsCreated();
                totalDeptsSkipped += res.departmentsSkipped();
                totalPosSkipped += res.positionsSkipped();
            }
        } finally {
            if (previousTenant != null) TenantContext.setTenant(previousTenant);
            else TenantContext.clear();
        }

        return new SeedResult(template.code(), template.label(),
                totalDeptsCreated, totalPosCreated, totalDeptsSkipped, totalPosSkipped);
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public SeedResult seedCompanyInNewTransaction(Long companyId, String industryCode) {
        Company company = companyRepository.findByIdPublic(companyId).orElse(null);
        if (company == null) {
            IndustryTemplateCatalog.IndustryTemplate tpl = IndustryTemplateCatalog.find(industryCode);
            return new SeedResult(tpl.code(), tpl.label(), 0, 0, 0, 0);
        }
        return seedForCompany(company, industryCode);
    }

    private String resolveSchema(Company company) {
        if (company.getSchemaName() != null && !company.getSchemaName().isBlank()) {
            return company.getSchemaName();
        }
        if (company.getParentCompanyId() != null) {
            return companyRepository.findByIdPublic(company.getParentCompanyId())
                    .map(Company::getSchemaName)
                    .orElse(null);
        }
        return null;
    }

    private static String normalizeName(String value) {
        return value == null ? "" : value.trim().replaceAll("\\s+", " ").toLowerCase(Locale.ENGLISH);
    }
}
