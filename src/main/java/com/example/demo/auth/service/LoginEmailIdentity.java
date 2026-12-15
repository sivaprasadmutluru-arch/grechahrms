package com.example.demo.auth.service;

import com.example.demo.auth.entity.User;
import com.example.demo.auth.repository.UserRepository;
import com.example.demo.common.exception.BadRequestException;
import java.util.Locale;
import java.util.Objects;

/** The current email is the single login identifier; usernames cannot retain old email aliases. */
public final class LoginEmailIdentity {
    private LoginEmailIdentity() {}
    public static String normalize(String email) {
        if (email == null || email.isBlank()) throw new BadRequestException("A login email is required");
        String normalized = email.trim().toLowerCase(Locale.ROOT);
        if (!normalized.matches("^[^\\s@]+@[^\\s@]+$"))
            throw new BadRequestException("Enter a valid login email address");
        return normalized;
    }
    public static void apply(User user, String suppliedEmail, UserRepository users) {
        String email = normalize(suppliedEmail);
        users.findByNormalizedEmail(email).filter(owner -> !Objects.equals(owner.getId(), user.getId()))
                .ifPresent(owner -> { throw new BadRequestException("This email already belongs to another login account."); });
        users.findByNormalizedUsername(email).filter(owner -> !Objects.equals(owner.getId(), user.getId()))
                .ifPresent(owner -> { throw new BadRequestException("This email is still assigned to another account's login. Update that account first."); });
        if (user.getId() != null && !email.equalsIgnoreCase(Objects.toString(user.getEmail(), ""))) {
            user.setResetToken(null);
            user.setResetTokenExpiry(null);
        }
        user.setEmail(email);
        user.setUsername(email);
    }
}
