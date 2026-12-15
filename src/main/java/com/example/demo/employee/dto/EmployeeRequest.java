package com.example.demo.employee.dto;

import com.example.demo.auth.entity.Role;
import com.example.demo.auth.entity.UserRole;
import com.example.demo.employee.entity.Employee;
import com.example.demo.payroll.entity.Contract;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import lombok.Getter;
import lombok.Setter;

import java.math.BigDecimal;
import java.time.LocalDate;

@Getter
@Setter
public class EmployeeRequest {

    private String badgeId;

    @NotBlank
    private String firstName;

    private String lastName;
    private String phone;

    @Email
    private String email;

    private Employee.Gender gender;
    private LocalDate dateOfBirth;
    private Employee.MaritalStatus maritalStatus;
    private String nationality;
    private String countryOfBirth;
    private String placeOfBirth;
    private String permanentAddress;
    private String currentAddress;
    private String country;
    private String state;
    private String city;
    private String zip;
    private String workEmail;
    private String workPhone;
    private String qualification;
    private Integer experience;
    private Integer children;
    private String emergencyContact;
    private String emergencyContactName;
    private String emergencyContactRelation;
    private LocalDate dateJoining;
    private Employee.EmployeeType employeeType;

    // Optional on update (preserves existing employee company)
    private Long companyId;

    private Long departmentId;
    private Long jobPositionId;
    // Omitted by legacy clients = preserve; [] = remove all additional positions.
    private java.util.List<Long> additionalPositionIds;
    private Long jobRoleId;
    private Long workTypeId;
    private Long shiftId;
    private Long reportingManagerId;

    // null means no change (preserves existing value); explicit true/false sets it
    private Boolean isActive;

    // Optional: assign a role during employee creation (ignored on update)
    private Role.RoleName role;
    private UserRole.AccessScope accessScope;

    // Login credentials for the auto-created user account (ignored on update)
    private String password;

    // Contract fields for auto-generated contract on employee creation
    private BigDecimal basicPay;
    private BigDecimal housingAllowance;
    private BigDecimal transportAllowance;
    private BigDecimal otherAllowance;
    private BigDecimal totalSalary;
    private BigDecimal salaryPerHour;
    private LocalDate contractEndDate;
    private Contract.WageType wageType;
}
