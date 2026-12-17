package com.example.demo.employee.service;

import com.example.demo.auth.entity.UserRole;
import com.example.demo.auth.repository.UserRoleRepository;
import com.example.demo.employee.dto.EmployeeResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.LocalDate;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

/**
 * Queries employees across ALL organization schemas for the Platform Super Admin.
 *
 * Because each Organization is isolated in its own PostgreSQL schema, standard JPA
 * (which operates in a single tenant schema per request) cannot span multiple orgs.
 * This service bypasses the tenant routing layer and uses raw JDBC to build a
 * UNION ALL query that collects employees from every known org schema.
 *
 * Schema names are read from public.companies at query time, so newly onboarded
 * organizations appear automatically — no code changes needed.
 */
@Service
@RequiredArgsConstructor
public class GlobalEmployeeService {

    private final JdbcTemplate jdbcTemplate;
    private final UserRoleRepository userRoleRepository;

    // Only allow schemas that look like safe identifiers (alphanumeric + underscore)
    private static final Pattern SAFE_SCHEMA = Pattern.compile("^[a-z0-9_]+$");

    private static final String SCHEMA_QUERY =
            "SELECT schema_name FROM public.companies " +
            "WHERE company_type = 'HEAD_OFFICE' AND schema_name IS NOT NULL AND is_active = true";

    /**
     * Returns a paginated list of ALL employees from every organization's schema.
     * Only callable by PLATFORM_SUPER_ADMIN — enforced at the controller layer.
     */
    public Page<EmployeeResponse> getAllAcrossOrgs(Pageable pageable) {
        return getAllAcrossOrgs(pageable, true);
    }

    public Page<EmployeeResponse> getAllAcrossOrgs(Pageable pageable, boolean active) {
        List<String> schemas = jdbcTemplate.queryForList(SCHEMA_QUERY, String.class)
                .stream()
                .filter(s -> SAFE_SCHEMA.matcher(s).matches())
                .collect(Collectors.toList());

        if (schemas.isEmpty()) {
            return Page.empty(pageable);
        }

        String unionSql = buildUnionSql(schemas, active);

        // Deduplicate: if the same employee exists in multiple schemas (e.g. data integrity
        // issues in dev), keep only the first occurrence per (company_id, id) pair.
        String dedupedSql =
                "SELECT * FROM (" +
                "  SELECT _u.*, ROW_NUMBER() OVER (PARTITION BY _u.company_id, _u.id ORDER BY _u.created_at) AS _rn" +
                "  FROM (" + unionSql + ") _u" +
                ") _ranked WHERE _rn = 1";

        String countSql = "SELECT COUNT(*) FROM (" + dedupedSql + ") _counted";
        Long total = jdbcTemplate.queryForObject(countSql, Long.class);

        String pagedSql = "SELECT * FROM (" + dedupedSql + ") _all ORDER BY created_at DESC LIMIT ? OFFSET ?";
        List<EmployeeResponse> rows = jdbcTemplate.query(
                pagedSql,
                (rs, rowNum) -> mapRow(rs),
                pageable.getPageSize(),
                pageable.getOffset()
        );

        return new PageImpl<>(rows, pageable, total != null ? total : 0L);
    }

    /**
     * Returns employees only from the organisations explicitly assigned to a
     * company-scoped administrator.  This is deliberately separate from the
     * platform-wide query: an "All Companies" selection must mean all of the
     * caller's assignments, never all tenants on the platform.
     */
    public Page<EmployeeResponse> getAllAcrossAssignedOrgs(Long userId, Pageable pageable) {
        return getAllAcrossAssignedOrgs(userId, pageable, true);
    }

    public Page<EmployeeResponse> getAllAcrossAssignedOrgs(Long userId, Pageable pageable, boolean active) {
        List<Long> assignedCompanyIds = userRoleRepository.findByUserId(userId).stream()
                .filter(role -> role.isEffectiveOn(LocalDate.now()))
                .map(role -> role.getCompany() == null ? null : role.getCompany().getId())
                .filter(java.util.Objects::nonNull)
                .distinct()
                .toList();
        return getAllAcrossCompanyIds(assignedCompanyIds, pageable, active);
    }

    private Page<EmployeeResponse> getAllAcrossCompanyIds(List<Long> companyIds, Pageable pageable, boolean active) {
        if (companyIds == null || companyIds.isEmpty()) {
            return Page.empty(pageable);
        }
        String placeholders = companyIds.stream().map(id -> "?").collect(Collectors.joining(","));
        String schemaQuery =
                "SELECT schema_name FROM public.companies " +
                "WHERE schema_name IS NOT NULL AND is_active = true " +
                "AND (id IN (" + placeholders + ") OR parent_company_id IN (" + placeholders + "))";
        Object[] params = new Object[companyIds.size() * 2];
        for (int i = 0; i < companyIds.size(); i++) {
            params[i] = companyIds.get(i);
            params[i + companyIds.size()] = companyIds.get(i);
        }
        List<String> schemas = jdbcTemplate.queryForList(schemaQuery, String.class, params)
                .stream()
                .filter(s -> SAFE_SCHEMA.matcher(s).matches())
                .distinct()
                .collect(Collectors.toList());
        if (schemas.isEmpty()) {
            return Page.empty(pageable);
        }
        return pageAcrossSchemas(schemas, pageable, active);
    }

