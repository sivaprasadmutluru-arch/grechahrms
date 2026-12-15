package com.example.demo.report.service;

import com.example.demo.report.controller.PlatformMonitorController;
import org.junit.jupiter.api.*;
import org.springframework.context.annotation.*;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import java.util.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class PlatformMonitorPermissionTest {
 @Configuration @EnableMethodSecurity static class Config {
  @Bean PlatformMonitorService monitor(){return mock(PlatformMonitorService.class);}
  @Bean PlatformMonitorController controller(PlatformMonitorService monitor){return new PlatformMonitorController(monitor);}
 }
 AnnotationConfigApplicationContext context;
 @BeforeEach void setup(){context=new AnnotationConfigApplicationContext(Config.class);}
 @AfterEach void cleanup(){SecurityContextHolder.clearContext();context.close();}
 void role(String name){SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken("test",null,List.of(new SimpleGrantedAuthority("ROLE_"+name))));}
 @Test void otherRolesCannotReadPlatformCounts(){
  for(String name:List.of("EMPLOYEE","HR_MANAGER","ENTERPRISE_ADMIN","SUPER_ADMIN")) {
   role(name);assertThrows(AccessDeniedException.class,()->context.getBean(PlatformMonitorController.class).stats(null));
  }
  verifyNoInteractions(context.getBean(PlatformMonitorService.class));
 }
 @Test void platformAdminCanReadCountsWithoutBrowserCaching(){
  role("PLATFORM_SUPER_ADMIN");var service=context.getBean(PlatformMonitorService.class);
  when(service.stats(7L)).thenReturn(Map.of("scopeLabel","Test company"));
  var response=context.getBean(PlatformMonitorController.class).stats(7L);
  assertEquals("no-store",response.getHeaders().getCacheControl());assertEquals("Test company",response.getBody().get("scopeLabel"));verify(service).stats(7L);
 }
}
