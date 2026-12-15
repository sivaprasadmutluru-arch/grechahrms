package com.example.demo.employee.service;

import com.example.demo.employee.entity.Employee;
import com.example.demo.employee.repository.EmployeeRepository;
import com.example.demo.employee.repository.EmployeeWorkInformationRepository;
import com.example.demo.common.exception.BadRequestException;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import java.util.HashSet;
import java.util.Set;

@Service
@RequiredArgsConstructor
public class ReportingManagerService {
    private final EmployeeRepository employees;
    private final EmployeeWorkInformationRepository workInformation;

    public boolean hasDirectReports(Employee manager) {
        return !directReports(manager).isEmpty();
    }

    public java.util.List<Employee> directReports(Employee manager) {
        if (manager == null || !manager.isActive() || manager.getCompany() == null) return java.util.List.of();
        return employees.findByCompanyId(manager.getCompany().getId()).stream()
                .filter(Employee::isActive)
                .filter(employee -> !employee.getId().equals(manager.getId()))
                .filter(employee -> {
                    Employee assigned = resolve(employee);
                    return assigned != null && assigned.isActive() && assigned.getId().equals(manager.getId());
                }).toList();
    }

    // Existing profiles are authoritative, including an explicitly cleared manager.
    // Never resolve an employee as their own reporting manager if legacy/imported data self-references.
    public Employee resolve(Employee employee) {
        if (employee == null) return null;
        var profile = workInformation.findByEmployeeId(employee.getId());
        Employee manager = profile.isPresent() ? profile.get().getReportingManager() : employee.getReportingManager();
        if (manager != null && manager.getId() != null && manager.getId().equals(employee.getId())) {
            return null;
        }
        return manager;
    }

    public Employee validate(Employee employee, Long managerId) {
        if (managerId == null) return null;
        Employee manager = employees.findById(managerId)
                .orElseThrow(() -> new BadRequestException("Reporting manager does not exist"));
        if (!manager.isActive() || !manager.getCompany().getId().equals(employee.getCompany().getId()))
            throw new BadRequestException("Choose an active reporting manager from the employee's company.");
        if (manager.getId().equals(employee.getId()))
            throw new BadRequestException("An employee cannot be their own reporting manager. Choose another employee.");
        Set<Long> visited = new HashSet<>();
        Employee ancestor = manager;
        while (ancestor != null) {
            if (ancestor.getId().equals(employee.getId()))
                throw new BadRequestException("Cannot select " + displayName(manager) + " as reporting manager: "
                        + displayName(manager) + " already reports to " + displayName(employee)
                        + " directly or through another manager. Choose someone outside this employee's reporting team.");
            if (!visited.add(ancestor.getId()))
                throw new BadRequestException("Cannot select " + displayName(manager)
                        + ": their existing reporting hierarchy contains a loop. Ask your HR administrator to correct it first.");
            ancestor = resolve(ancestor);
        }
        return manager;
    }

    private String displayName(Employee employee) {
        String name = ((employee.getFirstName() == null ? "" : employee.getFirstName()) + " "
                + (employee.getLastName() == null ? "" : employee.getLastName())).trim();
        return name.isBlank() ? "Employee #" + employee.getId() : name;
    }

    public void assign(Employee employee, Long managerId) {
        Employee manager = validate(employee, managerId);
        employee.setReportingManager(manager);
        employees.save(employee);
        workInformation.findByEmployeeId(employee.getId()).ifPresent(w -> {
            w.setReportingManager(manager);
            workInformation.save(w);
        });
    }
}
