package com.example.demo.auth.security;
import com.example.demo.auth.entity.User;
import jakarta.servlet.FilterChain;
import org.junit.jupiter.api.*;
import org.springframework.mock.web.*;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.util.ReflectionTestUtils;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
class EmailSessionIdentityTest {
    JwtTokenProvider tokens=mock(JwtTokenProvider.class);
    UserDetailsServiceImpl details=mock(UserDetailsServiceImpl.class);
    JwtAuthFilter filter=new JwtAuthFilter(tokens,details);
    @AfterEach void cleanup(){SecurityContextHolder.clearContext();}
    @Test void oldEmailSubjectNeverSwitchesIdentityToItsNewOwner() throws Exception {
        when(tokens.validateToken("test-token")).thenReturn(true);
        when(tokens.getUserIdFromToken("test-token")).thenReturn(125L);
        when(tokens.getTokenVersionFromToken("test-token")).thenReturn(0);
        User owner=new User();owner.setId(125L);owner.setActive(true);owner.setUsername("operations@example.com");owner.setEmail("operations@example.com");
        when(details.loadUserById(125L)).thenReturn(new UserPrincipal(owner));
        MockHttpServletRequest req=new MockHttpServletRequest();req.addHeader("Authorization","Bearer test-token");
        filter.doFilter(req,new MockHttpServletResponse(),mock(FilterChain.class));
        assertEquals(125L,((UserPrincipal)SecurityContextHolder.getContext().getAuthentication().getPrincipal()).getId());
        verify(details,never()).loadUserByUsername(anyString());
    }
    @Test void subjectOnlyLegacyTokenIsRejectedRatherThanResolvingAReassignedEmail() throws Exception {
        when(tokens.validateToken("legacy")).thenReturn(true);
        MockHttpServletRequest req=new MockHttpServletRequest();req.addHeader("Authorization","Bearer legacy");
        filter.doFilter(req,new MockHttpServletResponse(),mock(FilterChain.class));
        assertNull(SecurityContextHolder.getContext().getAuthentication());verifyNoInteractions(details);
    }
    @Test void freshlyIssuedAccessTokenCarriesImmutableAccountId(){
        JwtTokenProvider provider=new JwtTokenProvider();
        ReflectionTestUtils.setField(provider,"jwtSecret","TestOnlySigningKeyForEmailIdentityNotARealSecret12345678901234567890");
        ReflectionTestUtils.setField(provider,"jwtExpirationMs",60_000L);
        User user=new User();user.setId(125L);user.setUsername("operations@example.com");user.setEmail("operations@example.com");
        var principal=new UserPrincipal(user);
        String token=provider.generateToken(new UsernamePasswordAuthenticationToken(principal,null,principal.getAuthorities()));
        assertEquals(125L,provider.getUserIdFromToken(token));assertEquals("operations@example.com",provider.getUsernameFromToken(token));
    }
}
