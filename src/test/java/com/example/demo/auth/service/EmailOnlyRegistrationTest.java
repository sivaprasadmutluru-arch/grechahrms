package com.example.demo.auth.service;
import com.example.demo.auth.dto.RegisterRequest;
import com.example.demo.auth.repository.UserRepository;
import com.example.demo.auth.entity.User;
import org.junit.jupiter.api.Test;
import org.springframework.security.crypto.password.PasswordEncoder;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
class EmailOnlyRegistrationTest {
    @Test void ignoresDifferentUsernameAndUsesEmailForRegistration(){
        UserRepository users=mock(UserRepository.class);PasswordEncoder encoder=mock(PasswordEncoder.class);
        when(users.save(any(User.class))).thenAnswer(i->i.getArgument(0));when(encoder.encode(anyString())).thenReturn("test-hash");
        AuthService service=new AuthService(null,users,null,null,null,null,encoder,null,null,null,null,null);
        RegisterRequest r=new RegisterRequest();r.setUsername("different-name");r.setEmail("  Person@Example.com  ");r.setPassword("TestOnlyPassword");
        User saved=service.register(r);
        assertEquals("person@example.com",saved.getEmail());assertEquals(saved.getEmail(),saved.getUsername());
    }
}
