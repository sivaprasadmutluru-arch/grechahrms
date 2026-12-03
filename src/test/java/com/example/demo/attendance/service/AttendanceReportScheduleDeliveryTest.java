package com.example.demo.attendance.service;

import com.example.demo.base.repository.CompanyRepository;
import com.example.demo.base.service.EmailService;
import com.example.demo.employee.entity.Employee;
import com.example.demo.employee.repository.EmployeeRepository;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.*;
import java.time.*;
import java.util.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class AttendanceReportScheduleDeliveryTest {
 @Test void weekOffIsSkippedInTheSchedulesTimeZoneWithoutExportOrEmail() {
  var jdbc=mock(JdbcTemplate.class);var attendance=mock(AttendanceService.class);var email=mock(EmailService.class);var calendar=mock(AttendanceReportCalendar.class);
  var service=new AttendanceReportScheduleService(jdbc,mock(CompanyRepository.class),mock(EmployeeRepository.class),attendance,email,calendar);
  Object[] row={"DAILY",null,null,LocalTime.of(0,1),"Asia/Dubai","13",null,"Daily attendance"};
  when(jdbc.query(anyString(),org.mockito.ArgumentMatchers.<RowMapper<Object[]>>any(),eq(1L),eq(7L))).thenReturn(Collections.singletonList(row));
  var sunday=LocalDate.of(2026,12,6);when(calendar.dailyWindow(7L,sunday)).thenReturn(new AttendanceReportCalendar.Window(false,null,null));
  service.deliver(1,7,ZonedDateTime.of(2026,12,5,20,5,0,0,ZoneId.of("UTC")));
  verify(calendar).dailyWindow(7L,sunday);verifyNoInteractions(attendance,email);
  verify(jdbc).update(contains("last_run_status='SKIPPED'"),eq(sunday),eq(1L),eq(7L),eq(sunday));
 }
 @Test void weeklyAndMonthlySchedulesDoNotApplyDailyWeekOffSuppression() {
  for(String frequency:List.of("WEEKLY","MONTHLY")) {
   var jdbc=mock(JdbcTemplate.class);var calendar=mock(AttendanceReportCalendar.class);
   var service=new AttendanceReportScheduleService(jdbc,mock(CompanyRepository.class),mock(EmployeeRepository.class),mock(AttendanceService.class),mock(EmailService.class),calendar);
   Object[] row={frequency,1,7,LocalTime.of(9,0),"Asia/Dubai","13",null,"Attendance"};
   when(jdbc.query(anyString(),org.mockito.ArgumentMatchers.<RowMapper<Object[]>>any(),eq(1L),eq(7L))).thenReturn(Collections.singletonList(row));
   service.deliver(1,7,ZonedDateTime.of(2026,12,7,9,1,0,0,ZoneId.of("Asia/Dubai")));verifyNoInteractions(calendar);
  }
 }
 @Test void mondayEmailIncludesTheSkippedWeekOffDateRange() throws Exception {
  var jdbc=mock(JdbcTemplate.class);var employees=mock(EmployeeRepository.class);var attendance=mock(AttendanceService.class);var email=mock(EmailService.class);var calendar=mock(AttendanceReportCalendar.class);
  var service=new AttendanceReportScheduleService(jdbc,mock(CompanyRepository.class),employees,attendance,email,calendar);
  Object[] row={"DAILY",null,null,LocalTime.of(9,0),"Asia/Dubai","13",null,"Daily attendance"};
  when(jdbc.query(anyString(),org.mockito.ArgumentMatchers.<RowMapper<Object[]>>any(),eq(1L),eq(7L))).thenReturn(Collections.singletonList(row));
  when(jdbc.update(contains("last_run_date IS DISTINCT FROM"),any(),any(),any(),eq(1L),eq(7L),any())).thenReturn(1);
  var monday=LocalDate.of(2026,12,7);var friday=monday.minusDays(3);var sunday=monday.minusDays(1);
  when(calendar.dailyWindow(7L,monday)).thenReturn(new AttendanceReportCalendar.Window(true,friday,sunday));
  var recipient=new Employee();recipient.setId(13L);recipient.setEmail("recipient@example.invalid");when(employees.findByCompanyIdAndIsActiveTrue(7L)).thenReturn(List.of(recipient));when(email.hasActiveSmtpConfig(7L)).thenReturn(true);
  byte[] bytes={80,75};when(attendance.exportToExcelBytes(7L,null,friday,sunday)).thenReturn(bytes);
  when(email.sendEmailWithAttachment(eq(7L),anyString(),anyString(),anyString(),eq(recipient),anyString(),eq(bytes))).thenReturn(true);
  service.deliver(1,7,ZonedDateTime.of(monday,LocalTime.of(9,1),ZoneId.of("Asia/Dubai")));
  verify(attendance).exportToExcelBytes(7L,null,friday,sunday);
  verify(email).sendEmailWithAttachment(eq(7L),anyString(),anyString(),anyString(),eq(recipient),eq("attendance-2026-12-04-to-2026-12-06.xlsx"),eq(bytes));
 }
 @Test void dueReportDeliversThroughAvailableFallbackAndRecordsSent() throws Exception {
  var jdbc=mock(JdbcTemplate.class);var employees=mock(EmployeeRepository.class);var attendance=mock(AttendanceService.class);var email=mock(EmailService.class);
  var calendar=mock(AttendanceReportCalendar.class);
  when(calendar.dailyWindow(anyLong(),any())).thenAnswer(call -> {LocalDate date=call.getArgument(1);return new AttendanceReportCalendar.Window(true,date.minusDays(1),date.minusDays(1));});
  var service=new AttendanceReportScheduleService(jdbc,mock(CompanyRepository.class),employees,attendance,email,calendar);
  Object[] row={"DAILY",null,null,LocalTime.of(9,15),"Asia/Dubai","13",null,"Daily attendance"};
  when(jdbc.query(anyString(),org.mockito.ArgumentMatchers.<RowMapper<Object[]>>any(),eq(1L),eq(7L))).thenReturn(Collections.singletonList(row));
  when(jdbc.update(contains("last_run_date IS DISTINCT FROM"),any(),any(),any(),eq(1L),eq(7L),any())).thenReturn(1);
  var recipient=new Employee();recipient.setId(13L);recipient.setEmail("recipient@example.invalid");when(employees.findByCompanyIdAndIsActiveTrue(7L)).thenReturn(List.of(recipient));when(email.hasActiveSmtpConfig(7L)).thenReturn(true);
  var day=LocalDate.of(2026,11,27);byte[] bytes={80,75};when(attendance.exportToExcelBytes(7L,null,day,day)).thenReturn(bytes);
  when(email.sendEmailWithAttachment(eq(7L),eq("recipient@example.invalid"),anyString(),anyString(),eq(recipient),anyString(),eq(bytes))).thenReturn(true);
  service.deliver(1L,7L,ZonedDateTime.of(2026,11,28,9,16,0,0,ZoneId.of("Asia/Dubai")));
  verify(email).sendEmailWithAttachment(eq(7L),eq("recipient@example.invalid"),anyString(),anyString(),eq(recipient),eq("attendance-2026-11-27-to-2026-11-27.xlsx"),eq(bytes));
  verify(jdbc).update(startsWith("UPDATE public.attendance_report_schedules"),eq(LocalDate.of(2026,11,28)),eq("SENT"),eq("1 of 1 email(s) sent."),eq(1L),eq(7L));
 }
}
