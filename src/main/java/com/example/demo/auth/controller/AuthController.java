package com.example.demo.auth.controller;

import com.example.demo.auth.dto.LoginRequest;
import com.example.demo.auth.dto.LoginResponse;
import com.example.demo.auth.dto.PasswordResetRequest;
import com.example.demo.auth.dto.PasswordResetConfirmRequest;
import com.example.demo.auth.dto.RefreshTokenRequest;
import com.example.demo.auth.entity.UserRole;
import com.example.demo.auth.repository.UserRoleRepository;
import com.example.demo.auth.security.UserPrincipal;
import com.example.demo.base.repository.CompanyRepository;
import com.example.demo.employee.entity.Employee;
import com.example.demo.employee.repository.EmployeeRepository;
import com.example.demo.auth.service.AuthService;
import com.example.demo.auth.service.RefreshTokenService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseCookie;
import org.springframework.http.ResponseEntity;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

@RestController
@RequestMapping("/api/auth")
@RequiredArgsConstructor
@Tag(name = "Authentication")
public class AuthController {

    private static final String REFRESH_COOKIE_NAME = "grecha_refresh_token";

    private final AuthService authService;
    private final RefreshTokenService refreshTokenService;
    private final com.example.demo.auth.service.EmployeeCompanyGuard employeeCompanyGuard;
    private final UserRoleRepository userRoleRepository;
    private final CompanyRepository companyRepository;
    private final EmployeeRepository employeeRepository;
    private final com.example.demo.auth.repository.UserRepository userRepository;

    @GetMapping("/me")
    @Transactional
    @Operation(summary = "Get current user info and roles")
    public ResponseEntity<Map<String, Object>> me(@AuthenticationPrincipal UserPrincipal principal) {
        if (principal == null) {
            return ResponseEntity.status(401).build();
        }
        List<String> roles = principal.getAuthorities().stream()
                .map(a -> a.getAuthority())
                .filter(a -> a.startsWith("ROLE_"))
                .map(a -> a.substring(5))
                .distinct()
                .collect(java.util.stream.Collectors.toList());

        UserRole primaryRole = employeeCompanyGuard.primaryRole(principal.getId());

        Long rawCompanyId = primaryRole != null ? primaryRole.getCompany().getId() : null;
        // For ENTERPRISE scope, ensure we return the head office ID.
        // If the role was assigned to a branch, walk up to its parent head office.
        Long companyId;
        if (rawCompanyId != null && primaryRole.getAccessScope() == UserRole.AccessScope.ENTERPRISE) {
            com.example.demo.base.entity.Company roleCompany = companyRepository.findById(rawCompanyId).orElse(null);
            if (roleCompany != null && roleCompany.isBranch() && roleCompany.getParentCompany() != null) {
                companyId = roleCompany.getParentCompany().getId();
            } else {
                companyId = rawCompanyId;
            }
        } else {
            companyId = rawCompanyId;
        }
        Long organizationId = companyId != null
                ? companyRepository.findById(companyId)
                        .map(c -> c.getOrganization() != null ? c.getOrganization().getId() : null)
                        .orElse(null)
                : null;
        String companyName = companyId != null
                ? companyRepository.findById(companyId).map(c -> c.getName()).orElse(null)
                : null;
        String companyLogoUrl = companyId != null
                ? companyRepository.findById(companyId)
                        .map(c -> c.getLogoPath() != null ? "/api/files/" + c.getLogoPath() : null)
                        .orElse(null)
                : null;

        // Report the employee profile linked to this user in the current tenant schema, if any.
        // Does NOT auto-create one: employeeRepository is schema-scoped to whichever company is
        // currently active, so a user with a real profile in a different company (e.g. a platform
        // admin viewing another client org) would otherwise look "profile-less" here and get a
        // second, broken placeholder record silently created in the wrong schema.
        Optional<Employee> empOpt = employeeRepository.findByUserId(principal.getId());
        Long employeeId = empOpt.map(Employee::getId).orElse(null);
        String firstName = empOpt.map(Employee::getFirstName).orElse(null);
        String lastName = empOpt.map(Employee::getLastName).orElse(null);
        String photoPath = empOpt.map(Employee::getPhotoPath).orElse(null);
        var user = userRepository.findById(principal.getId()).orElse(null);
        if (user != null && (firstName == null || firstName.isBlank()) && (lastName == null || lastName.isBlank())) {
            firstName = user.getFirstName();
            lastName = user.getLastName();
        }

        Map<String, Object> response = new HashMap<>();
        response.put("userId", principal.getId());
        response.put("username", principal.getUsername());
        response.put("email", principal.getEmail());
        response.put("roles", roles);
        response.put("companyId", companyId);
        response.put("companyName", companyName);
        response.put("companyLogoUrl", companyLogoUrl);
        response.put("organizationId", organizationId);
        response.put("employeeId", employeeId);
        response.put("firstName", firstName);
        response.put("lastName", lastName);
        response.put("photoPath", photoPath);
        response.put("mustChangePassword", user != null && user.isMustChangePassword());
        response.put("quickStartTourCompleted", user != null && user.isQuickStartTourCompleted());
        response.put("notificationSoundEnabled", user != null ? user.getNotificationSoundEnabled() : null);
        return ResponseEntity.ok(response);
    }

