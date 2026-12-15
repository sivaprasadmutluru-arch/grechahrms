package com.example.demo.auth.service;

import com.example.demo.auth.dto.LoginRequest;
import com.example.demo.auth.dto.LoginResponse;
import com.example.demo.auth.dto.RegisterRequest;
import com.example.demo.auth.entity.Role;
import com.example.demo.auth.entity.User;
import com.example.demo.auth.entity.UserRole;
import com.example.demo.auth.repository.RoleRepository;
import com.example.demo.auth.repository.UserRepository;
import com.example.demo.auth.repository.UserRoleRepository;
import com.example.demo.auth.security.JwtTokenProvider;
import com.example.demo.auth.security.UserDetailsServiceImpl;
import com.example.demo.auth.security.UserPrincipal;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;
import com.example.demo.base.entity.Company;
import com.example.demo.base.entity.Organization;
import com.example.demo.base.repository.CompanyRepository;
import com.example.demo.base.service.EmailService;
import com.example.demo.common.context.AccessScopeContext;
import com.example.demo.common.exception.BadRequestException;
import com.example.demo.common.exception.ResourceNotFoundException;
import com.example.demo.common.tenant.TenantContext;
import com.example.demo.employee.entity.Employee;
import com.example.demo.employee.repository.EmployeeRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;

@Service
@RequiredArgsConstructor
@Slf4j
public class AuthService {

    private final AuthenticationManager authenticationManager;
    private final UserRepository userRepository;
    private final RoleRepository roleRepository;
    private final UserRoleRepository userRoleRepository;
    private final CompanyRepository companyRepository;
    private final EmployeeRepository employeeRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtTokenProvider jwtTokenProvider;
    private final RefreshTokenService refreshTokenService;
    private final UserDetailsServiceImpl userDetailsService;
    private final EmployeeCompanyGuard employeeCompanyGuard;
    private final EmailService emailService;

    public LoginResponse login(LoginRequest request) {
        return login(request, null);
    }

    public LoginResponse login(LoginRequest request, String deviceInfo) {
        String loginIdentifier = resolveLoginIdentifier(request.getUsernameOrEmail());
        Authentication auth = authenticationManager.authenticate(
                new UsernamePasswordAuthenticationToken(loginIdentifier, request.getPassword()));
        String token = jwtTokenProvider.generateToken(auth);
        UserPrincipal principal = (UserPrincipal) auth.getPrincipal();
        User loginUser = userRepository.findById(principal.getId()).orElse(null);
        boolean hasNeverLoggedIn = loginUser != null && loginUser.getLastLogin() == null;
        if (loginUser != null) {
            User u = loginUser;
            u.setLastLogin(LocalDateTime.now());
            userRepository.save(u);
        }
        String refreshToken = refreshTokenService.issue(principal.getId(), deviceInfo);
        return buildLoginResponse(principal, loginUser, token, refreshToken, hasNeverLoggedIn);
    }

    public LoginResponse refresh(String rawRefreshToken, String deviceInfo) {
        RefreshTokenService.RotatedToken rotated = refreshTokenService.rotate(rawRefreshToken, deviceInfo);
        User user = userRepository.findById(rotated.userId())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Please sign in to continue."));
        if (!user.isActive()) {
            refreshTokenService.revokeAllForUser(user.getId());
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Please sign in to continue.");
        }
        UserPrincipal principal = (UserPrincipal) userDetailsService.loadUserById(user.getId());
        String token = jwtTokenProvider.generateToken(principal.getUsername(), principal.getTokenVersion(), principal.getId());
        return buildLoginResponse(principal, user, token, rotated.rawRefreshToken(), false);
    }

    public void logout(String rawRefreshToken) {
        refreshTokenService.revokeToken(rawRefreshToken);
    }

