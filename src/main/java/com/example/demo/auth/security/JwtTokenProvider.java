package com.example.demo.auth.security;

import io.jsonwebtoken.*;
import io.jsonwebtoken.security.Keys;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Component;

import javax.crypto.SecretKey;
import java.nio.charset.StandardCharsets;
import java.util.Date;

@Component
public class JwtTokenProvider {

    private static final String TOKEN_VERSION_CLAIM = "tv";

    @Value("${app.jwt.secret}")
    private String jwtSecret;

    @Value("${app.jwt.previous-secret:}")
    private String previousJwtSecret;

    @Value("${app.jwt.expiration-ms}")
    private long jwtExpirationMs;

    private SecretKey getSigningKey() {
        return Keys.hmacShaKeyFor(jwtSecret.getBytes(StandardCharsets.UTF_8));
    }

    private SecretKey getPreviousSigningKey() {
        if (previousJwtSecret == null || previousJwtSecret.isBlank()) {
            return null;
        }
        return Keys.hmacShaKeyFor(previousJwtSecret.getBytes(StandardCharsets.UTF_8));
    }

    public long getExpirationMs() {
        return jwtExpirationMs;
    }

    public String generateToken(Authentication authentication) {
        UserPrincipal userPrincipal = (UserPrincipal) authentication.getPrincipal();
        return generateToken(userPrincipal.getUsername(), userPrincipal.getTokenVersion(), userPrincipal.getId());
    }

    public String generateToken(String username, int tokenVersion) {
        return generateToken(username, tokenVersion, null);
    }

    public String generateToken(String username, int tokenVersion, Long userId) {
        return Jwts.builder()
                .subject(username)
                .claim("uid", userId)
                .claim(TOKEN_VERSION_CLAIM, tokenVersion)
                .issuedAt(new Date())
                .expiration(new Date(System.currentTimeMillis() + jwtExpirationMs))
                .signWith(getSigningKey())
                .compact();
    }

    private Claims parseClaims(String token) {
        try {
            return Jwts.parser()
                    .verifyWith(getSigningKey())
                    .build()
                    .parseSignedClaims(token)
                    .getPayload();
        } catch (JwtException | IllegalArgumentException primaryError) {
            SecretKey previousKey = getPreviousSigningKey();
            if (previousKey != null) {
                return Jwts.parser()
                        .verifyWith(previousKey)
                        .build()
                        .parseSignedClaims(token)
                        .getPayload();
            }
            throw primaryError;
        }
    }

    public String getUsernameFromToken(String token) {
        return parseClaims(token).getSubject();
    }

    public Long getUserIdFromToken(String token) {
        Object id = parseClaims(token).get("uid");
        return id instanceof Number number && number.longValue() > 0 ? number.longValue() : null;
    }

    public Integer getTokenVersionFromToken(String token) {
        Object claim = parseClaims(token).get(TOKEN_VERSION_CLAIM);
        if (claim instanceof Number number) {
            return number.intValue();
        }
        return null;
    }

    public boolean validateToken(String token) {
        try {
            parseClaims(token);
            return true;
        } catch (JwtException | IllegalArgumentException e) {
            return false;
        }
    }
}
