package com.example.demo.auth.service;

import com.example.demo.auth.entity.UserRefreshToken;
import com.example.demo.auth.repository.UserRefreshTokenRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.LocalDateTime;
import java.util.Base64;
import java.util.HexFormat;
import java.util.UUID;

@Service
@RequiredArgsConstructor
@Slf4j
public class RefreshTokenService {

    private static final SecureRandom SECURE_RANDOM = new SecureRandom();
    private static final long CONCURRENT_RACE_GRACE_SECONDS = 15L;

    private final UserRefreshTokenRepository refreshTokenRepository;

    @Value("${app.jwt.refresh-expiration-days:90}")
    private long refreshExpirationDays;

    public record RotatedToken(Long userId, String rawRefreshToken) {}

    public long getRefreshExpirationSeconds() {
        return refreshExpirationDays * 24L * 60L * 60L;
    }

    @Transactional
    public String issue(Long userId, String deviceInfo) {
        return createTokenRow(userId, UUID.randomUUID().toString(), deviceInfo);
    }

    @Transactional
    public RotatedToken rotate(String rawRefreshToken, String deviceInfo) {
        if (rawRefreshToken == null || rawRefreshToken.isBlank()) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Please sign in to continue.");
        }

        String tokenHash = sha256Hex(rawRefreshToken.trim());
        UserRefreshToken existing = refreshTokenRepository.findByTokenHash(tokenHash)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Please sign in to continue."));

        LocalDateTime now = LocalDateTime.now();

        if (existing.getRevokedAt() != null) {
            // Replay/reuse detection: if a rotated token is reused well after rotation,
            // revoke the entire token family so a stolen token cannot persist.
            boolean withinRaceWindow = existing.getReplacedByHash() != null
                    && existing.getRevokedAt().plusSeconds(CONCURRENT_RACE_GRACE_SECONDS).isAfter(now);
            if (!withinRaceWindow) {
                log.warn("[auth] Refresh token reuse detected for userId={} familyId={} — revoking session family",
                        existing.getUserId(), existing.getFamilyId());
                refreshTokenRepository.revokeAllActiveByFamilyId(existing.getFamilyId(), now);
            }
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Please sign in to continue.");
        }

        if (existing.getExpiresAt().isBefore(now)) {
            existing.setRevokedAt(now);
            refreshTokenRepository.save(existing);
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Please sign in to continue.");
        }

        String nextRaw = generateRawToken();
        String nextHash = sha256Hex(nextRaw);

        existing.setLastUsedAt(now);
        existing.setRevokedAt(now);
        existing.setReplacedByHash(nextHash);
        refreshTokenRepository.save(existing);

        UserRefreshToken next = new UserRefreshToken();
        next.setUserId(existing.getUserId());
        next.setTokenHash(nextHash);
        next.setFamilyId(existing.getFamilyId());
        next.setDeviceInfo(truncateDeviceInfo(deviceInfo != null && !deviceInfo.isBlank() ? deviceInfo : existing.getDeviceInfo()));
        next.setCreatedAt(now);
        next.setExpiresAt(now.plusDays(refreshExpirationDays));
        refreshTokenRepository.save(next);

        return new RotatedToken(existing.getUserId(), nextRaw);
    }

    @Transactional
    public void revokeToken(String rawRefreshToken) {
        if (rawRefreshToken == null || rawRefreshToken.isBlank()) return;
        String tokenHash = sha256Hex(rawRefreshToken.trim());
        refreshTokenRepository.findByTokenHash(tokenHash).ifPresent(token -> {
            if (token.getRevokedAt() == null) {
                refreshTokenRepository.revokeAllActiveByFamilyId(token.getFamilyId(), LocalDateTime.now());
            }
        });
    }

    @Transactional
    public void revokeAllForUser(Long userId) {
        if (userId == null) return;
        refreshTokenRepository.revokeAllActiveByUserId(userId, LocalDateTime.now());
    }

    private String createTokenRow(Long userId, String familyId, String deviceInfo) {
        String raw = generateRawToken();
        LocalDateTime now = LocalDateTime.now();
        UserRefreshToken row = new UserRefreshToken();
        row.setUserId(userId);
        row.setTokenHash(sha256Hex(raw));
        row.setFamilyId(familyId);
        row.setDeviceInfo(truncateDeviceInfo(deviceInfo));
        row.setCreatedAt(now);
        row.setExpiresAt(now.plusDays(refreshExpirationDays));
        refreshTokenRepository.save(row);
        return raw;
    }

    private static String generateRawToken() {
        byte[] bytes = new byte[48];
        SECURE_RANDOM.nextBytes(bytes);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }

    public static String sha256Hex(String value) {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            return HexFormat.of().formatHex(md.digest(value.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException("SHA-256 unavailable", e);
        }
    }

    private static String truncateDeviceInfo(String deviceInfo) {
        if (deviceInfo == null || deviceInfo.isBlank()) return null;
        String trimmed = deviceInfo.trim();
        return trimmed.length() > 250 ? trimmed.substring(0, 250) : trimmed;
    }
}
