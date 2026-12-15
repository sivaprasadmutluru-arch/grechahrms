package com.example.demo.performance;

import org.junit.jupiter.api.Test;
import org.springframework.security.core.Authentication;
import java.nio.charset.StandardCharsets;
import static com.example.demo.performance.PerformanceWorkflow.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class PerformanceUploadedDocumentTest {
 @Test void employeePublishDoesNotInvokeAiForUploadedDocument(){
  var service=mock(PerformanceService.class);var drafts=mock(PerformanceDrafts.class);var auth=mock(Authentication.class);
  var fields=object().put("documentText","Existing complete document without AI");
  var record=object();record.putObject("jd").putArray("versions").addObject().put("version",1).set("fields",fields);
  when(service.act(auth,20L,"jd-publish",3L,fields)).thenReturn(record);
  var result=(com.fasterxml.jackson.databind.JsonNode)new PerformanceController(service,drafts).action(auth,20L,"jd-publish",new PerformanceController.Change(3L,fields));
  assertEquals("SKIPPED",result.path("kpiAutoGeneration").asText());verifyNoInteractions(drafts);
 }
 @Test void emailAndExportPreserveAndEscapeUploadedText(){
  String text="Complete JD\nTools: <script>alert(1)</script>\nQualifications: None";
  var version=object().put("version",1);version.set("fields",object().put("documentText",text));
  String email=PerformanceDocuments.jobDescriptionEmail("Company","Employee","HR Manager","HR",version,"");
  assertTrue(email.contains("Complete JD\nTools:"));assertTrue(email.contains("Qualifications: None"));
  assertTrue(email.contains("&lt;script&gt;"));assertFalse(email.contains("<script>"));
  var service=mock(PerformanceService.class);var drafts=mock(PerformanceDrafts.class);var auth=mock(Authentication.class);
  var record=object().put("name","Employee").put("designation","HR Manager");record.putObject("jd").putArray("versions").add(version);
  when(service.record(auth,20L,null)).thenReturn(record);
  var response=new PerformanceController(service,drafts).document(auth,20L,null);
  assertEquals("application/pdf",response.getHeaders().getContentType().toString());
  assertEquals("%PDF-",new String(response.getBody(),0,5,StandardCharsets.US_ASCII));
  assertTrue(response.getBody().length>500);
 }
}
