package com.example.demo.auth.service;

import com.example.demo.audit.AuditService;
import com.example.demo.auth.dto.*;
import com.example.demo.auth.entity.*;
import com.example.demo.auth.repository.*;
import com.example.demo.auth.security.UserPrincipal;
import com.example.demo.base.entity.Company;
import com.example.demo.base.repository.*;
import com.example.demo.common.context.AccessScopeContext;
import com.example.demo.common.exception.BadRequestException;
import com.example.demo.employee.repository.EmployeeRepository;
import org.junit.jupiter.api.*;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import java.time.LocalDate;
import java.util.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class UserRoleRenewalTest {
    UserRoleRepository assignments=mock(UserRoleRepository.class);
    UserRepository users=mock(UserRepository.class);
    RoleRepository roles=mock(RoleRepository.class);
    CompanyRepository companies=mock(CompanyRepository.class);
    AuditService audit=mock(AuditService.class);
    UserRoleService service=new UserRoleService(assignments,users,roles,companies,mock(EmployeeCompanyGuard.class),audit,mock(DepartmentRepository.class),mock(EmployeeRepository.class));
    User target;Company company;Role role;UserRole old;
    @BeforeEach void setup() {
        authenticate("ROLE_PLATFORM_SUPER_ADMIN");
        target=new User();target.setId(87L);target.setAccountManagerCompanyLimit(6);
        company=new Company();company.setId(12L);company.setName("WonderGifts");
        role=new Role();role.setId(3L);role.setName(Role.RoleName.SUPER_ADMIN);
        old=new UserRole();old.setId(240L);old.setUser(target);old.setCompany(company);old.setRole(role);
        old.setActive(true);old.setAssignmentStatus(UserRole.AssignmentStatus.ACTIVE);
        old.setEffectiveFrom(LocalDate.now().minusMonths(3));old.setExpiresOn(LocalDate.now().minusDays(1));
        when(users.findByIdForUpdate(87L)).thenReturn(Optional.of(target));
        when(users.findById(87L)).thenReturn(Optional.of(target));when(users.getReferenceById(87L)).thenReturn(target);
        when(roles.findByName(Role.RoleName.SUPER_ADMIN)).thenReturn(Optional.of(role));
        when(companies.findById(12L)).thenReturn(Optional.of(company));when(companies.getReferenceById(12L)).thenReturn(company);
        when(assignments.findByUserIdAndCompanyId(87L,12L)).thenReturn(List.of(old));
        when(assignments.save(any())).thenAnswer(invocation->invocation.getArgument(0));
    }
    void authenticate(String authority) {
        UserPrincipal principal=mock(UserPrincipal.class);when(principal.getId()).thenReturn(128L);
        SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken(principal,null,List.of(new SimpleGrantedAuthority(authority))));
    }
    @AfterEach void cleanup(){SecurityContextHolder.clearContext();AccessScopeContext.clear();}
    AssignRoleRequest request(){
        AssignRoleRequest r=new AssignRoleRequest();r.setUserId(87L);r.setCompanyId(12L);r.setRoleName(Role.RoleName.SUPER_ADMIN);
        r.setAccessScope(UserRole.AccessScope.ENTERPRISE);r.setReason("Renew company management access");return r;
    }
    @Test void renewsExpiredActiveRowInPlaceAndAuditsGrant(){
        var dto=service.assignRole(request());
        assertEquals(240L,dto.getId());assertTrue(old.isEffectiveOn(LocalDate.now()));
        assertEquals(LocalDate.now(),old.getEffectiveFrom());assertNull(old.getExpiresOn());assertEquals(128L,old.getGrantedByUserId());
        verify(assignments).save(same(old));verify(audit).log(eq("USER_ROLE"),eq(240L),eq("ASSIGN"),isNull(),anyMap());
    }
    @Test void bulkRenewsExpiredCompanyAndKeepsExistingCompanyIdempotently(){
        Company second=new Company();second.setId(64L);
        UserRole current=new UserRole();current.setUser(target);current.setCompany(second);current.setRole(role);current.setActive(true);
        current.setAssignmentStatus(UserRole.AssignmentStatus.ACTIVE);current.setEffectiveFrom(LocalDate.now());
        when(companies.findById(64L)).thenReturn(Optional.of(second));
        when(assignments.findByUserIdAndCompanyId(87L,64L)).thenReturn(List.of(current));
        BulkAssignRoleRequest r=new BulkAssignRoleRequest();r.setUserId(87L);r.setRoleName(Role.RoleName.SUPER_ADMIN);
        r.setCompanyIds(List.of(12L,64L,12L));r.setAccessScope(UserRole.AccessScope.ENTERPRISE);r.setReason("Renew selected companies");
        assertEquals(2,service.assignMultipleCompanies(r).size());verify(assignments,times(1)).save(same(old));
    }
    @Test void currentAndFutureGrantsStillCannotBeOverwritten(){
        old.setExpiresOn(LocalDate.now());
        assertThrows(BadRequestException.class,()->service.assignRole(request()));
        old.setEffectiveFrom(LocalDate.now().plusDays(3));old.setExpiresOn(null);
        assertThrows(BadRequestException.class,()->service.assignRole(request()));verify(assignments,never()).save(any());
    }
    @Test void renewalCannotBypassAuthorityOrCompanyScope(){
        authenticate("ROLE_EMPLOYEE");assertThrows(BadRequestException.class,()->service.assignRole(request()));
        authenticate("ROLE_SUPER_ADMIN");AccessScopeContext.set(new AccessScopeContext.ScopeData(128L,7L,UserRole.AccessScope.ENTERPRISE,List.of(7L)));
        assertThrows(BadRequestException.class,()->service.assignRole(request()));verify(assignments,never()).save(any());
    }
    @Test void expiryBeforeDefaultEffectiveDateIsRejected(){
        var r=request();r.setExpiresOn(LocalDate.now().minusDays(1));
        assertThrows(BadRequestException.class,()->service.assignRole(r));verify(assignments,never()).save(any());
    }
    @Test void revokedAccountManagerRenewalStillEnforcesCompanyLimit(){
        role.setName(Role.RoleName.ACCOUNT_MANAGER);old.setActive(false);old.setAssignmentStatus(UserRole.AssignmentStatus.REVOKED);
        when(roles.findByName(Role.RoleName.ACCOUNT_MANAGER)).thenReturn(Optional.of(role));
        when(assignments.countActiveCompanies(eq(87L),eq(Role.RoleName.ACCOUNT_MANAGER),any(),eq(UserRole.AssignmentStatus.ACTIVE))).thenReturn(6L);
        var r=request();r.setRoleName(Role.RoleName.ACCOUNT_MANAGER);
        assertThrows(BadRequestException.class,()->service.assignRole(r));verify(assignments,never()).save(any());
    }
    @Test void expiredAccountManagerCanRenewWithPartialAccess(){
        role.setName(Role.RoleName.ACCOUNT_MANAGER);
        when(roles.findByName(Role.RoleName.ACCOUNT_MANAGER)).thenReturn(Optional.of(role));
        var r=request();r.setRoleName(Role.RoleName.ACCOUNT_MANAGER);r.setAccessLevel(UserRole.AccessLevel.PARTIAL);
        service.assignRole(r);
        assertTrue(old.isEffectiveOn(LocalDate.now()));assertEquals(UserRole.AccessLevel.PARTIAL,old.getAccessLevel());
        verify(assignments).save(same(old));
    }
}
