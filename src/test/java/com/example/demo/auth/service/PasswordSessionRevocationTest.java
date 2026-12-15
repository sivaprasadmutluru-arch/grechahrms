package com.example.demo.auth.service;

import com.example.demo.auth.entity.User;
import com.example.demo.auth.repository.UserRepository;
import com.example.demo.common.exception.BadRequestException;
import org.junit.jupiter.api.Test;
import org.springframework.security.crypto.password.PasswordEncoder;
import java.time.LocalDateTime;
import java.util.Optional;
import com.example.demo.auth.security.JwtAuthFilter;
import com.example.demo.auth.security.JwtTokenProvider;
import com.example.demo.auth.security.UserDetailsServiceImpl;
import com.example.demo.auth.security.UserPrincipal;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.util.ReflectionTestUtils;
import jakarta.servlet.FilterChain;
import org.junit.jupiter.api.AfterEach;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class PasswordSessionRevocationTest {
    private final UserRepository users = mock(UserRepository.class);
    private final PasswordEncoder passwords = mock(PasswordEncoder.class);
    private final RefreshTokenService sessions = mock(RefreshTokenService.class);
    private final AuthService service = new AuthService(null, users, null, null, null, null, passwords, null, sessions, null, null, null);
    @AfterEach void clearSecurityContext() { SecurityContextHolder.clearContext(); }

    @Test void tokenFromBeforePasswordChangeIsRejectedButNewLoginTokenWorks() throws Exception {
        User user = new User(); user.setId(10L); user.setActive(true); user.setEmail("employee@example.test");
        user.setUsername("employee@example.test"); user.setPassword("before");
        var tokens = new JwtTokenProvider();
        ReflectionTestUtils.setField(tokens, "jwtSecret", "SyntheticTestOnlyPasswordSessionSigningKey123456789012345678901234567890");
        ReflectionTestUtils.setField(tokens, "jwtExpirationMs", 60_000L);
        String before = tokens.generateToken(user.getUsername(), user.getTokenVersion(), user.getId());
        when(users.findById(10L)).thenReturn(Optional.of(user));
        when(passwords.matches("current", "before")).thenReturn(true);
        service.changePassword(10L, "current", "replacement");
        var details = mock(UserDetailsServiceImpl.class);
        when(details.loadUserById(10L)).thenReturn(new UserPrincipal(user));
        var filter = new JwtAuthFilter(tokens, details);
        var request = new MockHttpServletRequest(); request.addHeader("Authorization", "Bearer " + before);
        filter.doFilter(request, new MockHttpServletResponse(), mock(FilterChain.class));
        assertNull(SecurityContextHolder.getContext().getAuthentication(), "Old device token must not authenticate");
        String after = tokens.generateToken(user.getUsername(), user.getTokenVersion(), user.getId());
        request = new MockHttpServletRequest(); request.addHeader("Authorization", "Bearer " + after);
        filter.doFilter(request, new MockHttpServletResponse(), mock(FilterChain.class));
        assertNotNull(SecurityContextHolder.getContext().getAuthentication(), "New sign-in must still work");
    }

    @Test void changePasswordInvalidatesAccessTokensAndAllRefreshSessions() {
        User user = new User(); user.setId(10L); user.setPassword("hash-before"); user.setTokenVersion(4);
        user.setResetToken("old-link"); user.setResetTokenExpiry(LocalDateTime.now().plusMinutes(10));
        user.setMustChangePassword(true);
        when(users.findById(10L)).thenReturn(Optional.of(user));
        when(passwords.matches("current", "hash-before")).thenReturn(true);
        when(passwords.encode("replacement")).thenReturn("hash-after");
        service.changePassword(10L, "current", "replacement");
        assertEquals(5, user.getTokenVersion());
        assertEquals("hash-after", user.getPassword());
        assertNull(user.getResetToken()); assertNull(user.getResetTokenExpiry());
        assertFalse(user.isMustChangePassword());
        verify(users).save(user); verify(sessions).revokeAllForUser(10L);
    }

    @Test void incorrectPasswordDoesNotRevokeOrChangeAnything() {
        User user = new User(); user.setId(10L); user.setPassword("hash-before"); user.setTokenVersion(4);
        when(users.findById(10L)).thenReturn(Optional.of(user));
        assertThrows(BadRequestException.class, () -> service.changePassword(10L, "wrong", "replacement"));
        assertEquals(4, user.getTokenVersion()); assertEquals("hash-before", user.getPassword());
        verify(users, never()).save(any()); verifyNoInteractions(sessions);
    }
}
