package com.example.demo.report.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.dao.DataAccessException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;
import java.time.Instant;
import java.util.*;

/** Platform-admin aggregates only. Explicit schema names avoid tenant search_path fallback. */
@Service
@Slf4j
@RequiredArgsConstructor
public class PlatformMonitorService {
    private final JdbcTemplate jdbc;
    record CompanyRow(long id, String name, String type, String status, String organization, String schema, boolean ready) {}
    record Count(long companyId, long total, long active) {}

    public Map<String,Object> stats(Long companyId) {
        if (companyId != null && companyId <= 0) throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Invalid company.");
        Object[] args = companyId == null ? new Object[0] : new Object[]{companyId};
        List<CompanyRow> companies = jdbc.query("""
            SELECT c.id,c.name,c.company_type,c.status,o.name AS organization,
                   COALESCE(NULLIF(c.schema_name,''),NULLIF(h.schema_name,''),'public') AS tenant_schema,
                   CASE WHEN c.company_type='BRANCH' THEN COALESCE(h.schema_ready,false) ELSE c.schema_ready END AS ready
            FROM public.companies c
            LEFT JOIN public.companies h ON h.id=c.parent_company_id
            LEFT JOIN public.organizations o ON o.id=c.organization_id
            WHERE c.archived_at IS NULL
            """ + (companyId == null ? "" : " AND c.id=?") + " ORDER BY c.name,c.id",
            (rs,n)->new CompanyRow(rs.getLong("id"),rs.getString("name"),rs.getString("company_type"),rs.getString("status"),
                rs.getString("organization"),rs.getString("tenant_schema"),rs.getBoolean("ready")),args);
        if (companyId != null && companies.isEmpty()) throw new ResponseStatusException(HttpStatus.NOT_FOUND,"Company not found or archived.");
        List<String> organizations = jdbc.query("SELECT o.status FROM public.organizations o" +
            (companyId == null ? "" : " WHERE EXISTS (SELECT 1 FROM public.companies c WHERE c.organization_id=o.id AND c.id=?)"),
            (rs,n)->rs.getString("status"),args);
        Map<String,List<CompanyRow>> schemas = new LinkedHashMap<>();
        Map<Long,Count> counts = new HashMap<>();
        Map<Long,String> unavailable = new HashMap<>();
        for (CompanyRow c : companies) {
            if (!c.ready()) unavailable.put(c.id(),"PENDING");
            else if (c.schema()==null || !c.schema().matches("[a-z][a-z0-9_]{0,62}") || c.schema().startsWith("pg_")) unavailable.put(c.id(),"UNAVAILABLE");
            else schemas.computeIfAbsent(c.schema(),key->new ArrayList<>()).add(c);
        }
        schemas.forEach((schema, members)-> {
            try {
                // Never fall back to public.employees when a tenant table is missing.
                if (!Boolean.TRUE.equals(jdbc.queryForObject("SELECT to_regclass(?) IS NOT NULL",Boolean.class,"\""+schema+"\".employees")))
                    throw new IllegalStateException("Employee table not ready");
                Object[] ids=members.stream().map(CompanyRow::id).toArray();
                String slots=String.join(",",Collections.nCopies(ids.length,"?"));
                List<Count> rows=jdbc.query("SELECT company_id,COUNT(*) AS total,COUNT(*) FILTER (WHERE is_active IS TRUE) AS active FROM \""+schema+"\".employees WHERE company_id IN ("+slots+") GROUP BY company_id",
                    (RowMapper<Count>)(rs,n)->new Count(rs.getLong("company_id"),rs.getLong("total"),rs.getLong("active")),ids);
                Set<Long> allowed=new HashSet<>();members.forEach(c->{allowed.add(c.id());counts.put(c.id(),new Count(c.id(),0,0));});
                rows.stream().filter(row->allowed.contains(row.companyId())).forEach(row->counts.put(row.companyId(),row));
            } catch (DataAccessException | IllegalStateException error) {
                log.warn("Platform monitor could not count tenant {} ({})",schema,error.getClass().getSimpleName());
                members.forEach(c->unavailable.put(c.id(),"UNAVAILABLE"));
            }
        });
        long total=0,active=0;
        List<Map<String,Object>> breakdown=new ArrayList<>();
        for (CompanyRow c:companies) {
            Count count=counts.get(c.id());boolean complete=count!=null&&!unavailable.containsKey(c.id());
            Map<String,Object> row=new LinkedHashMap<>();
            row.put("id",c.id());row.put("name",c.name());row.put("type",c.type());row.put("status",c.status());
            row.put("organization",Objects.toString(c.organization(),"Unassigned"));
            row.put("coverage",complete?"READY":unavailable.getOrDefault(c.id(),"UNAVAILABLE"));
            row.put("total",complete?count.total():null);row.put("active",complete?count.active():null);
            row.put("inactive",complete?count.total()-count.active():null);breakdown.add(row);
            if(complete){total+=count.total();active+=count.active();}
        }
        long activeOrgs=organizations.stream().filter("ACTIVE"::equals).count(),suspendedOrgs=organizations.stream().filter("SUSPENDED"::equals).count();
        long activeCompanies=companies.stream().filter(c->"ACTIVE".equals(c.status())).count(),suspendedCompanies=companies.stream().filter(c->"SUSPENDED".equals(c.status())).count();
        Map<String,Object> result=new LinkedHashMap<>();
        result.put("organizations",Map.of("total",organizations.size(),"active",activeOrgs,"suspended",suspendedOrgs,"inactive",organizations.size()-activeOrgs-suspendedOrgs));
        result.put("companies",Map.of("total",companies.size(),"active",activeCompanies,"suspended",suspendedCompanies,"inactive",companies.size()-activeCompanies-suspendedCompanies,
            "headOffices",companies.stream().filter(c->"HEAD_OFFICE".equals(c.type())).count(),"branches",companies.stream().filter(c->"BRANCH".equals(c.type())).count()));
        result.put("employees",Map.of("total",total,"active",active,"inactive",total-active));
        result.put("coverage",Map.of("complete",unavailable.isEmpty(),"companiesTotal",companies.size(),"companiesCounted",companies.size()-unavailable.size(),"companiesUnavailable",unavailable.size()));
        result.put("companyBreakdown",breakdown);result.put("scopeCompanyId",companyId);
        result.put("scopeLabel",companyId==null?"All companies":companies.get(0).name());result.put("asOf",Instant.now().toString());
        return result;
    }
}