    @PostMapping("/login")
    @Operation(summary = "Login and get JWT token")
    public ResponseEntity<LoginResponse> login(@Valid @RequestBody LoginRequest request,
                                               HttpServletRequest httpRequest,
                                               HttpServletResponse httpResponse) {
        LoginResponse login = authService.login(request, httpRequest.getHeader("User-Agent"));
        if (login.getRefreshToken() != null) {
            writeRefreshCookie(httpRequest, httpResponse, login.getRefreshToken(), refreshTokenService.getRefreshExpirationSeconds());
        }
        return ResponseEntity.ok(login);
    }

    @PostMapping("/refresh")
    @Operation(summary = "Silently rotate refresh token and issue a fresh JWT access token")
    public ResponseEntity<LoginResponse> refresh(@RequestBody(required = false) RefreshTokenRequest body,
                                                 HttpServletRequest httpRequest,
                                                 HttpServletResponse httpResponse) {
        String rawRefreshToken = (body != null && body.getRefreshToken() != null && !body.getRefreshToken().isBlank())
                ? body.getRefreshToken()
                : readRefreshCookie(httpRequest);
        try {
            LoginResponse refreshed = authService.refresh(rawRefreshToken, httpRequest.getHeader("User-Agent"));
            if (refreshed.getRefreshToken() != null) {
                writeRefreshCookie(httpRequest, httpResponse, refreshed.getRefreshToken(), refreshTokenService.getRefreshExpirationSeconds());
            }
            return ResponseEntity.ok(refreshed);
        } catch (ResponseStatusException ex) {
            clearRefreshCookie(httpRequest, httpResponse);
            throw ex;
        }
    }

    @PostMapping("/logout")
    @Operation(summary = "Revoke current refresh token session and clear session cookie")
    public ResponseEntity<Map<String, String>> logout(@RequestBody(required = false) RefreshTokenRequest body,
                                                      HttpServletRequest httpRequest,
                                                      HttpServletResponse httpResponse) {
        String rawRefreshToken = (body != null && body.getRefreshToken() != null && !body.getRefreshToken().isBlank())
                ? body.getRefreshToken()
                : readRefreshCookie(httpRequest);
        authService.logout(rawRefreshToken);
        clearRefreshCookie(httpRequest, httpResponse);
        return ResponseEntity.ok(Map.of("message", "Signed out"));
    }

    private String readRefreshCookie(HttpServletRequest request) {
        Cookie[] cookies = request.getCookies();
        if (cookies == null) return null;
        for (Cookie cookie : cookies) {
            if (REFRESH_COOKIE_NAME.equals(cookie.getName())) {
                return cookie.getValue();
            }
        }
        return null;
    }

