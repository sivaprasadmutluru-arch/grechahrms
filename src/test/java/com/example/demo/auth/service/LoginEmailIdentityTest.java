package com.example.demo.auth.service;
import com.example.demo.auth.entity.User;
import com.example.demo.auth.repository.UserRepository;
import com.example.demo.common.exception.BadRequestException;
import org.junit.jupiter.api.Test;
import java.time.LocalDateTime;
import java.util.Optional;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
class LoginEmailIdentityTest {
    UserRepository users=mock(UserRepository.class);
    @Test void rejectsMissingOrInvalidEmail(){
        assertThrows(BadRequestException.class,()->LoginEmailIdentity.normalize(null));
        assertThrows(BadRequestException.class,()->LoginEmailIdentity.normalize("Doe"));
    }
    @Test void replacesSuppliedUsernameWithNormalizedEmail(){
        User user=new User();user.setUsername("different-name");
        LoginEmailIdentity.apply(user,"  Person@Example.com  ",users);
        assertEquals("person@example.com",user.getUsername());assertEquals(user.getEmail(),user.getUsername());
    }
    @Test void changesEmailAndUsernameTogetherAndRemovesOldRecoveryToken(){
        User user=new User();user.setId(125L);user.setEmail("events@example.com");user.setUsername("events@example.com");
        user.setPassword("unchanged-hash");user.setResetToken("test-only-token");user.setResetTokenExpiry(LocalDateTime.now());
        LoginEmailIdentity.apply(user,"operations@example.com",users);
        assertEquals("operations@example.com",user.getUsername());assertEquals(user.getEmail(),user.getUsername());
        assertEquals("unchanged-hash",user.getPassword());assertNull(user.getResetToken());assertNull(user.getResetTokenExpiry());
    }
    @Test void repairsLegacyUsernameEvenWhenEmailDidNotChange(){
        User user=new User();user.setId(1L);user.setEmail("person@example.com");user.setUsername("971500000000");
        LoginEmailIdentity.apply(user,"person@example.com",users);assertEquals(user.getEmail(),user.getUsername());
    }
    @Test void rejectsOtherAccountsEmailOrRetainedUsernameWithoutChangingIdentity(){
        User target=new User();target.setId(1L);target.setEmail("old@example.com");target.setUsername("old@example.com");
        User owner=new User();owner.setId(2L);
        when(users.findByNormalizedEmail("taken@example.com")).thenReturn(Optional.of(owner));
        assertThrows(BadRequestException.class,()->LoginEmailIdentity.apply(target,"taken@example.com",users));
        when(users.findByNormalizedUsername("retained@example.com")).thenReturn(Optional.of(owner));
        assertThrows(BadRequestException.class,()->LoginEmailIdentity.apply(target,"retained@example.com",users));
        assertEquals("old@example.com",target.getEmail());assertEquals(target.getEmail(),target.getUsername());
    }
}
