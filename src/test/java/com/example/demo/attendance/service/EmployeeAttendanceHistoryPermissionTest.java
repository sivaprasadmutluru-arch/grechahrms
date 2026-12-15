package com.example.demo.attendance.service;

import com.example.demo.attendance.controller.EmployeeAttendanceHistoryController;
import org.junit.jupiter.api.*;
import org.springframework.context.annotation.*;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import java.time.LocalDate;
import java.util.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class EmployeeAttendanceHistoryPermissionTest {
    @Configuration @EnableMethodSecurity static class Config {
        @Bean EmployeeAttendanceHistoryService service() { return mock(EmployeeAttendanceHistoryService.class); }
        @Bean EmployeeAttendanceHistoryController controller(EmployeeAttendanceHistoryService service) { return new EmployeeAttendanceHistoryController(service); }
    }
    AnnotationConfigApplicationContext context;
    @BeforeEach void setup() { context = new AnnotationConfigApplicationContext(Config.class); }
    @AfterEach void cleanup() { SecurityContextHolder.clearContext(); context.close(); }
    void role(String role) { SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken("test",null,List.of(new SimpleGrantedAuthority("ROLE_"+role)))); }
    @Test void otherRolesCannotReadOrExportAnyEmployeeHistory() {
        var controller = context.getBean(EmployeeAttendanceHistoryController.class);
        for (String role : List.of("EMPLOYEE","HR_MANAGER","DEPARTMENT_MANAGER","SUPER_ADMIN","ENTERPRISE_ADMIN")) {
            role(role);
            assertThrows(AccessDeniedException.class, () -> controller.people(7L,"",0));
            assertThrows(AccessDeniedException.class, () -> controller.history(7L,13L,2026,1));
            assertThrows(AccessDeniedException.class, () -> controller.day(7L,13L,LocalDate.of(2026,1,1)));
            assertThrows(AccessDeniedException.class, () -> controller.export(7L,13L,2026,1));
        }
        verifyNoInteractions(context.getBean(EmployeeAttendanceHistoryService.class));
    }
    @Test void platformResponseMustNotBeBrowserCached() {
        role("PLATFORM_SUPER_ADMIN");
        var response = context.getBean(EmployeeAttendanceHistoryController.class).history(7L,13L,2026,null);
        assertEquals("no-store",response.getHeaders().getCacheControl());
        verify(context.getBean(EmployeeAttendanceHistoryService.class)).history(7L,13L,2026,null);
    }
}
