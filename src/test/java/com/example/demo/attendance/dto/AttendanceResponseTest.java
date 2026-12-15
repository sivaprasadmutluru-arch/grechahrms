package com.example.demo.attendance.dto;

import com.example.demo.attendance.entity.Attendance;
import com.example.demo.base.entity.Company;
import com.example.demo.employee.entity.Employee;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

class AttendanceResponseTest {

    @Test
    void intentionalAutomaticCheckoutDoesNotExposeLegacyReviewFlag() {
        Attendance attendance = new Attendance();
        attendance.setClockInSource("web");
        attendance.setClockOutSource(Attendance.AUTO_CHECKOUT_SOURCE);
        attendance.setCheckoutNeedsReview(true);
        AttendanceResponse response = AttendanceResponse.from(attendance);
        assertThat(response.isCheckoutNeedsReview()).isFalse();
        assertThat(response.getClockInSource()).isEqualTo("web");
        assertThat(response.getClockOutSource()).isEqualTo(Attendance.AUTO_CHECKOUT_SOURCE);
        assertThat(UnresolvedIrregularAttendanceDto.from(attendance).isCheckoutNeedsReview()).isFalse();
    }

    @Test
    void realCheckoutReviewFlagIsPreserved() {
        Attendance attendance = new Attendance();
        attendance.setClockOutSource("mobile"); attendance.setCheckoutNeedsReview(true);
        assertThat(AttendanceResponse.from(attendance).isCheckoutNeedsReview()).isTrue();
    }

    @Test
    void biometricAttendanceUsesEmployeeBranchWhenAttendanceCompanyIsMissing() {
        Company branch = new Company();
        branch.setId(22L);
        branch.setName("Dubai Branch");

        Employee employee = new Employee();
        employee.setId(7L);
        employee.setFirstName("Test");
        employee.setLastName("Employee");
        employee.setCompany(branch);

        Attendance attendance = new Attendance();
        attendance.setId(4L);
        attendance.setEmployee(employee);
        attendance.setClockInSource("biometric");

        AttendanceResponse response = AttendanceResponse.from(attendance);

        assertThat(response.getCompanyId()).isEqualTo(22L);
        assertThat(response.getCompanyName()).isEqualTo("Dubai Branch");
    }
}
