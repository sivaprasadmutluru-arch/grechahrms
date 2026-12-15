package com.example.demo.common.service;

import com.example.demo.auth.entity.User;
import com.example.demo.auth.entity.UserRole;
import com.example.demo.base.entity.Company;
import com.example.demo.common.context.AccessScopeContext;
import com.example.demo.documents.entity.EmployeeDocument;
import com.example.demo.documents.repository.EmployeeDocumentRepository;
import com.example.demo.employee.entity.Employee;
import com.example.demo.leave.entity.LeaveRequest;
import com.example.demo.leave.entity.LeaveRequestFile;
import com.example.demo.leave.repository.LeaveRequestFileRepository;
import com.example.demo.leave.service.LeaveAttachmentService;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.server.ResponseStatusException;
import java.util.List;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class StoredFileAccessTest {
    private final EmployeeDocumentRepository documents = mock(EmployeeDocumentRepository.class);
    private final LeaveRequestFileRepository files = mock(LeaveRequestFileRepository.class);
    private final LeaveAttachmentService leaves = mock(LeaveAttachmentService.class);
    private final StoredFileAccess policy = new StoredFileAccess(documents, files, leaves);
    private static final String PATH = "example/documents/private.pdf";
    @AfterEach void clear() { SecurityContextHolder.clearContext(); AccessScopeContext.clear(); }
    private void signIn(long company, UserRole.AccessScope scope, String... permissions) {
        SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken("test", null,
                java.util.Arrays.stream(permissions).map(SimpleGrantedAuthority::new).toList()));
        AccessScopeContext.set(new AccessScopeContext.ScopeData(10L, company, scope, List.of(company)));
    }
    private EmployeeDocument document(long owner, long company) {
        Company c = new Company(); c.setId(company);
        User u = new User(); u.setId(owner);
        Employee e = new Employee(); e.setId(30L); e.setUser(u); e.setCompany(c);
        EmployeeDocument d = new EmployeeDocument(); d.setId(1L); d.setEmployee(e); d.setCompany(c); d.setFilePath(PATH);
        return d;
    }
    @Test void anonymousDownloadRejectedWithoutLookingUpDocument() {
        var error = assertThrows(ResponseStatusException.class, () -> policy.requirePrivateRead(PATH));
        assertEquals(401, error.getStatusCode().value()); verifyNoInteractions(documents, files, leaves);
    }
    @Test void loginWithoutCompanyContextIsNotEnough() {
        signIn(7, UserRole.AccessScope.SELF); AccessScopeContext.clear();
        assertThrows(AccessDeniedException.class, () -> policy.requirePrivateRead(PATH));
    }
    @Test void ownerCanReadOwnDocumentInAuthorizedCompany() {
        signIn(7, UserRole.AccessScope.SELF); when(documents.findByFilePath(PATH)).thenReturn(List.of(document(10,7)));
        assertDoesNotThrow(() -> policy.requirePrivateRead(PATH));
    }
    @Test void anotherEmployeeCannotReadKnownUrl() {
        signIn(7, UserRole.AccessScope.SELF, "documents:view");
        when(documents.findByFilePath(PATH)).thenReturn(List.of(document(11,7)));
        assertThrows(AccessDeniedException.class, () -> policy.requirePrivateRead(PATH));
    }
    @Test void hrCanReadInCompany() {
        signIn(7, UserRole.AccessScope.BRANCH, "ROLE_HR_MANAGER", "documents:view");
        when(documents.findByFilePath(PATH)).thenReturn(List.of(document(11,7)));
        assertDoesNotThrow(() -> policy.requirePrivateRead(PATH));
    }
    @Test void hrCannotReadOtherCompany() {
        signIn(7, UserRole.AccessScope.BRANCH, "ROLE_HR_MANAGER", "documents:view");
        when(documents.findByFilePath(PATH)).thenReturn(List.of(document(11,8)));
        assertThrows(AccessDeniedException.class, () -> policy.requirePrivateRead(PATH));
    }
    @Test void unregisteredFileFailsClosed() {
        signIn(7, UserRole.AccessScope.BRANCH, "ROLE_HR_MANAGER", "documents:view");
        assertThrows(AccessDeniedException.class, () -> policy.requirePrivateRead(PATH));
    }
    @Test void leaveCertificateUsesExistingRequestAuthorization() {
        signIn(7, UserRole.AccessScope.SELF);
        LeaveRequest request = new LeaveRequest(); request.setId(90L);
        LeaveRequestFile file = new LeaveRequestFile(); file.setLeaveRequest(request);
        when(files.findByFilePath(PATH)).thenReturn(List.of(file));
        assertDoesNotThrow(() -> policy.requirePrivateRead(PATH)); verify(leaves).requireRead(90L);
        doThrow(new AccessDeniedException("Denied")).when(leaves).requireRead(90L);
        assertThrows(AccessDeniedException.class, () -> policy.requirePrivateRead(PATH));
    }
    @Test void onlyPublicImageFoldersArePublic() {
        assertTrue(StoredFileAccess.publicImage("example/logos/logo.png"));
        assertTrue(StoredFileAccess.publicImage("example/employees/photo.jpg"));
        assertTrue(StoredFileAccess.publicImage("profile-photos/photo.png"));
        assertFalse(StoredFileAccess.publicImage("leave-certificates/photo.png"));
        assertFalse(StoredFileAccess.publicImage("example/documents/photo.jpg"));
        assertFalse(StoredFileAccess.publicImage("example/logos/certificate.pdf"));
        assertFalse(StoredFileAccess.publicImage("example/logos/script.svg"));
    }
    @Test void traversalAndAlternateSeparatorsAreRejected() {
        for (String path : List.of("../secret.pdf", "/secret.pdf", "a/../b", "a\\b", "a//b", "a/./b", "C:/file", "a/"))
            assertThrows(AccessDeniedException.class, () -> StoredFileAccess.canonicalPath(path), path);
    }
}