    private void writeRefreshCookie(HttpServletRequest request, HttpServletResponse response, String value, long maxAgeSeconds) {
        boolean secure = request.isSecure() || "https".equalsIgnoreCase(request.getHeader("X-Forwarded-Proto"));
        ResponseCookie cookie = ResponseCookie.from(REFRESH_COOKIE_NAME, value)
                .httpOnly(true)
                .secure(secure)
                .sameSite("Lax")
                .path("/api/auth")
                .maxAge(maxAgeSeconds)
                .build();
        response.addHeader(HttpHeaders.SET_COOKIE, cookie.toString());
    }

    private void clearRefreshCookie(HttpServletRequest request, HttpServletResponse response) {
        writeRefreshCookie(request, response, "", 0);
    }

    @PostMapping("/forgot-password")
    @Operation(summary = "Request password reset email")
    public ResponseEntity<Map<String, String>> forgotPassword(@Valid @RequestBody PasswordResetRequest request) {
        authService.requestPasswordReset(request.getEmail());
        return ResponseEntity.ok(Map.of("message", "Password reset email sent"));
    }

    @PostMapping("/reset-password")
    @Operation(summary = "Reset password using token")
    public ResponseEntity<Map<String, String>> resetPassword(
            @Valid @RequestBody PasswordResetConfirmRequest request) {
        authService.resetPassword(request.getToken(), request.getNewPassword());
        return ResponseEntity.ok(Map.of("message", "Password reset successfully"));
    }

    @PostMapping("/change-username")
    @Operation(summary = "Change username for the current user")
    public ResponseEntity<Map<String, String>> changeUsername(@AuthenticationPrincipal UserPrincipal user,
                                                              @RequestBody Map<String, String> body) {
        authService.changeUsername(user.getId(), body.get("newUsername"));
        return ResponseEntity.ok(Map.of("message", "Username updated successfully"));
    }

    @PostMapping("/change-password")
    @Operation(summary = "Change password for the current user")
    public ResponseEntity<Map<String, String>> changePassword(@AuthenticationPrincipal UserPrincipal user,
                                                            @RequestBody Map<String, String> body,
                                                            HttpServletRequest request, HttpServletResponse response) {
        authService.changePassword(user.getId(), body.get("currentPassword"), body.get("newPassword"));
        clearRefreshCookie(request, response);
        return ResponseEntity.ok(Map.of("message", "Password updated. Sign in again on all devices."));
    }

    @PostMapping("/quick-start-tour/complete")
    @Operation(summary = "Mark the optional Quick Start Tour as completed or skipped")
    public ResponseEntity<Map<String, Boolean>> completeQuickStartTour(@AuthenticationPrincipal UserPrincipal principal) {
        var user = userRepository.findById(principal.getId())
                .orElseThrow(() -> new com.example.demo.common.exception.ResourceNotFoundException("User", principal.getId()));
        user.setQuickStartTourCompleted(true);
        userRepository.save(user);
        return ResponseEntity.ok(Map.of("quickStartTourCompleted", true));
    }

    @PostMapping("/notification-sound")
    @Operation(summary = "Persist the current user's notification sound preference")
    public ResponseEntity<Map<String, Object>> updateNotificationSound(
            @AuthenticationPrincipal UserPrincipal principal,
            @RequestBody(required = false) Map<String, Boolean> body) {
        if (principal == null) {
            return ResponseEntity.status(401).build();
        }
        var user = userRepository.findById(principal.getId())
                .orElseThrow(() -> new com.example.demo.common.exception.ResourceNotFoundException("User", principal.getId()));
        boolean enabled = Boolean.TRUE.equals(body != null ? body.get("enabled") : null);
        user.setNotificationSoundEnabled(enabled);
        userRepository.save(user);
        Map<String, Object> result = new HashMap<>();
        result.put("notificationSoundEnabled", enabled);
        return ResponseEntity.ok(result);
    }

    @PostMapping("/admin/reset-password/{userId}")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN', 'ENTERPRISE_ADMIN', 'BRANCH_ADMIN')")
    @Operation(summary = "Admin reset a user's password")
    public ResponseEntity<Map<String, String>> adminResetPassword(
            @PathVariable Long userId,
            @RequestBody Map<String, String> body) {
        authService.adminResetPassword(userId, body.get("newPassword"));
        return ResponseEntity.ok(Map.of("message", "Password reset successfully"));
    }
}
