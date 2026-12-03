package com.example.demo.employee.service;

import com.example.demo.employee.controller.EmployeeSearchController;
import org.junit.jupiter.api.*;
import org.springframework.context.annotation.*;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import java.util.List;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class EmployeeSearchPermissionTest {
 @Configuration @EnableMethodSecurity static class Config {
  @Bean EmployeeSearchService search(){return mock(EmployeeSearchService.class);}
  @Bean EmployeeSearchController controller(EmployeeSearchService search){return new EmployeeSearchController(search);}
 }
 AnnotationConfigApplicationContext context;
 @BeforeEach void setup(){context=new AnnotationConfigApplicationContext(Config.class);}
 @AfterEach void cleanup(){SecurityContextHolder.clearContext();context.close();}
 @Test void roleAloneCannotBypassTheEmployeeViewPermission(){
  SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken("test",null,List.of(new SimpleGrantedAuthority("ROLE_EMPLOYEE"))));
  assertThrows(AccessDeniedException.class,()->context.getBean(EmployeeSearchController.class).search(7L,"am"));
  verifyNoInteractions(context.getBean(EmployeeSearchService.class));
 }
 @Test void authorisedSearchUsesTheScopedServiceAndDoesNotAllowBrowserCaching(){
  SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken("test",null,List.of(new SimpleGrantedAuthority("employee:view"))));
  EmployeeSearchService service=context.getBean(EmployeeSearchService.class);
  when(service.search(7L,"am")).thenReturn(List.of(new EmployeeSearchService.Result(1L,7L,"Amina","E-1","HR","Manager")));
  var result=context.getBean(EmployeeSearchController.class).search(7L,"am");
  assertEquals("no-store",result.getHeaders().getCacheControl());assertEquals(1,result.getBody().size());verify(service).search(7L,"am");
 }
}
