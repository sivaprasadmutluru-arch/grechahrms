package com.example.demo.performance;

import com.example.demo.auth.entity.User;
import com.example.demo.auth.entity.UserRole;
import com.example.demo.auth.security.UserPrincipal;
import com.example.demo.base.entity.Company;
import com.example.demo.base.entity.JobPosition;
import com.example.demo.base.repository.CompanyRepository;
import com.example.demo.base.repository.DepartmentRepository;
import com.example.demo.base.repository.JobPositionRepository;
import com.example.demo.common.context.AccessScopeContext;
import com.example.demo.common.tenant.TenantContext;
import com.example.demo.employee.entity.Employee;
import com.example.demo.employee.repository.EmployeeRepository;
import com.example.demo.employee.service.ReportingManagerService;
import org.junit.jupiter.api.*;
import org.mockito.*;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.web.server.ResponseStatusException;
import java.util.*;
import static com.example.demo.performance.PerformanceWorkflow.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

/** Uses real PerformanceAccess and signed-in role/scope principals, not UI preview flags. */
class PerformanceMasterJdPermissionsTest {
    @Mock PerformanceStore store;
    @Mock EmployeeRepository employees;
    @Mock CompanyRepository companies;
    @Mock ReportingManagerService reportingManagers;
    @Mock JobPositionRepository positions;
    @Mock com.example.demo.base.repository.JobRoleRepository roles;
    @Mock DepartmentRepository departments;
    @InjectMocks PerformanceService service;
    private AutoCloseable mocks;
    private Company company;
    private Employee manager, worker;
    private JobPosition position;
    private final Map<String,PerformanceStore.Document> documents = new LinkedHashMap<>();

    @BeforeEach void setup() {
        mocks = MockitoAnnotations.openMocks(this);
        ReflectionTestUtils.setField(service,"access",new PerformanceAccess(employees,companies,reportingManagers));
        company = new Company();company.setId(1L);company.setSchemaName("permission_test");
        company.setCompanyType(Company.CompanyType.HEAD_OFFICE);company.setActive(true);
        position = new JobPosition();position.setId(5L);position.setName("Engineer");position.setActive(true);
        worker = new Employee();worker.setId(20L);worker.setCompany(company);worker.setJobPosition(position);
        manager = new Employee();manager.setId(30L);manager.setCompany(company);manager.setFirstName("Team");manager.setLastName("Manager");
        when(companies.findByIdPublic(1L)).thenReturn(Optional.of(company));
        when(employees.findByUserId(2L)).thenReturn(Optional.of(manager));
        when(employees.findByUserId(3L)).thenReturn(Optional.of(worker));
        when(employees.findById(30L)).thenReturn(Optional.of(manager));
        when(employees.findByCompanyIdAndIsActiveTrue(1L)).thenReturn(List.of(manager,worker));
        when(reportingManagers.resolve(worker)).thenReturn(manager);
        when(reportingManagers.directReports(manager)).thenReturn(List.of(worker));
        when(positions.findByCompanyId(1L)).thenReturn(List.of(position));
        var master=object();master.putArray("versions").add(object().put("version",1).set("fields",object().put("documentText","Published text")));
        master.set("draft",object().put("documentText","Secret HR-only next version"));
        documents.put("position-5",new PerformanceStore.Document(7,master));
        when(store.list(1L,"library")).thenAnswer(call->documents);
        when(store.get(eq(1L),eq("library"),anyString())).thenAnswer(call->{
            var saved=documents.getOrDefault(call.getArgument(2),new PerformanceStore.Document(0,object()));
            return new PerformanceStore.Document(saved.revision(),saved.data().deepCopy());
        });
        when(store.save(eq(1L),eq("library"),anyString(),anyLong(),any())).thenAnswer(call->{
            var saved=new PerformanceStore.Document(call.<Long>getArgument(3)+1,call.getArgument(4));
            documents.put(call.getArgument(2),saved);return saved;
        });
    }
    @AfterEach void cleanup() throws Exception {AccessScopeContext.clear();TenantContext.clear();mocks.close();}
    private UsernamePasswordAuthenticationToken auth(long id,String role,UserRole.AccessScope scope) {
        var user=new User();user.setId(id);
        AccessScopeContext.set(new AccessScopeContext.ScopeData(id,1L,scope,List.of(1L)));
        TenantContext.setTenant("permission_test");
        return new UsernamePasswordAuthenticationToken(new UserPrincipal(user),null,List.of(new SimpleGrantedAuthority("ROLE_"+role)));
    }

