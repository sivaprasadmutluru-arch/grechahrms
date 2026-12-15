package com.example.demo.common.service;

import com.example.demo.common.context.AccessScopeContext;
import com.example.demo.documents.repository.EmployeeDocumentRepository;
import com.example.demo.employee.entity.Employee;
import com.example.demo.leave.repository.LeaveRequestFileRepository;
import com.example.demo.leave.service.LeaveAttachmentService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.authentication.AnonymousAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.util.Arrays;
import java.util.Locale;
import java.util.Set;

/** A URL is an identifier, never authorization to an employee's private file. */
@Service
@RequiredArgsConstructor
public class StoredFileAccess {
    private final EmployeeDocumentRepository documents;
    private final LeaveRequestFileRepository leaveFiles;
    private final LeaveAttachmentService leaveAttachments;

    public static String canonicalPath(String path) {
        if (path == null || path.isBlank() || path.startsWith("/") || path.contains("\\")
                || path.contains(":") || path.indexOf('\0') >= 0
                || Arrays.stream(path.split("/", -1)).anyMatch(p -> p.isEmpty() || p.equals(".") || p.equals(".."))) {
            throw new AccessDeniedException("Invalid file path");
        }
        return path;
    }

    public static boolean publicImage(String path) {
        String[] parts = canonicalPath(path).split("/");
        String folder = parts.length == 2 ? parts[0] : parts.length == 3 ? parts[1] : "";
        String name = parts[parts.length - 1].toLowerCase(Locale.ROOT);
        return Set.of("logos", "profile-photos", "employees").contains(folder)
                && (name.endsWith(".png") || name.endsWith(".jpg") || name.endsWith(".jpeg")
                    || name.endsWith(".webp") || name.endsWith(".gif"));
    }

    @Transactional(readOnly = true)
    public void requirePrivateRead(String path) {
        canonicalPath(path);
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null || !auth.isAuthenticated() || auth instanceof AnonymousAuthenticationToken) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Sign in to view this document");
        }
        var scope = AccessScopeContext.get();
        if (scope == null || scope.getCompanyId() == null || scope.getUserId() == null) {
            throw new AccessDeniedException("Select an authorized company to view this document");
        }
        // Never provide a second, weaker route to CAR's separately protected attachments.
        if (path.startsWith("carr-private/")) throw denied();
        for (var file : leaveFiles.findByFilePath(path)) {
            try {
                leaveAttachments.requireRead(file.getLeaveRequest().getId());
                return;
            } catch (AccessDeniedException ignored) { /* Another association may be authorized. */ }
        }
        for (var doc : documents.findByFilePath(path)) {
            Employee employee = doc.getEmployee();
            if (employee == null || employee.getCompany() == null) continue;
            Long company = employee.getCompany().getId();
            if (!scope.canAccess(company)
                    || (scope.getFilterCompanyId() != null && !company.equals(scope.getFilterCompanyId()))
                    || (doc.getCompany() != null && !company.equals(doc.getCompany().getId()))) continue;
            boolean owner = employee.getUser() != null && scope.getUserId().equals(employee.getUser().getId());
            if (owner) return;
            if (!has(auth, "documents:view")) continue;
            boolean platform = has(auth, "ROLE_PLATFORM_SUPER_ADMIN");
            boolean hr = has(auth, "ROLE_ENTERPRISE_ADMIN") || has(auth, "ROLE_BRANCH_ADMIN")
                    || has(auth, "ROLE_HR_MANAGER") || has(auth, "ROLE_COMPANY_ADMIN")
                    || has(auth, "ROLE_SUPER_ADMIN") || has(auth, "ROLE_ACCOUNT_MANAGER");
            boolean departmentAllowed = scope.getDepartmentId() == null
                    || (employee.getDepartment() != null && scope.getDepartmentId().equals(employee.getDepartment().getId()));
            boolean directManager = employee.getReportingManager() != null
                    && employee.getReportingManager().getUser() != null
                    && scope.getUserId().equals(employee.getReportingManager().getUser().getId());
            if (platform || (!scope.isSelfScope() && departmentAllowed && (hr || directManager))) return;
        }
        // Unregistered files and unrelated employee/company files fail closed.
        throw denied();
    }

    private static boolean has(Authentication auth, String name) {
        return auth.getAuthorities().stream().anyMatch(a -> name.equals(a.getAuthority()));
    }

    private static AccessDeniedException denied() {
        return new AccessDeniedException("You do not have access to this document");
    }
}
