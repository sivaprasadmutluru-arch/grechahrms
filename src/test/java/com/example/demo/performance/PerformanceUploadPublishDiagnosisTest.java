package com.example.demo.performance;

import org.junit.jupiter.api.Test;
import org.springframework.web.server.ResponseStatusException;
import static com.example.demo.performance.PerformanceWorkflow.*;
import static org.junit.jupiter.api.Assertions.*;

class PerformanceUploadPublishDiagnosisTest {
 @Test void uploadedCompleteDocumentCanPublishWithoutStructuredFieldsOrAi() {
  String text="HR Manager\nDepartment: Human Resources\nFull responsibilities and requirements from the uploaded document.";
  var cleaned=cleanJd(object().put("documentText",text),true);
  assertEquals(text,cleaned.path("documentText").asText());
  var jd=object();publishJd(jd,cleaned,1L);
  assertEquals(text,latest(jd).path("fields").path("documentText").asText());
  assertEquals("",cleaned.path("purpose").asText());
  var revised=cleanJd(object().put("documentText",text+"\nRevised requirement."),true);
  publishJd(jd,revised,1L);
  assertEquals(text,publishedVersion(jd,1).path("fields").path("documentText").asText());
 }
 @Test void emptyAndOversizeUploadedContentAreRejectedRatherThanTruncated() {
  for(String text:new String[]{"", "   ","a".repeat(16001)})
   assertThrows(ResponseStatusException.class,()->cleanJd(object().put("documentText",text),true));
  assertEquals(16000,cleanJd(object().put("documentText","a".repeat(16000)),true).path("documentText").asText().length());
 }
 @Test void removedResponsibleForInputIsOptionalAndSavedContentIsPreserved() {
  var fields=object().put("purpose","Role purpose").put("reportingTo","HR Director").put("responsibilities","Deliver HR work");
  assertEquals("",cleanJd(fields,true).path("responsibleFor").asText());
  fields.put("responsibleFor","Previously saved ownership");
  assertEquals("Previously saved ownership",cleanJd(fields,true).path("responsibleFor").asText());
 }
 @Test void sourceTextAloneCannotPublishBecauseItIsNotJdFields() {
  var upload=object().put("text","Purpose: Imported purpose\nResponsibilities: Imported duties");
  assertThrows(ResponseStatusException.class,()->cleanJd(upload,true));
 }
 @Test void fourRequiredSectionsAreEnoughForBackendPublishOptionalSectionsMayBeEmpty() {
  var fields=object().put("purpose","Role purpose").put("reportingTo","HR Director")
    .put("responsibleFor","People services").put("responsibilities","Deliver client HR work");
  var cleaned=cleanJd(fields,true);
  assertEquals("Role purpose",cleaned.path("purpose").asText());
  assertTrue(cleaned.path("qualifications").asText().isEmpty());
 }
}
