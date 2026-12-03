package com.example.demo.attendance.service;

import com.example.demo.auth.entity.UserRole;
import com.example.demo.attendance.dto.AttendanceReportScheduleRequest.Frequency;
import com.example.demo.base.entity.Company;
import com.example.demo.base.repository.CompanyRepository;
import com.example.demo.base.service.EmailService;
import com.example.demo.common.context.AccessScopeContext;
import com.example.demo.common.exception.BadRequestException;
import com.example.demo.common.tenant.TenantContext;
import com.example.demo.employee.entity.Employee;
import com.example.demo.employee.repository.EmployeeRepository;
import org.junit.jupiter.api.*;
import org.springframework.jdbc.core.*;
import org.springframework.security.access.AccessDeniedException;
import java.time.*;
import java.util.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class AttendanceReportRetryTest {
 final JdbcTemplate jdbc=mock(JdbcTemplate.class);
 final CompanyRepository companies=mock(CompanyRepository.class);
 final EmployeeRepository employees=mock(EmployeeRepository.class);
 final AttendanceService attendance=mock(AttendanceService.class);
 final EmailService email=mock(EmailService.class);
 final AttendanceReportCalendar calendar=mock(AttendanceReportCalendar.class);
 final AttendanceReportScheduleService service=new AttendanceReportScheduleService(jdbc,companies,employees,attendance,email,calendar);
 @org.junit.jupiter.api.BeforeEach void deliveryCalendar(){when(calendar.dailyWindow(anyLong(),any())).thenAnswer(call -> {LocalDate day=call.getArgument(1);return new AttendanceReportCalendar.Window(true,day.minusDays(1),day.minusDays(1));});}
 final String token="2026-11-28T07:30:00Z";

 @BeforeEach void setup() {
  AccessScopeContext.set(new AccessScopeContext.ScopeData(1L,7L,UserRole.AccessScope.BRANCH,List.of(7L)));
  TenantContext.setTenant("greater_change");
  Company company=new Company();company.setId(7L);company.setCompanyType(Company.CompanyType.HEAD_OFFICE);
  company.setActive(true);company.setSchemaReady(true);company.setSchemaName("greater_change");
  when(companies.findById(7L)).thenReturn(Optional.of(company));
 }
 @AfterEach void clear(){AccessScopeContext.clear();TenantContext.clear();}

 Map<String,Object> attempt(boolean snapshot) {
  Map<String,Object> row=new HashMap<>(Map.of("name","Attendance report","frequency","DAILY","recipients","13","date",LocalDate.of(2026,11,28)));
  if(snapshot){row.put("from",LocalDate.of(2026,10,1));row.put("to",LocalDate.of(2026,10,31));}
  return row;
 }
 void claimed(Map<String,Object> row) {
  when(jdbc.query(contains("RETURNING name"),org.mockito.ArgumentMatchers.<RowMapper<Map<String,Object>>>any(),eq(1L),eq(7L),eq(OffsetDateTime.parse(token)))).thenReturn(List.of(row));
 }
 void validRecipient() throws Exception {
  Employee employee=new Employee();employee.setId(13L);employee.setEmail("recipient@example.invalid");
  when(employees.findByCompanyIdAndIsActiveTrue(7L)).thenReturn(List.of(employee));
  when(email.hasActiveSmtpConfig(7L)).thenReturn(true);
  when(attendance.exportToExcelBytes(eq(7L),isNull(),any(),any())).thenReturn(new byte[]{80,75});
  when(email.sendEmailWithAttachment(eq(7L),anyString(),anyString(),anyString(),eq(employee),anyString(),any())).thenReturn(true);
 }
 @Test void retryPreservesSnapshotDespiteEditedFrequencyAndNeverChangesCadence() throws Exception {
  claimed(attempt(true));validRecipient();service.retryFailed(7L,1L,token);
  verify(attendance).exportToExcelBytes(7L,null,LocalDate.of(2026,10,1),LocalDate.of(2026,10,31));
  verify(jdbc).update(contains("last_run_message=?"),eq(LocalDate.of(2026,11,28)),eq("SENT"),eq("1 of 1 email(s) sent."),eq(1L),eq(7L));
  verify(jdbc,never()).update(contains("send_at="),any(Object[].class));
 }
 @Test void legacyFailureUsesOriginalRunDateNotTodaysDate() throws Exception {
  Map<String,Object> row=attempt(false);row.put("date",LocalDate.of(2026,11,20));claimed(row);validRecipient();
  service.retryFailed(7L,1L,token);
  verify(attendance).exportToExcelBytes(7L,null,LocalDate.of(2026,11,19),LocalDate.of(2026,11,19));
 }
 @Test void staleDuplicateSuccessfulPartialOrRunningAttemptCannotClaim() {
  when(jdbc.query(contains("RETURNING name"),org.mockito.ArgumentMatchers.<RowMapper<Map<String,Object>>>any(),eq(1L),eq(7L),any())).thenReturn(List.of());
  assertThrows(BadRequestException.class,()->service.retryFailed(7L,1L,token));
  verify(jdbc).query(contains("last_run_status='FAILED' AND last_run_at=?"),org.mockito.ArgumentMatchers.<RowMapper<Map<String,Object>>>any(),eq(1L),eq(7L),eq(OffsetDateTime.parse(token)));
  verifyNoInteractions(email,attendance,employees);
 }
 @Test void malformedTokenCannotSend(){assertThrows(BadRequestException.class,()->service.retryFailed(7L,1L,"bad"));verifyNoInteractions(jdbc,email);}
 @Test void missingCompanyScopeCannotSend(){AccessScopeContext.clear();assertThrows(AccessDeniedException.class,()->service.retryFailed(7L,1L,token));verifyNoInteractions(jdbc,email);}
 @Test void anotherCompanyCannotSend(){assertThrows(AccessDeniedException.class,()->service.retryFailed(8L,1L,token));verifyNoInteractions(jdbc,email);}
 @Test void employeeSelfScopeCannotSend(){AccessScopeContext.set(new AccessScopeContext.ScopeData(1L,7L,UserRole.AccessScope.SELF,List.of(7L)));assertThrows(AccessDeniedException.class,()->service.retryFailed(7L,1L,token));verifyNoInteractions(jdbc,email);}
 @Test void departmentScopeCannotSend(){AccessScopeContext.set(new AccessScopeContext.ScopeData(1L,7L,UserRole.AccessScope.DEPARTMENT,List.of(7L)));assertThrows(AccessDeniedException.class,()->service.retryFailed(7L,1L,token));verifyNoInteractions(jdbc,email);}
 @Test void wrongTenantCannotSend(){TenantContext.setTenant("other");assertThrows(BadRequestException.class,()->service.retryFailed(7L,1L,token));verifyNoInteractions(jdbc,email);}
 @Test void smtpFailureStaysFailedAndDoesNotReturnFalseSuccess() {
  claimed(attempt(false));when(employees.findByCompanyIdAndIsActiveTrue(7L)).thenReturn(List.of());
  service.retryFailed(7L,1L,token);
  verify(jdbc).update(contains("last_run_message=?"),eq(LocalDate.of(2026,11,28)),eq("FAILED"),anyString(),eq(1L),eq(7L));
  verifyNoInteractions(email,attendance);
 }
 @Test void periodsCoverDailyPreviousWeekAndPreviousCalendarMonth() {
  LocalDate date=LocalDate.of(2026,11,28);
  assertArrayEquals(new LocalDate[]{date.minusDays(1),date.minusDays(1)},AttendanceReportScheduleService.reportPeriod(Frequency.DAILY,date));
  assertArrayEquals(new LocalDate[]{LocalDate.of(2026,11,16),LocalDate.of(2026,11,22)},AttendanceReportScheduleService.reportPeriod(Frequency.WEEKLY,date));
  assertArrayEquals(new LocalDate[]{LocalDate.of(2026,10,1),LocalDate.of(2026,10,31)},AttendanceReportScheduleService.reportPeriod(Frequency.MONTHLY,date));
 }
 @Test void schedulerLosingAtomicClaimCannotSend() {
  Object[] row={"DAILY",null,null,LocalTime.of(9,15),"Asia/Dubai","13",null,"Daily attendance"};
  when(jdbc.query(anyString(),org.mockito.ArgumentMatchers.<RowMapper<Object[]>>any(),eq(1L),eq(7L))).thenReturn(Collections.singletonList(row));
  service.deliver(1L,7L,ZonedDateTime.of(2026,11,28,12,0,0,0,ZoneId.of("Asia/Dubai")));
  verifyNoInteractions(email,attendance,employees);
 }
}
