package com.example.demo.employee.service;

import com.example.demo.auth.entity.User;
import com.example.demo.auth.entity.UserRole;
import com.example.demo.base.entity.Company;
import com.example.demo.base.entity.Department;
import com.example.demo.common.context.AccessScopeContext;
import com.example.demo.employee.entity.Employee;
import com.example.demo.employee.repository.EmployeeRepository;
import jakarta.persistence.criteria.*;
import org.junit.jupiter.api.*;
import org.mockito.ArgumentCaptor;
import org.springframework.data.domain.*;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.web.server.ResponseStatusException;
import java.util.List;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class EmployeeSearchServiceTest {
 EmployeeRepository employees=mock(EmployeeRepository.class);
 EmployeeSearchService service=new EmployeeSearchService(employees);
 @AfterEach void clear(){AccessScopeContext.clear();}
 void scope(UserRole.AccessScope scope, Long department, Long branch){AccessScopeContext.set(new AccessScopeContext.ScopeData(9L,7L,scope,List.of(7L,8L),department,branch));}
 Employee person(long id,long company,long user,long department,boolean active){
  var e=new Employee();e.setId(id);e.setFirstName("Amina");e.setLastName("Smith");e.setBadgeId("E-"+id);e.setActive(active);
  var c=new Company();c.setId(company);e.setCompany(c);var u=new User();u.setId(user);e.setUser(u);
  var d=new Department();d.setId(department);d.setName("HR");e.setDepartment(d);return e;
 }
 @Test void absentScopeAndUnselectedCompanyAreRejectedBeforeQuerying(){
  assertEquals(403,assertThrows(ResponseStatusException.class,()->service.search(7L,"am")).getStatusCode().value());
  AccessScopeContext.set(new AccessScopeContext.ScopeData(9L,null,null,List.of()));
  assertEquals(400,assertThrows(ResponseStatusException.class,()->service.search(7L,"am")).getStatusCode().value());verifyNoInteractions(employees);
 }
 @Test void anotherAccessibleCompanyStillCannotReplaceTheSelectedCompany(){
  scope(UserRole.AccessScope.ENTERPRISE,null,null);
  assertEquals(403,assertThrows(ResponseStatusException.class,()->service.search(8L,"am")).getStatusCode().value());
  AccessScopeContext.set(new AccessScopeContext.ScopeData(9L,7L,UserRole.AccessScope.BRANCH,List.of(7L)));
  assertThrows(ResponseStatusException.class,()->service.search(99L,"am"));verifyNoInteractions(employees);
 }
 @Test void shortLongAndMissingDepartmentQueriesFailSafely(){
  scope(UserRole.AccessScope.BRANCH,null,null);assertTrue(service.search(7L,"a").isEmpty());
  assertThrows(ResponseStatusException.class,()->service.search(7L,"a".repeat(81)));
  scope(UserRole.AccessScope.DEPARTMENT,null,null);assertTrue(service.search(7L,"am").isEmpty());verifyNoInteractions(employees);
 }
 @Test void resultsAreMinimalActiveAndStrictlySelectedCompanyScoped(){
  scope(UserRole.AccessScope.ENTERPRISE,null,null);
  when(employees.findAll(any(Specification.class),any(Pageable.class))).thenReturn(new PageImpl<>(List.of(person(1,7,9,4,true),person(2,8,9,4,true),person(3,7,9,4,false))));
  var rows=service.search(7L,"am");assertEquals(1,rows.size());assertEquals("Amina Smith",rows.get(0).name());assertEquals(7L,rows.get(0).companyId());
  var page=ArgumentCaptor.forClass(Pageable.class);verify(employees).findAll(any(Specification.class),page.capture());assertEquals(8,page.getValue().getPageSize());
 }
 @Test void selfAndDepartmentScopesNeverReturnPeersOutsideTheirScope(){
  when(employees.findAll(any(Specification.class),any(Pageable.class))).thenReturn(new PageImpl<>(List.of(person(1,7,9,4,true),person(2,7,10,5,true))));
  scope(UserRole.AccessScope.SELF,null,null);assertEquals(1,service.search(7L,"am").size());
  scope(UserRole.AccessScope.DEPARTMENT,4L,null);assertEquals(1,service.search(7L,"am").size());
 }
 @Test void nameTokensMatchInAnyOrderWithoutWeakeningCompanyScope(){
  scope(UserRole.AccessScope.BRANCH,null,null);
  when(employees.findAll(any(Specification.class),any(Pageable.class))).thenReturn(Page.empty());
  service.search(7L,"Smith Amina");
  ArgumentCaptor<Specification<Employee>> spec=ArgumentCaptor.forClass(Specification.class);verify(employees).findAll(spec.capture(),any(Pageable.class));
  Root<Employee> root=mock(Root.class,RETURNS_DEEP_STUBS);CriteriaBuilder cb=mock(CriteriaBuilder.class,RETURNS_DEEP_STUBS);
  spec.getValue().toPredicate(root,mock(CriteriaQuery.class),cb);
  verify(cb).equal(root.get("company").get("id"),7L);verify(cb).isTrue(root.get("isActive"));
  verify(cb,times(2)).like(any(),eq("%smith%"),eq('\\'));
  verify(cb,times(2)).like(any(),eq("%amina%"),eq('\\'));
 }
 @Test void branchSelectionAndSqlPredicateRemainExactAndWildcardSafe(){
  scope(UserRole.AccessScope.ENTERPRISE,null,8L);
  when(employees.findAll(any(Specification.class),any(Pageable.class))).thenReturn(Page.empty());
  service.search(8L,"a%_");
  ArgumentCaptor<Specification<Employee>> spec=ArgumentCaptor.forClass(Specification.class);verify(employees).findAll(spec.capture(),any(Pageable.class));
  Root<Employee> root=mock(Root.class,RETURNS_DEEP_STUBS);CriteriaBuilder cb=mock(CriteriaBuilder.class,RETURNS_DEEP_STUBS);
  spec.getValue().toPredicate(root,mock(CriteriaQuery.class),cb);
  verify(cb).equal(root.get("company").get("id"),8L);verify(cb).isTrue(root.get("isActive"));
  verify(cb,times(2)).like(any(),eq("%a\\%\\_%"),eq('\\'));
 }
}
