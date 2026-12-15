package com.example.demo.documents.service;

import com.example.demo.base.entity.Company;
import com.example.demo.base.repository.CompanyRepository;
import com.example.demo.common.tenant.TenantContext;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * Daily scheduler (08:30 Asia/Dubai) that alerts employees and managers about expiring
 * UAE compliance documents (Passport, Emirates ID, Residence Visa, Labour Card, Insurance).
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class DocumentExpiryScheduler {

    private final CompanyRepository companyRepository;
    private final DocumentExpiryService documentExpiryService;

    @Scheduled(cron = "${documents.expiry.cron:0 30 8 * * *}", zone = "Asia/Dubai")
    public void runDaily() {
        String previous = TenantContext.getTenant();
        try {
            for (Company head : companyRepository.findAllHeadOfficesActivePublic()) {
                if (!head.isSchemaReady() || head.getSchemaName() == null || head.getStatus() != Company.CompanyStatus.ACTIVE) {
                    continue;
                }
                try {
                    TenantContext.setTenant(head.getSchemaName());
                    runForCompany(head);
                    companyRepository.findByParentCompanyIdAndIsActiveTruePublic(head.getId()).forEach(this::runForCompany);
                } catch (RuntimeException ex) {
                    log.warn("Document expiry reminders failed for organization {}", head.getId(), ex);
                } finally {
                    TenantContext.setTenant(previous);
                }
            }
        } finally {
            TenantContext.setTenant(previous);
        }
    }

    private void runForCompany(Company company) {
        if (company.getStatus() == Company.CompanyStatus.ACTIVE) {
            documentExpiryService.runDailyRemindersForCompany(company.getId());
        }
    }
}
