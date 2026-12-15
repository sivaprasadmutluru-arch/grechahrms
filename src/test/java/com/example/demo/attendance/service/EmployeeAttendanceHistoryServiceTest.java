package com.example.demo.attendance.service;

import com.example.demo.attendance.dto.*;
import com.example.demo.attendance.entity.Attendance;
import com.example.demo.attendance.repository.*;
import com.example.demo.auth.entity.UserRole;
import com.example.demo.base.entity.Company;
import com.example.demo.common.context.AccessScopeContext;
import com.example.demo.common.exception.BadRequestException;
import com.example.demo.employee.entity.Employee;
import com.example.demo.employee.repository.EmployeeRepository;
import com.example.demo.offboarding.repository.EmployeeOffboardingRepository;
import com.example.demo.offboarding.entity.EmployeeOffboarding;
import java.time.*;
import java.util.*;
import org.junit.jupiter.api.*;
import org.springframework.data.domain.*;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.security.access.AccessDeniedException;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class EmployeeAttendanceHistoryServiceTest {
    final EmployeeRepository employees = mock(EmployeeRepository.class);
    final AttendanceRepository attendance = mock(AttendanceRepository.class);
    final AttendanceActivityRepository activities = mock(AttendanceActivityRepository.class);
    final AttendanceRegularisationRequestRepository requests = mock(AttendanceRegularisationRequestRepository.class);
    final AttendanceService calendar = mock(AttendanceService.class);
    final EmployeeOffboardingRepository offboardings = mock(EmployeeOffboardingRepository.class);
    final EmployeeAttendanceHistoryService service = new EmployeeAttendanceHistoryService(employees, attendance, activities, requests, calendar, offboardings);
    Employee employee;
    final int year = LocalDate.now(ZoneId.of("Asia/Dubai")).getYear();
    @BeforeEach void setup() {
        Company company = new Company(); company.setId(7L); company.setName("Test company");
        employee = new Employee(); employee.setId(13L); employee.setCompany(company); employee.setFirstName("Test");
        when(employees.findById(13L)).thenReturn(Optional.of(employee));
        AccessScopeContext.set(new AccessScopeContext.ScopeData(128L, 7L, null, List.of()));
    }
    @AfterEach void cleanup() { AccessScopeContext.clear(); }
    @Test void activeCompanyMustMatchQueryBeforeAnyDatabaseRead() {
        assertThrows(AccessDeniedException.class, () -> service.history(8L, 13L, year, 1));
        assertThrows(BadRequestException.class, () -> service.people(null, "", 0));
        AccessScopeContext.clear(); assertThrows(AccessDeniedException.class, () -> service.details(7L, 13L, LocalDate.now()));
        verifyNoInteractions(attendance, activities, requests, calendar);
    }
    @Test void employeeMustBelongToSelectedCompany() {
        employee.getCompany().setId(8L);
        assertThrows(AccessDeniedException.class, () -> service.history(7L, 13L, year, 1));
        assertThrows(AccessDeniedException.class, () -> service.details(7L, 13L, LocalDate.now()));
        verifyNoInteractions(attendance, activities, requests, calendar);
    }
    @Test void selfAndDepartmentScopesCannotUseThePlatformWorkspace() {
        for (var scope : List.of(UserRole.AccessScope.SELF, UserRole.AccessScope.DEPARTMENT, UserRole.AccessScope.ENTERPRISE)) {
            AccessScopeContext.set(new AccessScopeContext.ScopeData(128L,7L,scope,List.of(7L)));
            assertThrows(AccessDeniedException.class, () -> service.history(7L,13L,year,1));
            assertThrows(AccessDeniedException.class, () -> service.people(7L,"",0));
        }
        verifyNoInteractions(employees, attendance, calendar);
    }
    @Test void monthlyQueryUsesExactCompanyEmployeeAndDatesIncludingInactiveEmployee() {
        employee.setActive(false);
        var data = service.history(7L, 13L, year, 2);
        assertFalse(data.employee().active());
        verify(calendar).getCalendar(year, 2, 13L);
        verify(attendance).findByCompanyIdAndEmployeeIdInAndAttendanceDateBetween(7L, List.of(13L), LocalDate.of(year,2,1), YearMonth.of(year,2).atEndOfMonth());
    }
    @Test void yearlyViewIsTwelveCalendarMonthsAndOneBoundedRecordQuery() {
        service.history(7L, 13L, year, null);
        for (int month=1;month<=12;month++) verify(calendar).getCalendar(year,month,13L);
        verify(attendance).findByCompanyIdAndEmployeeIdInAndAttendanceDateBetween(7L,List.of(13L),LocalDate.of(year,1,1),LocalDate.of(year,12,31));
    }
    @Test void datesBeforeJoiningAndCurrentUnfinishedDayAreNotCountedAbsent() {
        LocalDate today = LocalDate.now(ZoneId.of("Asia/Dubai")); employee.setDateJoining(today);
        AttendanceCalendarDayDto before = new AttendanceCalendarDayDto(); before.setDate(today.minusDays(1)); before.setDayType("absent");
        AttendanceCalendarDayDto current = new AttendanceCalendarDayDto(); current.setDate(today); current.setDayType("absent");
        when(calendar.getCalendar(year,today.getMonthValue(),13L)).thenReturn(List.of(before,current));
        var data = service.history(7L,13L,year,today.getMonthValue());
        assertEquals("not_employed",data.days().get(0).getDayType()); assertEquals("pending",data.days().get(1).getDayType());
    }
    @Test void invalidPeriodsRejectedBeforeCalendarQueries() {
        for (Integer month : List.of(0,13)) assertThrows(BadRequestException.class, () -> service.history(7L,13L,year,month));
        assertThrows(BadRequestException.class, () -> service.history(7L,13L,year+1,null));
        assertThrows(BadRequestException.class, () -> service.history(7L,13L,1800,null));
        assertThrows(BadRequestException.class, () -> service.details(7L,13L,LocalDate.now(ZoneId.of("Asia/Dubai")).plusDays(1)));
        verifyNoInteractions(calendar, attendance, activities, requests);
    }
    @Test void historicalViewDoesNotCountDatesAfterConfirmedOffboardingAsAbsent() {
        employee.setActive(false);
        var exit = new EmployeeOffboarding(); exit.setActive(true); exit.setStatus(EmployeeOffboarding.OffboardingStatus.COMPLETED); exit.setExitDate(LocalDate.of(year,1,15));
        when(offboardings.findByEmployeeId(13L)).thenReturn(List.of(exit));
        var day = new AttendanceCalendarDayDto(); day.setDate(LocalDate.of(year,1,16)); day.setDayType("absent");
        when(calendar.getCalendar(year,1,13L)).thenReturn(List.of(day));
        assertEquals("after_exit",service.history(7L,13L,year,1).days().get(0).getDayType());
    }
    @Test void pickerIsPaginatedAndDoesNotSerializePrivateEmployeeFields() {
        when(employees.findAll(any(Specification.class),any(Pageable.class))).thenReturn(new PageImpl<>(List.of(employee)));
        var page = service.people(7L,"Test",0);
        assertEquals("Test",page.getContent().get(0).name());
        verify(employees).findAll(any(Specification.class),eq(PageRequest.of(0,30,Sort.by("firstName","lastName","id"))));
        assertThrows(BadRequestException.class, () -> service.people(7L,"x".repeat(101),0));
    }
    @Test void inactiveAttendanceRowsAreNotReturned() {
        Attendance active = new Attendance(); active.setId(1L); active.setActive(true); active.setAttendanceDate(LocalDate.of(year,1,2));
        Attendance inactive = new Attendance(); inactive.setActive(false);
        when(attendance.findByCompanyIdAndEmployeeIdInAndAttendanceDateBetween(anyLong(),anyList(),any(),any())).thenReturn(List.of(inactive,active));
        assertEquals(1,service.history(7L,13L,year,1).records().size());
    }
}