    @Test void actualReportingManagerCannotSaveOrPublishAnyMasterJd() {
        var actor=auth(2,"EMPLOYEE",UserRole.AccessScope.SELF);
        for(boolean publish:List.of(false,true)) {
            var error=assertThrows(ResponseStatusException.class,()->service.updateLibrary(actor,"position-5",7,publish,
                    object().put("documentText","Unauthorized replacement").put("reportingManagerId",30)));
            assertEquals(403,error.getStatusCode().value());
        }
        verify(store,never()).save(anyLong(),anyString(),anyString(),anyLong(),any());
        assertEquals(7,documents.get("position-5").revision());
        assertEquals("Secret HR-only next version",documents.get("position-5").data().path("draft").path("documentText").asText());
    }
    @Test void employeeCannotWriteEvenWithForgedRevisionOrInvalidPublishFields() {
        var actor=auth(3,"EMPLOYEE",UserRole.AccessScope.SELF);
        assertEquals(403,assertThrows(ResponseStatusException.class,
                ()->service.updateLibrary(actor,"position-5",999,true,object())).getStatusCode().value());
        verify(store,never()).get(anyLong(),eq("library"),anyString());
        verify(store,never()).save(anyLong(),anyString(),anyString(),anyLong(),any());
    }
    @Test void hrRoleInDepartmentScopeCannotEscalateToMasterTemplateManagement() {
        var actor=auth(2,"HR_MANAGER",UserRole.AccessScope.DEPARTMENT);
        assertEquals(403,assertThrows(ResponseStatusException.class,
                ()->service.updateLibrary(actor,"position-5",7,false,object())).getStatusCode().value());
        verify(store,never()).save(anyLong(),anyString(),anyString(),anyLong(),any());
    }
    @Test void actualManagerGetsPublishedVersionsOnlyWithoutChangingStoredHrDraft() {
        var visible=service.library(auth(2,"EMPLOYEE",UserRole.AccessScope.SELF));
        var document=visible.path("roles").get(0).path("document");
        assertFalse(document.has("draft"));assertEquals(1,document.size());
        assertEquals("Published text",document.path("versions").get(0).path("fields").path("documentText").asText());
        assertTrue(documents.get("position-5").data().has("draft"));
    }
    @Test void draftOnlyTemplateExposesNoContentOrHiddenFutureMetadataToManager() {
        var privateDraft=object();privateDraft.set("draft",object().put("documentText","Never published"));
        privateDraft.put("privateFutureMetadata","HR only");documents.put("position-5",new PerformanceStore.Document(1,privateDraft));
        var document=service.library(auth(2,"EMPLOYEE",UserRole.AccessScope.SELF)).path("roles").get(0).path("document");
        assertTrue(document.isEmpty());assertTrue(documents.get("position-5").data().has("draft"));
    }
    @Test void employeeCannotFetchACompanyMasterLibraryUsingOwnEmployeeProfile() {
        assertEquals(403,assertThrows(ResponseStatusException.class,
                ()->service.library(auth(3,"EMPLOYEE",UserRole.AccessScope.SELF))).getStatusCode().value());
    }
    @Test void authorisedHrRetainsDraftAccessAndCanSavePublishWithRevisionChecks() {
        for(String role:List.of("HR_MANAGER","COMPANY_ADMIN","PLATFORM_SUPER_ADMIN")) {
            var actor=auth(1,role,UserRole.AccessScope.ENTERPRISE);
            assertTrue(service.library(actor).path("roles").get(0).path("document").has("draft"));
        }
        var actor=auth(1,"HR_MANAGER",UserRole.AccessScope.ENTERPRISE);
        service.updateLibrary(actor,"position-5",7,false,object().put("documentText","Reviewed HR draft"));
        assertEquals(8,documents.get("position-5").revision());
        assertEquals(409,assertThrows(ResponseStatusException.class,()->service.updateLibrary(actor,"position-5",7,false,object())).getStatusCode().value());
        service.updateLibrary(actor,"position-5",8,true,object().put("documentText","Published HR v2").put("reportingManagerId",30));
        var saved=documents.get("position-5");assertEquals(9,saved.revision());assertFalse(saved.data().has("draft"));
        assertEquals(2,saved.data().path("versions").size());
        assertEquals("Published text",saved.data().path("versions").get(0).path("fields").path("documentText").asText());
    }
}
