package com.example.demo.performance;

import com.example.demo.base.entity.Company;
import com.example.demo.base.entity.Department;
import com.example.demo.base.entity.JobPosition;
import com.example.demo.base.repository.*;
import com.example.demo.employee.entity.Employee;
import com.example.demo.employee.repository.EmployeeRepository;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.junit.jupiter.api.*;
import org.mockito.*;
import org.springframework.security.core.Authentication;
import org.springframework.web.server.ResponseStatusException;
import java.util.*;
import static com.example.demo.performance.PerformanceWorkflow.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import static org.mockito.ArgumentMatchers.*;

class PerformanceJdReportingManagerTest {
 @Mock PerformanceStore store; @Mock PerformanceAccess access; @Mock EmployeeRepository employees;
 @Mock CompanyRepository companies; @Mock DepartmentRepository departments; @Mock JobPositionRepository positions;
 @Mock JobRoleRepository roles;
 @InjectMocks PerformanceService service;
 AutoCloseable mocks; Authentication auth; Company company; Employee manager;
 @BeforeEach void setup(){
  mocks=MockitoAnnotations.openMocks(this);auth=mock(Authentication.class);company=new Company();company.setId(12L);
  when(access.scope(auth)).thenReturn(new PerformanceAccess.Scope(87L,company,null,true));
  manager=new Employee();manager.setId(30L);manager.setCompany(company);manager.setActive(true);manager.setFirstName("Poonam");manager.setLastName("Dabur");
  when(employees.findById(30L)).thenReturn(Optional.of(manager));
  var dept=new Department();dept.setId(3L);dept.setName("HR");dept.setActive(true);dept.setCompany(company);
  var pos=new JobPosition();pos.setId(9L);pos.setName("HR Manager");pos.setDepartment(dept);pos.setCompany(company);pos.setActive(true);
  when(companies.lockForPerformanceSetup(12L)).thenReturn(Optional.of(company));
  when(departments.findByCompanyId(12L)).thenReturn(List.of(dept));when(positions.findByCompanyId(12L)).thenReturn(List.of(pos));
  when(store.get(12L,"library","position-9")).thenReturn(new PerformanceStore.Document(0,object()));
  service=spy(service);doReturn(object()).when(service).library(auth);
 }
 @AfterEach void close() throws Exception{mocks.close();}
 ObjectNode payload(ObjectNode fields,boolean publish){var p=object().put("title","HR Manager").put("departmentName","HR").put("publish",publish);p.set("fields",fields);return p;}
 @Test void uploadedJdWithoutSelectionCanBeSavedAsDraftButNotPublished(){
  var fields=object().put("documentText","Full uploaded document");
  var error=assertThrows(ResponseStatusException.class,()->service.createRoleAndJobDescription(auth,payload(fields,true)));
  assertTrue(error.getReason().contains("Select a reporting manager"));verify(store,never()).save(anyLong(),anyString(),anyString(),anyLong(),any());
  service.createRoleAndJobDescription(auth,payload(fields,false));
  verify(store).save(eq(12L),eq("library"),eq("position-9"),eq(0L),argThat(d->d.path("draft").path("documentText").asText().equals("Full uploaded document")));
 }
 @Test void everyPublishPathRejectsMissingManagerIncludingExistingUploadedJd(){
  var fields=object().put("documentText","Full uploaded document");
  assertThrows(ResponseStatusException.class,()->service.updateLibrary(auth,"position-9",0L,true,fields));
  var worker=new Employee();worker.setId(20L);worker.setCompany(company);
  var scope=access.scope(auth);when(access.record(scope,20L)).thenReturn(new PerformanceAccess.RecordAccess(scope,worker,null,false,false));
  when(store.get(12L,"employee","20")).thenReturn(new PerformanceStore.Document(0,object()));
  when(store.get(12L,"settings","company")).thenReturn(new PerformanceStore.Document(0,object()));
  assertThrows(ResponseStatusException.class,()->service.act(auth,20L,"jd-publish",0L,fields));
  verify(store,never()).save(anyLong(),anyString(),anyString(),anyLong(),any());
 }
 @Test void validSelectionPersistsCanonicalNameAndIdWithoutAlteringText(){
  var fields=object().put("documentText","Full uploaded document").put("reportingManagerId",30L).put("reportingTo","Forged label");
  service.createRoleAndJobDescription(auth,payload(fields,true));
  verify(store).save(eq(12L),eq("library"),eq("position-9"),eq(0L),argThat(d->{var saved=latest(d).path("fields");return saved.path("reportingManagerId").asLong()==30L&&saved.path("reportingTo").asText().equals("Poonam Dabur")&&saved.path("documentText").asText().equals("Full uploaded document");}));
 }
 @Test void inactiveForeignMissingAndMalformedManagersCannotPublish(){
  var fields=object().put("documentText","Full document").put("reportingManagerId",30L);
  manager.setActive(false);assertThrows(ResponseStatusException.class,()->service.createRoleAndJobDescription(auth,payload(fields,true)));
  manager.setActive(true);var foreign=new Company();foreign.setId(99L);manager.setCompany(foreign);
  assertThrows(ResponseStatusException.class,()->service.createRoleAndJobDescription(auth,payload(fields,true)));
  when(employees.findById(30L)).thenReturn(Optional.empty());assertThrows(ResponseStatusException.class,()->service.createRoleAndJobDescription(auth,payload(fields,true)));
  fields.put("reportingManagerId","30");assertThrows(ResponseStatusException.class,()->service.createRoleAndJobDescription(auth,payload(fields,true)));
  verify(store,never()).save(anyLong(),anyString(),anyString(),anyLong(),any());
 }
 @Test void anOlderUploadedJdCanGainAManagerInANewVersionWithoutRewritingHistory(){
  var doc=object();publishJd(doc,object().put("documentText","Previously uploaded JD without manager"),87L);
  when(store.get(12L,"library","position-9")).thenReturn(new PerformanceStore.Document(3,doc));
  service.updateLibrary(auth,"position-9",3,true,object().put("documentText","Previously uploaded JD without manager").put("reportingManagerId",30L));
  verify(store).save(eq(12L),eq("library"),eq("position-9"),eq(3L),argThat(d->
    d.path("versions").size()==2&&!publishedVersion(d,1).path("fields").has("reportingManagerId")
      &&publishedVersion(d,2).path("fields").path("reportingManagerId").asLong()==30L
      &&publishedVersion(d,2).path("fields").path("documentText").asText().equals("Previously uploaded JD without manager")));
 }
}