    private Page<EmployeeResponse> pageAcrossSchemas(List<String> schemas, Pageable pageable, boolean active) {
        String unionSql = buildUnionSql(schemas, active);

        String dedupedSql =
                "SELECT * FROM (" +
                "  SELECT _u.*, ROW_NUMBER() OVER (PARTITION BY _u.company_id, _u.id ORDER BY _u.created_at) AS _rn" +
                "  FROM (" + unionSql + ") _u" +
                ") _ranked WHERE _rn = 1";

        String countSql = "SELECT COUNT(*) FROM (" + dedupedSql + ") _counted";
        Long total = jdbcTemplate.queryForObject(countSql, Long.class);
        String pagedSql = "SELECT * FROM (" + dedupedSql + ") _all ORDER BY created_at DESC LIMIT ? OFFSET ?";
        List<EmployeeResponse> rows = jdbcTemplate.query(
                pagedSql,
                (rs, rowNum) -> mapRow(rs),
                pageable.getPageSize(),
                pageable.getOffset()
        );
        return new PageImpl<>(rows, pageable, total != null ? total : 0L);
    }

    /**
     * Returns employee IDs that are currently clocked in (check_in NOT NULL, check_out NULL today)
     * across ALL organization schemas. Only callable by PLATFORM_SUPER_ADMIN.
     */
    public Set<Long> getOnlineEmployeeIdsAcrossOrgs() {
        List<String> schemas = jdbcTemplate.queryForList(SCHEMA_QUERY, String.class)
                .stream()
                .filter(s -> SAFE_SCHEMA.matcher(s).matches())
                .collect(Collectors.toList());

        if (schemas.isEmpty()) {
            return Set.of();
        }

        Set<Long> onlineIds = new HashSet<>();
        LocalDate today = LocalDate.now(java.time.ZoneId.of("Asia/Dubai"));
        for (String schema : schemas) {
            Integer actCount = jdbcTemplate.queryForObject(
                    "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = ? AND table_name = 'attendance_activities'",
                    Integer.class, schema);
            if (actCount != null && actCount > 0) {
                onlineIds.addAll(jdbcTemplate.queryForList(
                        "SELECT DISTINCT employee_id FROM " + schema + ".attendance_activities " +
                        "WHERE attendance_date = ? AND clock_out IS NULL",
                        Long.class, today));
            }
            Integer attCount = jdbcTemplate.queryForObject(
                    "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = ? AND table_name = 'attendances'",
                    Integer.class, schema);
            if (attCount != null && attCount > 0) {
                onlineIds.addAll(jdbcTemplate.queryForList(
                        "SELECT employee_id FROM " + schema + ".attendances " +
                        "WHERE attendance_date = ? AND check_in IS NOT NULL AND check_out IS NULL",
                        Long.class, today));
            }
        }
        return onlineIds;
    }

    // ── Private helpers ───────────────────────────────────────────────────────

    private String buildUnionSql(List<String> schemas, boolean active) {
        return schemas.stream()
                .map(schema -> selectForSchema(schema, active))
                .collect(Collectors.joining(" UNION ALL "));
    }

    private String selectForSchema(String schema, boolean active) {
        return "SELECT " +
                "e.id, e.badge_id, e.employee_first_name, e.employee_last_name, " +
                "e.email, e.work_email, e.phone, e.work_phone, e.gender, " +
                "e.date_of_birth, e.marital_status, e.nationality, e.country_of_birth, " +
                "e.place_of_birth, e.permanent_address, e.current_address, " +
                "e.country, e.state, e.city, e.zip, " +
                "e.date_joining, e.employee_type, e.photo_path, e.is_active, e.created_at, " +
                "e.company_id, c.name AS company_name, " +
                "o.name AS organization_name, " +
                "e.department_id, d.name AS department_name, " +
                "e.job_position_id, jp.name AS job_position_name, " +
                "(SELECT COALESCE(jsonb_agg(jsonb_build_object('id', ap.id, 'name', ap.name, 'departmentId', ad.id, 'departmentName', ad.name) ORDER BY ap.name), '[]'::jsonb)::text " +
                "FROM " + schema + ".employee_additional_positions ep JOIN " + schema + ".job_positions ap ON ap.id = ep.job_position_id " +
                "LEFT JOIN " + schema + ".departments ad ON ad.id = ap.department_id " +
                "WHERE ep.employee_id = e.id AND ap.company_id = e.company_id AND ap.id IS DISTINCT FROM e.job_position_id) AS additional_positions, " +
                "e.job_role_id, jr.name AS job_role_name, " +
                "e.qualification, e.experience, e.children, " +
                "e.emergency_contact, e.emergency_contact_name, e.emergency_contact_relation " +
                "FROM " + schema + ".employees e " +
                "LEFT JOIN public.companies c ON c.id = e.company_id " +
                "LEFT JOIN public.organizations o ON o.id = c.organization_id " +
                "LEFT JOIN " + schema + ".departments d ON d.id = e.department_id " +
                "LEFT JOIN " + schema + ".job_positions jp ON jp.id = e.job_position_id " +
                "LEFT JOIN " + schema + ".job_roles jr ON jr.id = e.job_role_id " +
                "WHERE e.is_active = " + (active ? "true" : "false");
    }

