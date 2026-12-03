package com.example.demo.attendance.service;

import com.example.demo.base.entity.Company;
import com.example.demo.base.entity.ShiftSchedule;
import com.example.demo.employee.entity.Employee;
import com.example.demo.employee.repository.EmployeeRepository;
import org.junit.jupiter.api.Test;
import java.time.*;
import java.util.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class AttendanceReportCalendarTest {
 EmployeeRepository employees=mock(EmployeeRepository.class);AttendanceService attendance=mock(AttendanceService.class);
 AttendanceReportCalendar calendar=new AttendanceReportCalendar(employees,attendance);
 Employee worker(long id){var e=new Employee();e.setId(id);var c=new Company();c.setId(7L);e.setCompany(c);return e;}
 ShiftSchedule shift(String off){var s=new ShiftSchedule();var c=new Company();c.setId(7L);s.setCompany(c);s.setWeeklyOffDays(off);return s;}
 void roster(String off){var employee=worker(1);when(employees.findByCompanyIdAndIsActiveTrue(7L)).thenReturn(List.of(employee));when(attendance.shiftForDate(eq(employee),any())).thenReturn(shift(off));}
 @Test void configuredSaturdaySundayOffSkipsDeliveryAndMondayCatchesFridayOnwards(){
  roster("SATURDAY,SUNDAY");assertFalse(calendar.dailyWindow(7,LocalDate.of(2026,12,5)).workingDay());assertFalse(calendar.dailyWindow(7,LocalDate.of(2026,12,6)).workingDay());
  var monday=calendar.dailyWindow(7,LocalDate.of(2026,12,7));assertTrue(monday.workingDay());assertEquals(LocalDate.of(2026,12,4),monday.from());assertEquals(LocalDate.of(2026,12,6),monday.to());
  var tuesday=calendar.dailyWindow(7,LocalDate.of(2026,12,8));assertEquals(LocalDate.of(2026,12,7),tuesday.from());assertEquals(tuesday.from(),tuesday.to());
 }
 @Test void saturdayWorkingAndFridaySaturdayOffCalendarsAreNotTreatedAsMondayFriday(){
  roster("SUNDAY");assertTrue(calendar.dailyWindow(7,LocalDate.of(2026,12,5)).workingDay());
  reset(attendance);roster("FRIDAY,SATURDAY");assertFalse(calendar.dailyWindow(7,LocalDate.of(2026,12,4)).workingDay());
  var sunday=calendar.dailyWindow(7,LocalDate.of(2026,12,6));assertTrue(sunday.workingDay());assertEquals(LocalDate.of(2026,12,3),sunday.from());
 }
 @Test void daySpecificShiftOverridesAndAnyWorkingShiftEnableDelivery(){
  var first=worker(1);var second=worker(2);when(employees.findByCompanyIdAndIsActiveTrue(7L)).thenReturn(List.of(first,second));
  when(attendance.shiftForDate(eq(first),any())).thenReturn(shift("SATURDAY,SUNDAY"));
  when(attendance.shiftForDate(eq(second),any())).thenAnswer(call->shift(call.<LocalDate>getArgument(1).getDayOfWeek()==DayOfWeek.SATURDAY?"SUNDAY":"SATURDAY,SUNDAY"));
  assertTrue(calendar.dailyWindow(7,LocalDate.of(2026,12,5)).workingDay());assertFalse(calendar.dailyWindow(7,LocalDate.of(2026,12,6)).workingDay());
 }
 @Test void noConfiguredShiftsPreservesExistingDailyDeliveryWithoutInventingAWeekend(){
  when(employees.findByCompanyIdAndIsActiveTrue(7L)).thenReturn(List.of(worker(1)));
  var result=calendar.dailyWindow(7,LocalDate.of(2026,12,6));assertTrue(result.workingDay());assertEquals(LocalDate.of(2026,12,5),result.from());
 }
 @Test void anotherCompanysShiftCannotDefineThisCompanysWeekOff(){
  var employee=worker(1);when(employees.findByCompanyIdAndIsActiveTrue(7L)).thenReturn(List.of(employee));var foreign=shift("SATURDAY,SUNDAY");foreign.getCompany().setId(8L);
  when(attendance.shiftForDate(eq(employee),any())).thenReturn(foreign);assertTrue(calendar.dailyWindow(7,LocalDate.of(2026,12,6)).workingDay());verify(employees).findByCompanyIdAndIsActiveTrue(7L);
 }
}
