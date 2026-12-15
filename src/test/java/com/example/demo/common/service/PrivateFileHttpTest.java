package com.example.demo.common.service;

import com.example.demo.auth.entity.User;
import com.example.demo.auth.entity.UserRole;
import com.example.demo.base.entity.Company;
import com.example.demo.base.repository.CompanyRepository;
import com.example.demo.common.context.AccessScopeContext;
import com.example.demo.common.controller.FileUploadController;
import com.example.demo.common.exception.GlobalExceptionHandler;
import com.example.demo.documents.entity.EmployeeDocument;
import com.example.demo.documents.repository.EmployeeDocumentRepository;
import com.example.demo.employee.entity.Employee;
import com.example.demo.leave.repository.LeaveRequestFileRepository;
import com.example.demo.leave.service.LeaveAttachmentService;
import org.junit.jupiter.api.*;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import java.nio.file.*;
import java.util.List;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

class PrivateFileHttpTest {
    @TempDir Path root;
    private MockMvc mvc;
    private FileUploadService uploads;
    private EmployeeDocumentRepository documents;
    @BeforeEach void setup() throws Exception {
        uploads = new FileUploadService(); ReflectionTestUtils.setField(uploads, "uploadDir", root.toString());
        documents = mock(EmployeeDocumentRepository.class);
        var policy = new StoredFileAccess(documents, mock(LeaveRequestFileRepository.class), mock(LeaveAttachmentService.class));
        mvc = MockMvcBuilders.standaloneSetup(new FileUploadController(uploads, mock(CompanyRepository.class), policy))
                .setControllerAdvice(new GlobalExceptionHandler()).build();
        Files.createDirectories(root.resolve("leave-certificates"));
        Files.writeString(root.resolve("leave-certificates/example.pdf"), "%PDF-synthetic test certificate");
        Files.createDirectories(root.resolve("example/logos"));
        Files.write(root.resolve("example/logos/logo.png"), new byte[]{(byte)137,80,78,71,13,10,26,10});
    }
    @AfterEach void clear() { SecurityContextHolder.clearContext(); AccessScopeContext.clear(); }
    private void login() {
        SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken("employee", null, List.of()));
        AccessScopeContext.set(new AccessScopeContext.ScopeData(10L, 7L, UserRole.AccessScope.SELF, List.of(7L)));
    }
    @Test void knownCertificateUrlWithoutLoginIs401() throws Exception {
        mvc.perform(get("/api/files/leave-certificates/example.pdf")).andExpect(status().isUnauthorized());
    }
    @Test void loggedInUnrelatedEmployeeIs403() throws Exception {
        login(); mvc.perform(get("/api/files/leave-certificates/example.pdf")).andExpect(status().isForbidden());
    }
    @Test void authorizedDocumentIsServedWithoutPublicCaching() throws Exception {
        login();
        var company = new Company(); company.setId(7L);
        var user = new User(); user.setId(10L);
        var employee = new Employee(); employee.setUser(user); employee.setCompany(company);
        var doc = new EmployeeDocument(); doc.setEmployee(employee); doc.setCompany(company);
        when(documents.findByFilePath("leave-certificates/example.pdf")).thenReturn(List.of(doc));
        mvc.perform(get("/api/files/leave-certificates/example.pdf"))
                .andExpect(status().isOk()).andExpect(header().string("Cache-Control", "private, no-store"))
                .andExpect(header().string("X-Content-Type-Options", "nosniff"))
                .andExpect(content().string("%PDF-synthetic test certificate"));
    }
    @Test void publicLogoStillWorksWithoutLogin() throws Exception {
        mvc.perform(get("/api/files/example/logos/logo.png")).andExpect(status().isOk());
    }
    @Test void uploadReadAndDeleteCannotEscapeStorageRoot() {
        for (String path : List.of("../outside", "a/../../outside", "/etc/passwd", "C:/outside", "a\\outside")) {
            assertThrows(AccessDeniedException.class, () -> uploads.resolve(path));
            assertThrows(AccessDeniedException.class, () -> uploads.delete(path));
        }
    }
}
