package com.example.demo.auth.service;

import com.example.demo.auth.entity.UserRefreshToken;
import com.example.demo.auth.repository.UserRefreshTokenRepository;
import com.example.demo.auth.security.JwtTokenProvider;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDateTime;
import java.util.HashMap;
import java.util.Map;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class RefreshTokenAuthTest {

    @Test
    void jwtProviderVerifiesPreviousSecretAndReadsTokenVersion() {
        String oldSecret = "OldSecretKeyThatIsDefinitelyLongEnoughForHmacSha256Verification1234567890";
        String newSecret = "NewSecretKeyThatIsDefinitelyLongEnoughForHmacSha256Verification0987654321";

        JwtTokenProvider oldProvider = new JwtTokenProvider();
        ReflectionTestUtils.setField(oldProvider, "jwtSecret", oldSecret);
        ReflectionTestUtils.setField(oldProvider, "jwtExpirationMs", 60_000L);
        String oldToken = oldProvider.generateToken("vivek", 0);

        JwtTokenProvider rotatedProvider = new JwtTokenProvider();
        ReflectionTestUtils.setField(rotatedProvider, "jwtSecret", newSecret);
        ReflectionTestUtils.setField(rotatedProvider, "previousJwtSecret", oldSecret);
        ReflectionTestUtils.setField(rotatedProvider, "jwtExpirationMs", 60_000L);

        assertTrue(rotatedProvider.validateToken(oldToken));
        assertEquals("vivek", rotatedProvider.getUsernameFromToken(oldToken));
        assertEquals(0, rotatedProvider.getTokenVersionFromToken(oldToken));

        String newToken = rotatedProvider.generateToken("vivek", 2);
        assertTrue(rotatedProvider.validateToken(newToken));
        assertEquals(2, rotatedProvider.getTokenVersionFromToken(newToken));
    }

    @Test
    void refreshTokenRotatesAndDetectsReplayOutsideGraceWindow() {
        Map<String, UserRefreshToken> store = new HashMap<>();
        UserRefreshTokenRepository repo = mock(UserRefreshTokenRepository.class);
        when(repo.save(any(UserRefreshToken.class))).thenAnswer(inv -> {
            UserRefreshToken row = inv.getArgument(0);
            store.put(row.getTokenHash(), row);
            return row;
        });
        when(repo.findByTokenHash(anyString())).thenAnswer(inv -> Optional.ofNullable(store.get(inv.getArgument(0))));

        RefreshTokenService service = new RefreshTokenService(repo);
        ReflectionTestUtils.setField(service, "refreshExpirationDays", 90L);

        String initialRaw = service.issue(272L, "iOS-App");
        assertNotNull(initialRaw);
        assertFalse(store.containsKey(initialRaw), "Plaintext token must never be stored");
        String initialHash = RefreshTokenService.sha256Hex(initialRaw);
        assertTrue(store.containsKey(initialHash));

        RefreshTokenService.RotatedToken rotated = service.rotate(initialRaw, "iOS-App");
        assertEquals(272L, rotated.userId());
        assertNotEquals(initialRaw, rotated.rawRefreshToken());
        assertNotNull(store.get(initialHash).getRevokedAt());

        // Simulate replay after grace window -> whole family revoked
        store.get(initialHash).setRevokedAt(LocalDateTime.now().minusMinutes(2));
        ResponseStatusException ex = assertThrows(ResponseStatusException.class,
                () -> service.rotate(initialRaw, "Attacker"));
        assertEquals(401, ex.getStatusCode().value());
        verify(repo).revokeAllActiveByFamilyId(eq(store.get(initialHash).getFamilyId()), any(LocalDateTime.class));
    }
}
