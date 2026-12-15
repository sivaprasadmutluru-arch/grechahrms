package com.example.demo.base.controller;

import com.example.demo.base.entity.Company;
import com.example.demo.base.entity.WorkType;
import com.example.demo.base.repository.CompanyRepository;
import com.example.demo.base.repository.WorkTypeRepository;
import com.example.demo.common.context.CompanyContext;
import com.example.demo.common.exception.BadRequestException;
import com.example.demo.employee.repository.EmployeeRepository;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;

import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

class WorkTypeStandardTest {

    @AfterEach
    void cleanupContext() {
        CompanyContext.clear();
    }

    private BaseExtrasController newController(
            WorkTypeRepository workTypeRepo,
            CompanyRepository companyRepo,
            EmployeeRepository empRepo
    ) {
        return new BaseExtrasController(
                null, null, null, null, null, null, null, null,
                workTypeRepo, null, null, null, null, null, null, null,
                null, null, companyRepo, empRepo, null, null, null, null,
                null, null, null, null, null
        );
    }

    @Test
    void rejectsCaseAndSpaceVariantDuplicatesOnCreate() {
        WorkTypeRepository wtRepo = mock(WorkTypeRepository.class);
        CompanyRepository coRepo = mock(CompanyRepository.class);
        EmployeeRepository empRepo = mock(EmployeeRepository.class);

        Company co = new Company();
        co.setId(7L);
        when(coRepo.findById(7L)).thenReturn(Optional.of(co));

        WorkType existing = new WorkType();
        existing.setId(3L);
        existing.setName("Full Time");
        existing.setCompany(co);
        when(wtRepo.findByCompanyId(7L)).thenReturn(List.of(existing));

        CompanyContext.set(7L);
        BaseExtrasController controller = newController(wtRepo, coRepo, empRepo);

        WorkType dup1 = new WorkType();
        dup1.setName("  fulltime  ");
        assertThrows(BadRequestException.class, () -> controller.createWorkType(dup1));

        WorkType dup2 = new WorkType();
        dup2.setName("Full-Time");
        assertThrows(BadRequestException.class, () -> controller.createWorkType(dup2));

        verify(wtRepo, never()).save(any());
    }

    @Test
    void blocksDeleteWhenEmployeesAreAssigned() {
        WorkTypeRepository wtRepo = mock(WorkTypeRepository.class);
        CompanyRepository coRepo = mock(CompanyRepository.class);
        EmployeeRepository empRepo = mock(EmployeeRepository.class);

        Company co = new Company();
        co.setId(7L);
        when(coRepo.findById(7L)).thenReturn(Optional.of(co));

        WorkType wt = new WorkType();
        wt.setId(3L);
        wt.setName("Full Time");
        wt.setCompany(co);
        when(wtRepo.findById(3L)).thenReturn(Optional.of(wt));
        when(empRepo.countByWorkTypeId(3L)).thenReturn(2L);

        CompanyContext.set(7L);
        BaseExtrasController controller = newController(wtRepo, coRepo, empRepo);

        BadRequestException ex = assertThrows(BadRequestException.class, () -> controller.deleteWorkType(3L));
        assertTrue(ex.getMessage().contains("2 employees"));
        verify(wtRepo, never()).delete(any(WorkType.class));
    }

    @Test
    void seedsOnlyMissingStandardWorkTypesIdempotently() {
        WorkTypeRepository wtRepo = mock(WorkTypeRepository.class);
        CompanyRepository coRepo = mock(CompanyRepository.class);
        EmployeeRepository empRepo = mock(EmployeeRepository.class);

        Company co = new Company();
        co.setId(7L);
        when(coRepo.findById(7L)).thenReturn(Optional.of(co));

        WorkType existing = new WorkType();
        existing.setId(3L);
        existing.setName("Full Time");
        existing.setCompany(co);
        List<WorkType> saved = new ArrayList<>();
        when(wtRepo.findByCompanyId(7L)).thenReturn(List.of(existing));
        when(wtRepo.save(any(WorkType.class))).thenAnswer(inv -> {
            WorkType arg = inv.getArgument(0);
            saved.add(arg);
            return arg;
        });

        CompanyContext.set(7L);
        BaseExtrasController controller = newController(wtRepo, coRepo, empRepo);

        var resp = controller.seedStandardWorkTypes();
        assertEquals(5, resp.getBody().get("addedCount"));
        assertEquals(5, saved.size());
        assertFalse(saved.stream().anyMatch(w -> w.getName().equalsIgnoreCase("Full Time")));
    }
}
