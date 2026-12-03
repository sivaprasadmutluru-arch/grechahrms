package com.example.demo.performance;

import com.example.demo.auth.entity.User;
import com.example.demo.auth.repository.UserRepository;
import com.example.demo.base.entity.Company;
import com.example.demo.employee.entity.Employee;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.*;
import org.mockito.junit.jupiter.MockitoExtension;
import org.mockito.junit.jupiter.MockitoSettings;
import org.mockito.quality.Strictness;
import org.springframework.security.core.Authentication;
import org.springframework.web.server.ResponseStatusException;
import java.util.*;
import static com.example.demo.performance.PerformanceWorkflow.object;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class) @MockitoSettings(strictness=Strictness.LENIENT)
class PerformanceApprovalsTest {
 @Mock PerformanceStore store; @Mock PerformanceAccess access; @Mock UserRepository users;
 @Mock Authentication auth; @InjectMocks PerformanceService service;
 Company company=new Company();Employee worker=new Employee(),manager=new Employee();ObjectNode document,cycle;
 ObjectNode settings=object().put("id","2026").put("start","2026-10-01").put("end","2026-12-31");
 @BeforeEach void fixture(){
  company.setId(7L);company.setName("The Greater Change");
  worker.setId(13L);worker.setCompany(company);worker.setFirstName("Lakshmi");worker.setLastName("Ravindrakumar");
  manager.setId(83L);manager.setCompany(company);manager.setFirstName("Poonam");manager.setLastName("Dabur");
  var root=object();root.set("current",settings);when(store.get(7L,"settings","company")).thenReturn(new PerformanceStore.Document(1,root));
  document=object();cycle=document.putObject("cycles").putObject("2026");
  cycle.put("status","SUBMITTED").put("submittedRole","MANAGER").put("submittedBy",83);
  cycle.putObject("draft").putArray("items").addObject().put("description","Client response").put("target","Within 24 hours");
  cycle.putArray("approvalEvents").addObject().put("action","SUBMITTED").put("actor",83).put("role","MANAGER").put("at","2026-11-28T08:34:00Z");
  when(store.list(7L,"employee")).thenReturn(Map.of("13",new PerformanceStore.Document(5,document)));
  User poonam=new User();poonam.setId(83L);poonam.setFirstName("Poonam");poonam.setLastName("Dabur");when(users.findById(83L)).thenReturn(Optional.of(poonam));
  scope(100L,true,false,false);
 }
 void scope(long user,boolean hr,boolean own,boolean manages){
  var scope=new PerformanceAccess.Scope(user,company,own?worker:manages?manager:null,hr);
  when(access.scope(auth)).thenReturn(scope);when(access.staff(scope)).thenReturn(List.of(worker));
  when(access.access(scope,worker)).thenReturn(new PerformanceAccess.RecordAccess(scope,worker,manager,own,manages));
 }
 @Test void managerSubmissionIsActionableForDifferentPlatformAdmin(){
  var row=service.approvals(auth).path("requests").get(0);
  assertTrue(row.path("canApprove").asBoolean());assertEquals("Poonam Dabur",row.path("submittedByName").asText());
  assertEquals("HR / company administrator",row.path("approver").asText());assertEquals(5,row.path("revision").asInt());
  assertEquals("Within 24 hours",row.path("items").get(0).path("target").asText());
  assertEquals("Poonam Dabur",row.path("approvalEvents").get(0).path("actorName").asText());
  verify(store).list(7L,"employee");verify(store,never()).save(anyLong(),anyString(),anyString(),anyLong(),any());
 }
 @Test void hrSubmissionWaitsForAssignedReportingManagerNotPlatformAdmin(){
  cycle.put("submittedRole","HR").put("submittedBy",99);
  var row=service.approvals(auth).path("requests").get(0);
  assertFalse(row.path("canApprove").asBoolean());assertEquals("Poonam Dabur",row.path("approver").asText());
  scope(83L,false,false,true);assertTrue(service.approvals(auth).path("requests").get(0).path("canApprove").asBoolean());
 }
 @Test void submitterCannotApproveOwnSubmissionEvenAsPlatformAdmin(){
  scope(83L,true,false,true);
  var row=service.approvals(auth).path("requests").get(0);
  assertFalse(row.path("canApprove").asBoolean());assertTrue(row.path("decisionHint").asText().contains("You submitted"));
 }
 @Test void reportingManagerCannotApproveManagerSubmittedPlan(){
  scope(83L,false,false,true);assertFalse(service.approvals(auth).path("requests").get(0).path("canApprove").asBoolean());
 }
 @Test void employeeCannotAccessInboxOrOwnDraft(){
  scope(130L,false,true,false);assertThrows(ResponseStatusException.class,()->service.approvals(auth));
 }
 @Test void evenHrOwnEmployeeDraftIsNotIncluded(){
  scope(130L,true,true,false);assertTrue(service.approvals(auth).path("requests").isEmpty());
 }
 @Test void anotherCompanyOrInactiveEmployeeIsNotIncluded(){
  Company other=new Company();other.setId(8L);worker.setCompany(other);assertTrue(service.approvals(auth).path("requests").isEmpty());
  worker.setCompany(company);worker.setActive(false);assertTrue(service.approvals(auth).path("requests").isEmpty());
 }
 @Test void selectedCompanyAccessFailureStopsBeforeReadingDocuments(){
  reset(store);when(access.scope(auth)).thenThrow(PerformanceAccess.denied());
  assertThrows(ResponseStatusException.class,()->service.approvals(auth));verifyNoInteractions(store);
 }
 @Test void completedAndReturnedPlansAreReadOnlyInHistory(){
  cycle.put("status","CHANGES_REQUESTED");assertFalse(service.approvals(auth).path("requests").get(0).path("canApprove").asBoolean());
  cycle.put("status","APPROVED");cycle.putObject("approved").putArray("versions").addObject().putArray("items").addObject().put("description","Approved outcome");
  var row=service.approvals(auth).path("requests").get(0);assertFalse(row.path("canApprove").asBoolean());assertEquals("Approved outcome",row.path("items").get(0).path("description").asText());
 }
 @Test void historicalCycleRetainsItsOwnPeriodAndSubmission(){
  var past=cycle.deepCopy();past.set("settings",object().put("id","2025").put("start","2025-01-01").put("end","2025-12-31"));
  ((ObjectNode)document.path("cycles")).set("2025",past);
  var requests=service.approvals(auth).path("requests");assertEquals(2,requests.size());
  assertTrue(requests.toString().contains("2025-01-01"));
 }
}