    private LoginResponse buildLoginResponse(UserPrincipal principal, User loginUser, String token,
                                             String refreshToken, boolean hasNeverLoggedIn) {
        List<String> roles = principal.getAuthorities().stream()
                .map(a -> a.getAuthority())
                .filter(a -> a.startsWith("ROLE_"))
                .map(a -> a.substring(5))
                .distinct()
                .collect(java.util.stream.Collectors.toList());

        // Resolve the user's primary company ID — prefer the highest-scope role's company
        // so ENTERPRISE_ADMIN gets their head office ID, not a random branch.
        UserRole primaryRole = employeeCompanyGuard.primaryRole(principal.getId());
        Long companyId = primaryRole != null ? primaryRole.getCompany().getId() : null;

        // Employee rows live inside each company's own tenant schema, so the lookup
        // must switch TenantContext to that schema first — querying without doing so
        // (the previous behaviour) silently misses real data and always returns null.
        Long employeeId = null;
        if (companyId != null) {
            String schema = companyRepository.findById(companyId).map(Company::getSchemaName).orElse(null);
            Employee emp = findEmployeeInTenant(principal.getId(), schema);
            if (emp != null) employeeId = emp.getId();
        } else {
            // No role-scoped company — typically Platform Super Admin. Rather than
            // guessing "first head office" (previously non-deterministic: findAll()
            // has no defined order, so the same admin could land in a different
            // tenant on every login), search every active head office's tenant schema
            // for a linked Employee record. If the admin has one, that company is the
            // unambiguous correct choice; sorting by ID keeps the no-employee fallback
            // deterministic too.
            List<Company> headOffices = companyRepository.findAllHeadOfficesActivePublic().stream()
                    .sorted(java.util.Comparator.comparing(Company::getId))
                    .collect(java.util.stream.Collectors.toList());
            for (Company ho : headOffices) {
                Employee emp = findEmployeeInTenant(principal.getId(), ho.getSchemaName());
                if (emp != null) {
                    companyId = ho.getId();
                    employeeId = emp.getId();
                    break;
                }
            }
            if (companyId == null && !headOffices.isEmpty()) {
                companyId = headOffices.get(0).getId();
            }
        }

        // Block login if the user's organization is suspended (Platform Super Admin is exempt)
        if (companyId != null && !roles.contains("PLATFORM_SUPER_ADMIN")) {
            companyRepository.findOrgStatusByCompanyId(companyId).ifPresent(orgStatus -> {
                if (Organization.OrgStatus.SUSPENDED.equals(orgStatus)) {
                    throw new BadRequestException("ORGANIZATION_SUSPENDED");
                }
            });
        }

        String companyName = companyId != null
                ? companyRepository.findById(companyId).map(Company::getName).orElse(null)
                : null;

        boolean mustChangePassword = userRepository.findById(principal.getId())
                .map(User::isMustChangePassword)
                .orElse(false);
        if (!mustChangePassword && hasNeverLoggedIn && roles.contains("EMPLOYEE") && loginUser != null) {
            loginUser.setMustChangePassword(true);
            userRepository.save(loginUser);
            mustChangePassword = true;
        }
        return new LoginResponse(token, refreshToken, jwtTokenProvider.getExpirationMs(),
                principal.getId(), principal.getUsername(), principal.getEmail(), roles,
                companyId, companyName, employeeId, mustChangePassword);
    }

    /** Allows employee phone-number login without duplicating phone data in the public users table. */
    private String resolveLoginIdentifier(String suppliedIdentifier) {
        return suppliedIdentifier == null ? "" : suppliedIdentifier.trim();
    }

    /** Looks up a linked Employee by userId inside a specific tenant schema, restoring the
     *  previous TenantContext afterward. Returns null for a blank schema or no match. */
    private Employee findEmployeeInTenant(Long userId, String schema) {
        if (schema == null || schema.isBlank()) return null;
        try {
            TenantContext.setTenant(schema);
            return employeeRepository.findByUserId(userId).orElse(null);
        } catch (Exception e) {
            log.warn("Employee lookup failed for schema='{}': {}", schema, e.getMessage());
            return null;
        } finally {
            TenantContext.clear();
        }
    }

    @Transactional
    public User register(RegisterRequest request) {
        User user = new User();
        LoginEmailIdentity.apply(user, request.getEmail(), userRepository);
        user.setPassword(passwordEncoder.encode(request.getPassword()));
        user.setFirstName(request.getFirstName());
        user.setLastName(request.getLastName());
        user = userRepository.save(user);

        if (request.getCompanyId() != null) {
            Company company = companyRepository.findById(request.getCompanyId()).orElse(null);
            Role employeeRole = roleRepository.findByName(Role.RoleName.EMPLOYEE)
                    .orElseThrow(() -> new BadRequestException("EMPLOYEE role not found — ensure DataSeeder has run"));
            UserRole userRole = new UserRole();
            userRole.setUser(user);
            userRole.setRole(employeeRole);
            userRole.setCompany(company);
            userRole.setAccessScope(UserRole.AccessScope.SELF); // New employees get self-only access by default
            userRoleRepository.save(userRole);
        }

        return user;
    }

