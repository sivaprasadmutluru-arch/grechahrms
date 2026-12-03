package com.example.demo.employee.service;

import com.example.demo.auth.entity.UserRole;
import com.example.demo.common.context.AccessScopeContext;
import com.example.demo.employee.entity.Employee;
import com.example.demo.employee.repository.EmployeeRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import java.util.List;
import java.util.Locale;
import java.util.Objects;

@Service
@RequiredArgsConstructor
public class EmployeeSearchService {
    private final EmployeeRepository employees;
    public record Result(Long id, Long companyId, String name, String employeeCode, String department, String designation) {}

    @Transactional(readOnly = true)
    public List<Result> search(Long companyId, String query) {
        var scope = AccessScopeContext.get();
        if (scope == null) throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Employee search requires an authorised company context.");
        Long selected = scope.getFilterCompanyId() != null ? scope.getFilterCompanyId() : scope.getCompanyId();
        if (companyId == null || companyId <= 0 || selected == null)
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Select an organisation before searching employees.");
        if (!Objects.equals(selected, companyId) || !scope.canAccess(companyId))
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Search only the selected organisation.");
        String term = query == null ? "" : query.strip().replaceAll("\\s+", " ");
        if (term.length() > 80) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Search text must be 80 characters or fewer.");
        if (term.length() < 2) return List.of();
        if (scope.getScope() == UserRole.AccessScope.DEPARTMENT && scope.getDepartmentId() == null) return List.of();
        String[] patterns = java.util.Arrays.stream(term.toLowerCase(Locale.ROOT).split(" "))
                .map(token -> "%" + token.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%")
                .toArray(String[]::new);
        Specification<Employee> spec = (root, criteria, cb) -> {
            var name = cb.lower(cb.concat(cb.concat(cb.coalesce(root.<String>get("firstName"), ""), " "), cb.coalesce(root.<String>get("lastName"), "")));
            var predicate = cb.and(cb.equal(root.get("company").get("id"), companyId), cb.isTrue(root.get("isActive")));
            // All tokens must match, allowing surname-first and name + employee-code searches.
            for (String pattern : patterns)
                predicate = cb.and(predicate, cb.or(cb.like(name, pattern, '\\'), cb.like(cb.lower(root.get("badgeId")), pattern, '\\')));
            if (scope.isSelfScope()) predicate = cb.and(predicate, cb.equal(root.get("user").get("id"), scope.getUserId()));
            if (scope.getScope() == UserRole.AccessScope.DEPARTMENT)
                predicate = cb.and(predicate, cb.equal(root.get("department").get("id"), scope.getDepartmentId()));
            return predicate;
        };
        return employees.findAll(spec, PageRequest.of(0, 8, Sort.by("firstName", "lastName", "id"))).getContent().stream()
                // Defence in depth: never serialise a row outside this exact context.
                .filter(e -> e.isActive() && e.getCompany() != null && companyId.equals(e.getCompany().getId()))
                .filter(e -> !scope.isSelfScope() || e.getUser() != null && Objects.equals(scope.getUserId(), e.getUser().getId()))
                .filter(e -> scope.getScope() != UserRole.AccessScope.DEPARTMENT || e.getDepartment() != null && Objects.equals(scope.getDepartmentId(), e.getDepartment().getId()))
                .map(e -> new Result(e.getId(), companyId,
                        (Objects.toString(e.getFirstName(), "") + " " + Objects.toString(e.getLastName(), "")).strip(),
                        Objects.toString(e.getBadgeId(), ""), e.getDepartment() == null ? "" : e.getDepartment().getName(),
                        e.getJobPosition() == null ? "" : e.getJobPosition().getName()))
                .toList();
    }
}
