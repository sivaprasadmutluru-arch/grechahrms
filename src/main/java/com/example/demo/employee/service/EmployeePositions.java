package com.example.demo.employee.service;

import com.example.demo.base.entity.JobPosition;
import com.example.demo.base.repository.JobPositionRepository;
import com.example.demo.common.exception.BadRequestException;
import com.example.demo.employee.dto.EmployeeRequest;
import com.example.demo.employee.entity.Employee;
import java.util.*;

/** Primary + additional business positions. Unrelated to user roles or approvals. */
public final class EmployeePositions {
    private EmployeePositions() {}

    public record Position(Long id, String name, Long departmentId, String departmentName, boolean primary) {}

    public static List<Position> summaries(Employee employee) {
        Map<Long, Position> result = new LinkedHashMap<>();
        if (employee.getJobPosition() != null) add(result, employee.getJobPosition(), true);
        employee.getAdditionalPositions().stream()
                .sorted(Comparator.comparing(JobPosition::getName, Comparator.nullsLast(String.CASE_INSENSITIVE_ORDER)))
                .forEach(position -> { if (!result.containsKey(position.getId())) add(result, position, false); });
        return List.copyOf(result.values());
    }

    private static void add(Map<Long, Position> result, JobPosition position, boolean primary) {
        var department = position.getDepartment();
        result.put(position.getId(), new Position(position.getId(), position.getName(),
                department == null ? null : department.getId(), department == null ? null : department.getName(), primary));
    }

    public static void apply(Employee employee, EmployeeRequest request, JobPositionRepository positions) {
        JobPosition primary = request.getJobPositionId() == null ? employee.getJobPosition()
                : request.getJobPositionId() == 0 ? null : resolve(request.getJobPositionId(), employee, positions);
        Set<JobPosition> additional = new LinkedHashSet<>();
        if (request.getAdditionalPositionIds() != null) {
            if (request.getAdditionalPositionIds().size() > 30)
                throw new BadRequestException("Select up to 30 additional positions.");
            for (Long id : new LinkedHashSet<>(request.getAdditionalPositionIds())) {
                JobPosition position = resolve(id, employee, positions);
                if (primary == null || !Objects.equals(position.getId(), primary.getId())) additional.add(position);
            }
        } else additional.addAll(employee.getAdditionalPositions());
        if (primary != null) {
            if (!sameCompany(primary, employee)) throw new BadRequestException("Choose positions from the employee's company.");
            additional.removeIf(position -> Objects.equals(position.getId(), primary.getId()));
        }
        if (primary == null && !additional.isEmpty())
            throw new BadRequestException("Choose a primary position before adding additional positions.");
        if (additional.stream().anyMatch(position -> !sameCompany(position, employee)))
            throw new BadRequestException("Remove positions from the previous company before changing the employee's company.");
        employee.setJobPosition(primary);
        employee.getAdditionalPositions().clear();
        employee.getAdditionalPositions().addAll(additional);
    }

    private static JobPosition resolve(Long id, Employee employee, JobPositionRepository positions) {
        if (id == null || id <= 0) throw new BadRequestException("Choose a valid job position.");
        JobPosition position = positions.findById(id).orElseThrow(() -> new BadRequestException("Job position does not exist."));
        if (!position.isActive() || !sameCompany(position, employee))
            throw new BadRequestException("Choose an active job position from the employee's company.");
        return position;
    }

    private static boolean sameCompany(JobPosition position, Employee employee) {
        return position.getCompany() != null && employee.getCompany() != null
                && Objects.equals(position.getCompany().getId(), employee.getCompany().getId());
    }
}