    @Transactional
    public void requestPasswordReset(String email) {
        User user = userRepository.findByEmail(email)
                .orElseThrow(() -> new BadRequestException("No user found with email: " + email));
        UserRole primaryRole = employeeCompanyGuard.primaryRole(user.getId());
        Long companyId = primaryRole != null && primaryRole.getCompany() != null
                ? primaryRole.getCompany().getId() : null;
        if (!emailService.hasActiveSmtpConfig(companyId)) {
            throw new BadRequestException("Password reset email is not configured for this company. Please contact your HR administrator.");
        }
        String token = UUID.randomUUID().toString();
        user.setResetToken(token);
        user.setResetTokenExpiry(LocalDateTime.now().plusMinutes(15));
        userRepository.save(user);

        String resetUrl = "https://grecha.ai/forgot-password?token=" + token;
        String body = "<h2 style=\"margin:0 0 12px;font-size:20px;line-height:1.3;color:#0F172A;\">Reset your password</h2>"
                + "<p style=\"margin:0 0 12px;\">Hello " + escapeHtml(user.getFirstName()) + ",</p>"
                + "<p style=\"margin:0 0 14px;\">We received a request to reset your GrechaHR account password.</p>"
                + com.example.demo.base.service.BrandedEmailLayout.primaryButton(resetUrl, "Reset your password")
                + "<p style=\"margin:0;font-size:13px;color:#64748B;\">This secure link expires in 15 minutes and can be used only once. If you did not request this, you can safely ignore this email.</p>";
        if (!emailService.sendEmail(companyId, user.getEmail(), "Reset your GrechaHR password", body, null)) {
            user.setResetToken(null);
            user.setResetTokenExpiry(null);
            userRepository.save(user);
            throw new BadRequestException("Unable to send password reset email. Please contact your HR administrator.");
        }
    }

    @Transactional
    public void resetPassword(String token, String newPassword) {
        User user = userRepository.findByResetToken(com.example.demo.base.service.WorkspaceWelcomeEmail.tokenHash(token))
                .or(() -> token.startsWith("invite:") ? java.util.Optional.empty() : userRepository.findByResetToken(token))
                .orElseThrow(() -> new BadRequestException("Invalid or expired token"));
        if (!user.isActive() || user.getResetTokenExpiry() == null || !user.getResetTokenExpiry().isAfter(LocalDateTime.now())) {
            throw new BadRequestException("Reset token has expired");
        }
        user.setPassword(passwordEncoder.encode(newPassword));
        user.setMustChangePassword(false);
        user.setResetToken(null);
        user.setResetTokenExpiry(null);
        user.setTokenVersion(user.getTokenVersion() + 1);
        userRepository.save(user);
        if (refreshTokenService != null) {
            refreshTokenService.revokeAllForUser(user.getId());
        }
    }

    private String escapeHtml(String value) {
        if (value == null || value.isBlank()) return "there";
        return value.replace("&", "&amp;").replace("<", "&lt;")
                .replace(">", "&gt;").replace("\"", "&quot;");
    }

    @Transactional
    public void changeUsername(Long userId, String newUsername) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new ResourceNotFoundException("User", userId));
        if (!LoginEmailIdentity.normalize(user.getEmail()).equals(LoginEmailIdentity.normalize(newUsername)))
            throw new BadRequestException("Your username is your email. Change the employee email to update your login.");
        LoginEmailIdentity.apply(user, user.getEmail(), userRepository);
        userRepository.save(user);
    }

    @Transactional
    public void changePassword(Long userId, String currentPassword, String newPassword) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new ResourceNotFoundException("User", userId));
        if (!passwordEncoder.matches(currentPassword, user.getPassword())) {
            throw new BadRequestException("Current password is incorrect");
        }
        user.setPassword(passwordEncoder.encode(newPassword));
        user.setMustChangePassword(false);
        user.setTokenVersion(user.getTokenVersion() + 1);
        user.setResetToken(null);
        user.setResetTokenExpiry(null);
        userRepository.save(user);
        if (refreshTokenService != null) {
            refreshTokenService.revokeAllForUser(user.getId());
        }
    }

    @Transactional
    public void adminResetPassword(Long targetUserId, String newPassword) {
        User target = userRepository.findById(targetUserId)
                .orElseThrow(() -> new ResourceNotFoundException("User", targetUserId));

        // Non-platform-super-admin must only reset users within their accessible companies
        AccessScopeContext.ScopeData scope = AccessScopeContext.get();
        if (scope != null && !scope.hasUnrestrictedAccess()) {
            List<Long> targetCompanyIds = userRoleRepository.findByUserId(targetUserId).stream()
                    .map(ur -> ur.getCompany().getId())
                    .collect(java.util.stream.Collectors.toList());
            boolean hasAccess = targetCompanyIds.stream()
                    .anyMatch(cid -> scope.getAccessibleCompanyIds().contains(cid));
            if (!hasAccess) {
                throw new BadRequestException("You do not have permission to reset this user's password");
            }
        }

        target.setPassword(passwordEncoder.encode(newPassword));
        target.setMustChangePassword(true);
        target.setTokenVersion(target.getTokenVersion() + 1);
        userRepository.save(target);
        if (refreshTokenService != null) {
            refreshTokenService.revokeAllForUser(target.getId());
        }
    }
}
