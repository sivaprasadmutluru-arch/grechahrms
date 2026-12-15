package com.example.demo.auth.service;
import com.example.demo.auth.dto.UserRoleDto;
import com.example.demo.auth.entity.User;
import com.example.demo.auth.entity.UserRole;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;
class UserRoleIdentityTest {
    @Test void exposesNamesWithoutChangingPhoneLogin() {
        User user = new User();user.setId(87L);user.setUsername("971500000000");
        user.setFirstName("Arushi");user.setLastName("Jain");user.setEmail("test@example.com");
        UserRole assignment = new UserRole();assignment.setUser(user);
        UserRoleDto dto = UserRoleDto.from(assignment);
        assertEquals("Arushi",dto.getFirstName());assertEquals("Jain",dto.getLastName());
        assertEquals("971500000000",dto.getUsername());assertEquals(87L,dto.getUserId());
    }
}