    private EmployeeResponse mapRow(ResultSet rs) throws SQLException {
        EmployeeResponse r = new EmployeeResponse();
        r.setId(rs.getLong("id"));
        r.setBadgeId(rs.getString("badge_id"));
        String fn = rs.getString("employee_first_name");
        String ln = rs.getString("employee_last_name");
        r.setFirstName(fn);
        r.setLastName(ln);
        r.setFullName((fn != null ? fn : "") + (ln != null ? " " + ln : ""));
        r.setEmail(rs.getString("email"));
        r.setWorkEmail(rs.getString("work_email"));
        r.setPhone(rs.getString("phone"));
        r.setWorkPhone(rs.getString("work_phone"));
        r.setGender(rs.getString("gender"));
        java.sql.Date dob = rs.getDate("date_of_birth");
        r.setDateOfBirth(dob != null ? dob.toLocalDate() : null);
        r.setMaritalStatus(rs.getString("marital_status"));
        r.setNationality(rs.getString("nationality"));
        r.setCountryOfBirth(rs.getString("country_of_birth"));
        r.setPlaceOfBirth(rs.getString("place_of_birth"));
        r.setPermanentAddress(rs.getString("permanent_address"));
        r.setCurrentAddress(rs.getString("current_address"));
        r.setCountry(rs.getString("country"));
        r.setState(rs.getString("state"));
        r.setCity(rs.getString("city"));
        r.setZip(rs.getString("zip"));
        java.sql.Date dj = rs.getDate("date_joining");
        r.setDateJoining(dj != null ? dj.toLocalDate() : null);
        r.setEmployeeType(rs.getString("employee_type"));
        r.setPhotoPath(rs.getString("photo_path"));
        r.setActive(rs.getBoolean("is_active"));
        java.sql.Timestamp ca = rs.getTimestamp("created_at");
        r.setCreatedAt(ca != null ? ca.toLocalDateTime() : null);
        if (rs.getObject("company_id") != null) {
            r.setCompanyId(rs.getLong("company_id"));
        }
        r.setCompanyName(rs.getString("company_name"));
        r.setOrganizationName(rs.getString("organization_name"));
        if (rs.getObject("department_id") != null) {
            r.setDepartmentId(rs.getLong("department_id"));
        }
        r.setDepartmentName(rs.getString("department_name"));
        if (rs.getObject("job_position_id") != null) {
            r.setJobPositionId(rs.getLong("job_position_id"));
        }
        r.setJobPositionName(rs.getString("job_position_name"));
        var positions = new java.util.ArrayList<EmployeePositions.Position>();
        if (r.getJobPositionId() != null) positions.add(new EmployeePositions.Position(r.getJobPositionId(), r.getJobPositionName(), r.getDepartmentId(), r.getDepartmentName(), true));
        String additional = rs.getString("additional_positions");
        if (additional != null) try {
            for (var position : new com.fasterxml.jackson.databind.ObjectMapper().readTree(additional))
                positions.add(new EmployeePositions.Position(position.path("id").asLong(), position.path("name").asText(),
                        position.path("departmentId").isNull() ? null : position.path("departmentId").asLong(),
                        position.path("departmentName").asText(null), false));
        } catch (com.fasterxml.jackson.core.JsonProcessingException ex) { throw new SQLException("Unable to read employee positions", ex); }
        r.setPositions(positions);
        r.setAdditionalPositionIds(positions.stream().filter(p -> !p.primary()).map(EmployeePositions.Position::id).toList());
        if (rs.getObject("job_role_id") != null) {
            r.setJobRoleId(rs.getLong("job_role_id"));
        }
        r.setJobRoleName(rs.getString("job_role_name"));
        r.setQualification(rs.getString("qualification"));
        if (rs.getObject("experience") != null) {
            r.setExperience(rs.getInt("experience"));
        }
        if (rs.getObject("children") != null) {
            r.setChildren(rs.getInt("children"));
        }
        r.setEmergencyContact(rs.getString("emergency_contact"));
        r.setEmergencyContactName(rs.getString("emergency_contact_name"));
        r.setEmergencyContactRelation(rs.getString("emergency_contact_relation"));
        return r;
    }
}
