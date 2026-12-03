package com.example.demo.performance;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.apache.poi.xwpf.usermodel.XWPFDocument;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.security.core.Authentication;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.web.server.ResponseStatusException;
import java.io.ByteArrayOutputStream;
import java.net.http.*;
import java.nio.file.*;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicReference;
import static com.example.demo.performance.PerformanceWorkflow.object;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class PerformanceDraftsTest {
    PerformanceService service; PerformanceDrafts drafts; Authentication auth; Process scan;
    AtomicReference<Path> temporary;
    @BeforeEach void setup() throws Exception {
        service=mock(PerformanceService.class);auth=mock(Authentication.class);scan=mock(Process.class);
        drafts=spy(new PerformanceDrafts(service,new ObjectMapper()));temporary=new AtomicReference<>();
        ReflectionTestUtils.setField(drafts,"scanner","configured-scanner");
        doAnswer(call->{temporary.set(call.getArgument(0));return scan;}).when(drafts).startScan(any());
        when(scan.waitFor(anyLong(),eq(TimeUnit.SECONDS))).thenReturn(true);
        when(scan.exitValue()).thenReturn(0);
    }
    MockMultipartFile txt(){return new MockMultipartFile("file","role.txt","text/plain","Lead client HR services".getBytes());}
    @Test void cleanTextWaitsForColdScannerAndDeletesTemporaryFile() throws Exception {
        assertEquals("Lead client HR services",drafts.extract(auth,1L,null,txt()));
        verify(service).generationAccess(auth,1L,null);verify(scan).waitFor(45,TimeUnit.SECONDS);
        assertFalse(Files.exists(temporary.get()));
    }
    @Test void configuredTimeoutIsBounded() throws Exception {
        ReflectionTestUtils.setField(drafts,"scanTimeoutSeconds",1000);
        drafts.extract(auth,1L,null,txt());verify(scan).waitFor(120,TimeUnit.SECONDS);
    }
    @Test void docxIsScannedBeforeExtraction() throws Exception {
        var out=new ByteArrayOutputStream();try(var doc=new XWPFDocument()){doc.createParagraph().createRun().setText("Lead HR delivery");doc.write(out);}
        assertEquals("Lead HR delivery",drafts.extract(auth,1L,null,new MockMultipartFile("file","role.docx","application/octet-stream",out.toByteArray())));
        verify(scan).waitFor(45,TimeUnit.SECONDS);assertFalse(Files.exists(temporary.get()));
    }
    @Test void docxTableTextIsIncludedInDocumentOrderWithoutAi() throws Exception {
        var out=new ByteArrayOutputStream();try(var doc=new XWPFDocument()){
            doc.createParagraph().createRun().setText("HR Manager");
            var table=doc.createTable(2,2);table.getRow(0).getCell(0).setText("Department");table.getRow(0).getCell(1).setText("Human Resources");
            table.getRow(1).getCell(0).setText("Qualifications");table.getRow(1).getCell(1).setText("None");
            doc.createParagraph().createRun().setText("Manage onboarding and employee support");doc.write(out);
        }
        var text=drafts.extract(auth,1L,null,new MockMultipartFile("file","table-jd.docx","application/octet-stream",out.toByteArray()));
        assertTrue(text.contains("Human Resources"));assertTrue(text.contains("Qualifications"));assertTrue(text.contains("None"));
        assertTrue(text.indexOf("HR Manager")<text.indexOf("Human Resources"));
        assertTrue(text.indexOf("Human Resources")<text.indexOf("Manage onboarding"));
        verify(service).generationAccess(auth,1L,null);verify(service,never()).generationContext(any(),any(),any(),anyBoolean());
    }
    @Test void infectedFileIsRejectedAndRemoved() {
        when(scan.exitValue()).thenReturn(1);
        var error=assertThrows(ResponseStatusException.class,()->drafts.extract(auth,1L,null,txt()));
        assertEquals(HttpStatus.BAD_REQUEST,error.getStatusCode());assertTrue(error.getReason().contains("security scan"));assertFalse(Files.exists(temporary.get()));
    }
    @Test void timedOutScannerIsKilledAndRemovedWithoutImporting() throws Exception {
        when(scan.waitFor(anyLong(),eq(TimeUnit.SECONDS))).thenReturn(false);when(scan.isAlive()).thenReturn(true);
        var error=assertThrows(ResponseStatusException.class,()->drafts.extract(auth,1L,null,txt()));
        assertEquals(HttpStatus.SERVICE_UNAVAILABLE,error.getStatusCode());assertTrue(error.getReason().contains("timed out"));
        verify(scan).destroyForcibly();assertFalse(Files.exists(temporary.get()));
    }
    @Test void scannerFailureDoesNotBypassSecurity() {
        when(scan.exitValue()).thenReturn(2);
        assertEquals(HttpStatus.SERVICE_UNAVAILABLE,assertThrows(ResponseStatusException.class,()->drafts.extract(auth,1L,null,txt())).getStatusCode());
    }
    @Test void missingScannerAndDisallowedFileAreRejected() throws Exception {
        ReflectionTestUtils.setField(drafts,"scanner","");
        assertEquals(HttpStatus.SERVICE_UNAVAILABLE,assertThrows(ResponseStatusException.class,()->drafts.extract(auth,1L,null,txt())).getStatusCode());
        assertEquals(HttpStatus.BAD_REQUEST,assertThrows(ResponseStatusException.class,()->drafts.extract(auth,1L,null,new MockMultipartFile("file","role.exe","application/octet-stream",new byte[]{1}))).getStatusCode());
        verify(drafts,never()).startScan(any());
    }
    @Test void concurrentScansAreBounded() throws Exception {
        var slots=(Semaphore)ReflectionTestUtils.getField(drafts,"scanSlots");slots.acquire(2);
        try {assertEquals(HttpStatus.TOO_MANY_REQUESTS,assertThrows(ResponseStatusException.class,()->drafts.extract(auth,1L,null,txt())).getStatusCode());verify(drafts,never()).startScan(any());}
        finally {slots.release(2);}
    }
    @Test void providerErrorsAreActionableAndNeverIncludeProviderBody() {
        var quota=drafts.providerFailure(429,"{\"error\":{\"code\":\"credit_balance_exhausted\",\"message\":\"private-source-text\"}}");
        assertEquals(HttpStatus.SERVICE_UNAVAILABLE,quota.getStatusCode());assertTrue(quota.getReason().contains("credits or quota"));assertFalse(quota.getReason().contains("private-source"));
        assertEquals(HttpStatus.TOO_MANY_REQUESTS,drafts.providerFailure(429,"{\"error\":{\"code\":\"rate_limit_exceeded\"}}").getStatusCode());
        assertTrue(drafts.providerFailure(401,"{}").getReason().contains("credentials"));
        assertEquals(HttpStatus.SERVICE_UNAVAILABLE,drafts.providerFailure(500,"not-json").getStatusCode());
    }
    @Test @SuppressWarnings("unchecked") void exhaustedCreditsAreNotRetriedOrReplacedByGenericError() throws Exception {
        ReflectionTestUtils.setField(drafts,"token","local-test-only");ReflectionTestUtils.setField(drafts,"model","configured-model");
        when(service.generationContext(auth,1L,null,false)).thenReturn(object());
        HttpClient client=mock(HttpClient.class);HttpResponse<String> response=mock(HttpResponse.class);
        ReflectionTestUtils.setField(drafts,"client",client);when(response.statusCode()).thenReturn(429);
        when(response.body()).thenReturn("{\"error\":{\"code\":\"credit_balance_exhausted\"}}");
        when(client.send(any(HttpRequest.class),any(HttpResponse.BodyHandler.class))).thenReturn(response);
        var error=assertThrows(ResponseStatusException.class,()->drafts.generate(auth,1L,null,"jd",object()));
        assertTrue(error.getReason().contains("credits or quota"));verify(client,times(1)).send(any(HttpRequest.class),any(HttpResponse.BodyHandler.class));
    }

    @Test @SuppressWarnings("unchecked") void generationAcceptsOmittedSkillsAndToolsAndReturnsGeneratedSkills() throws Exception {
        ReflectionTestUtils.setField(drafts,"token","local-test-only");ReflectionTestUtils.setField(drafts,"model","configured-model");
        when(service.generationContext(auth,1L,null,false)).thenReturn(object().put("role","HR Manager"));
        HttpClient client=mock(HttpClient.class);HttpResponse<String> response=mock(HttpResponse.class);
        ReflectionTestUtils.setField(drafts,"client",client);when(response.statusCode()).thenReturn(200);
        var generated=object().put("purpose","Lead HR delivery").put("reportingTo","HR Director")
                .put("responsibleFor","People operations").put("responsibilities","Manage employee services")
                .put("skills","Employee relations, clear communication and HR planning");
        var provider=object();provider.putArray("choices").addObject().putObject("message").put("content",generated.toString());
        when(response.body()).thenReturn(provider.toString());
        when(client.send(any(HttpRequest.class),any(HttpResponse.BodyHandler.class))).thenReturn(response);
        var input=object().put("industry","Professional Services").put("roleLevel","Manager")
                .put("workArrangement","On-site").put("workLocation","Dubai").put("employmentType","Full-time")
                .put("teamResponsibilities","People operations").put("requiredQualifications","Relevant HR experience");
        assertFalse(input.has("requiredSkills"));assertFalse(input.has("toolsContext"));
        assertEquals(generated.path("skills"),drafts.generate(auth,1L,null,"jd",input).path("skills"));
        verify(client,times(1)).send(any(HttpRequest.class),any(HttpResponse.BodyHandler.class));
    }
}
