package com.example.demo.auth.repository;

import com.example.demo.auth.entity.User;
import java.util.Optional;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class UserLoginLookupTest {
    @Test void emailLookupUsesOnlyTheCurrentEmail() {
        UserRepository repository = mock(UserRepository.class, CALLS_REAL_METHODS);
        User user = new User();
        user.setUsername("971529866896");
        user.setEmail("Vidisha@pioneerinsurance.ae");
        when(repository.findByUsername("vidisha@pioneerinsurance.ae")).thenReturn(Optional.empty());
        when(repository.findByNormalizedEmail("vidisha@pioneerinsurance.ae")).thenReturn(Optional.of(user));
        assertSame(user, repository.findForLogin("  vidisha@pioneerinsurance.ae  ").orElseThrow());
        verify(repository, never()).findByUsername(anyString());
    }

    @Test void phoneUsernameIsNotAcceptedAsLogin() {
        UserRepository repository = mock(UserRepository.class, CALLS_REAL_METHODS);
        User user = new User();
        when(repository.findByUsername("971529866896")).thenReturn(Optional.of(user));
        assertTrue(repository.findForLogin("971529866896").isEmpty());
        verify(repository, never()).findByUsername(anyString());
    }

    @Test void reassignedEventsEmailResolvesPegahNotGandharvasOldUsername() {
        UserRepository repository = mock(UserRepository.class, CALLS_REAL_METHODS);
        User gandharva = new User();gandharva.setId(125L);gandharva.setUsername("events@example.com");gandharva.setEmail("operations@example.com");
        User pegah = new User();pegah.setId(274L);pegah.setEmail("events@example.com");
        when(repository.findByUsername("events@example.com")).thenReturn(Optional.of(gandharva));
        when(repository.findByNormalizedEmail("events@example.com")).thenReturn(Optional.of(pegah));
        assertSame(pegah,repository.findForLogin("events@example.com").orElseThrow());
        verify(repository, never()).findByUsername(anyString());
    }

    @Test void blankIdentifiersDoNotQueryUsers() {
        UserRepository repository = mock(UserRepository.class, CALLS_REAL_METHODS);
        assertTrue(repository.findForLogin(null).isEmpty());
        assertTrue(repository.findForLogin("  ").isEmpty());
        verify(repository, never()).findByUsername(anyString());
        verify(repository, never()).findByNormalizedEmail(anyString());
    }
}
