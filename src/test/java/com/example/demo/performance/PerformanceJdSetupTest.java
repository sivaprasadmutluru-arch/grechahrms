package com.example.demo.performance;

import com.example.demo.base.entity.*;
import com.example.demo.base.repository.*;
import org.junit.jupiter.api.*;
import org.mockito.*;
import org.springframework.security.core.Authentication;
import org.springframework.web.server.ResponseStatusException;
import com.fasterxml.jackson.databind.node.ObjectNode;
import java.util.*;
import static com.example.demo.performance.PerformanceWorkflow.object;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class PerformanceJdSetupTest {
 @Mock PerformanceStore store; @Mock PerformanceAccess access;
 @Mock DepartmentRepository departments; @Mock JobPositionRepository positions;
 @Mock CompanyRepository companies;
 @Mock com.example.demo.employee.repository.EmployeeRepository employees;
 @InjectMocks PerformanceService service;
 AutoCloseable mocks; Authentication hr; Company company; Department dept; JobPosition position;
 @BeforeEach void setup(){
  mocks=MockitoAnnotations.openMocks(this);hr=mock(Authentication.class);company=new Company();company.setId(12L);
  dept=new Department();dept.setId(3L);dept.setName("HR");dept.setCompany(company);dept.setActive(true);
  position=new JobPosition();position.setId(9L);position.setName("HR Manager");position.setCompany(company);position.setDepartment(dept);position.setActive(true);
  when(access.scope(hr)).thenReturn(new PerformanceAccess.Scope(87L,company,null,true));
  var manager=new com.example.demo.employee.entity.Employee();manager.setId(30L);manager.setFirstName("HR");manager.setLastName("Director");manager.setActive(true);manager.setCompany(company);
  when(employees.findById(30L)).thenReturn(Optional.of(manager));
  when(companies.lockForPerformanceSetup(12L)).thenReturn(Optional.of(company));
  when(store.get(anyLong(),eq("library"),anyString())).thenReturn(new PerformanceStore.Document(0,object()));
  // Test the write transaction without unrelated library read dependencies.
  service=spy(service);doReturn(object()).when(service).library(hr);
 }
 @AfterEach void close() throws Exception {mocks.close();}
 ObjectNode request(){var p=object().put("title","HR Manager").put("departmentName","HR");p.set("fields",object().put("purpose","Lead people operations"));return p;}
 @Test void createsDepartmentAndPositionOnlyTogetherWithSavedJd(){
  when(departments.findByCompanyId(12L)).thenReturn(List.of());when(positions.findByCompanyId(12L)).thenReturn(List.of());
  when(departments.save(any())).thenAnswer(c->{Department d=c.getArgument(0);d.setId(3L);return d;});
  when(positions.save(any())).thenAnswer(c->{JobPosition p=c.getArgument(0);p.setId(9L);return p;});
  assertEquals("position-9",service.createRoleAndJobDescription(hr,request()).path("createdRoleId").asText());
  verify(departments).save(argThat(d->d.getCompany().getId()==12L&&d.getName().equals("HR")));
  verify(positions).save(argThat(p->p.getDepartment().getId()==3L&&p.getName().equals("HR Manager")));
  verify(store).save(eq(12L),eq("library"),eq("position-9"),eq(0L),argThat(d->d.path("draft").path("purpose").asText().contains("people")));
 }
 @Test void reusesNamesCaseInsensitivelyWithoutDuplicateSetup(){
  when(departments.findByCompanyId(12L)).thenReturn(List.of(dept));when(positions.findByCompanyId(12L)).thenReturn(List.of(position));
  service.createRoleAndJobDescription(hr,request().put("title","  hr   MANAGER ").put("departmentName"," hr "));
  verify(departments,never()).save(any());verify(positions,never()).save(any());
 }
 @Test void existingPositionAndDepartmentAreValidatedAndNotMutated(){
  when(departments.findById(3L)).thenReturn(Optional.of(dept));when(positions.findById(9L)).thenReturn(Optional.of(position));
  service.createRoleAndJobDescription(hr,request().put("departmentId",3).put("positionId",9));
  verify(departments,never()).save(any());verify(positions,never()).save(any());
 }
 @Test void anotherCompanyDepartmentIsRejected(){
  var other=new Company();other.setId(99L);dept.setCompany(other);when(departments.findById(3L)).thenReturn(Optional.of(dept));
  assertThrows(ResponseStatusException.class,()->service.createRoleAndJobDescription(hr,request().put("departmentId",3)));
  verify(positions,never()).save(any());verify(store,never()).save(anyLong(),anyString(),anyString(),anyLong(),any());
 }
 @Test void staleExistingJdCannotBeOverwritten(){
  when(departments.findByCompanyId(12L)).thenReturn(List.of(dept));when(positions.findByCompanyId(12L)).thenReturn(List.of(position));
  when(store.get(12L,"library","position-9")).thenReturn(new PerformanceStore.Document(4,object()));
  var error=assertThrows(ResponseStatusException.class,()->service.createRoleAndJobDescription(hr,request()));assertEquals(409,error.getStatusCode().value());
  verify(store,never()).save(anyLong(),anyString(),anyString(),anyLong(),any());
 }
 @Test void emptyJdAndNonHrCannotCreateSetup(){
  assertThrows(ResponseStatusException.class,()->service.createRoleAndJobDescription(hr,object().put("title","New title").put("departmentName","New department")));
  when(access.scope(hr)).thenReturn(new PerformanceAccess.Scope(87L,company,null,false));
  assertThrows(ResponseStatusException.class,()->service.createRoleAndJobDescription(hr,request()));
  verify(departments,never()).save(any());verify(positions,never()).save(any());
 }
 @Test void editingExistingJdPreservesPublishedHistory(){
  when(departments.findByCompanyId(12L)).thenReturn(List.of(dept));when(positions.findByCompanyId(12L)).thenReturn(List.of(position));
  var doc=object();doc.putArray("versions").add(object().put("version",1));
  when(store.get(12L,"library","position-9")).thenReturn(new PerformanceStore.Document(4,doc));
  service.createRoleAndJobDescription(hr,request().put("revision",4));
  verify(store).save(eq(12L),eq("library"),eq("position-9"),eq(4L),argThat(d->d.path("versions").size()==1&&d.has("draft")));
 }
 @Test void publishesAnUploadedDocumentWithoutAnyStructuredSectionInput(){
  when(departments.findByCompanyId(12L)).thenReturn(List.of(dept));when(positions.findByCompanyId(12L)).thenReturn(List.of(position));
  var payload=request().put("publish",true);payload.set("fields",object().put("documentText","Complete HR Manager JD from uploaded file").put("reportingManagerId",30L));
  service.createRoleAndJobDescription(hr,payload);
  verify(store).save(eq(12L),eq("library"),eq("position-9"),eq(0L),argThat(d->d.path("versions").get(0).path("fields").path("documentText").asText().equals("Complete HR Manager JD from uploaded file")));
 }
}
