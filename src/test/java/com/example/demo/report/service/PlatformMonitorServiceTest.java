package com.example.demo.report.service;

import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.jdbc.BadSqlGrammarException;
import org.springframework.web.server.ResponseStatusException;
import java.util.*;
import static org.junit.jupiter.api.Assertions.*;

class PlatformMonitorServiceTest {
    static class Db extends JdbcTemplate {
        List<PlatformMonitorService.CompanyRow> companies=new ArrayList<>();
        Map<String,List<PlatformMonitorService.Count>> counts=new HashMap<>();
        List<String> queries=new ArrayList<>();List<List<Object>> parameters=new ArrayList<>();Set<String> fail=new HashSet<>();
        @Override @SuppressWarnings("unchecked") public <T> List<T> query(String sql,RowMapper<T> mapper,Object... args) {
            queries.add(sql);parameters.add(Arrays.asList(args));
            if(sql.contains("FROM public.companies c\n"))return (List<T>)companies.stream().filter(c->args.length==0||Objects.equals(c.id(),args[0])).toList();
            if(sql.startsWith("SELECT o.status"))return (List<T>)List.of("ACTIVE","SUSPENDED");
            for(var entry:counts.entrySet())if(sql.contains("FROM \""+entry.getKey()+"\".employees")) {
                if(fail.contains(entry.getKey()))throw new BadSqlGrammarException("test",sql,new java.sql.SQLException("synthetic"));
                return (List<T>)entry.getValue();
            }
            throw new AssertionError(sql);
        }
        @Override public <T> T queryForObject(String sql,Class<T> type,Object... args) {
            assertEquals("SELECT to_regclass(?) IS NOT NULL",sql);
            String schema=String.valueOf(args[0]).split("\"")[1];
            return type.cast(counts.containsKey(schema));
        }
    }
    static PlatformMonitorService.CompanyRow company(long id,String schema,String type,boolean ready){return new PlatformMonitorService.CompanyRow(id,"Company "+id,type,"ACTIVE","Organisation",schema,ready);}
    @SuppressWarnings("unchecked") static Map<String,Object> section(Map<String,Object> result,String key){return (Map<String,Object>)result.get(key);}
    @Test void allCompaniesAggregateTenantSchemasAndSharedBranchSchemaOnce(){
        Db db=new Db();db.companies=List.of(company(1,"alpha","HEAD_OFFICE",true),company(2,"alpha","BRANCH",true),company(3,"beta","HEAD_OFFICE",true));
        db.counts.put("alpha",List.of(new PlatformMonitorService.Count(1,10,8),new PlatformMonitorService.Count(2,4,3),new PlatformMonitorService.Count(99,900,900)));
        db.counts.put("beta",List.of(new PlatformMonitorService.Count(3,6,5)));
        var result=new PlatformMonitorService(db).stats(null);
        assertEquals(20L,section(result,"employees").get("total"));assertEquals(16L,section(result,"employees").get("active"));assertEquals(4L,section(result,"employees").get("inactive"));
        assertEquals(true,section(result,"coverage").get("complete"));assertEquals(1,db.queries.stream().filter(s->s.contains("FROM \"alpha\".employees")).count());
        assertTrue(db.queries.stream().filter(s->s.contains(".employees")).allMatch(s->s.contains("WHERE company_id IN")));
        assertNull(result.get("scopeCompanyId"));
    }
    @Test void selectedCompanyNeverCountsSiblingRowsEvenInSameSchema(){
        Db db=new Db();db.companies=List.of(company(1,"alpha","HEAD_OFFICE",true),company(2,"alpha","BRANCH",true));
        db.counts.put("alpha",List.of(new PlatformMonitorService.Count(1,10,8),new PlatformMonitorService.Count(2,4,3)));
        var result=new PlatformMonitorService(db).stats(2L);assertEquals(4L,section(result,"employees").get("total"));assertEquals(2L,result.get("scopeCompanyId"));
        assertTrue(db.parameters.contains(List.of(2L)));assertEquals(1,section(result,"companies").get("total"));
    }
    @Test void missingTenantTableIsPartialNotPublicFallbackOrFalseZero(){
        Db db=new Db();db.companies=List.of(company(1,"missing","HEAD_OFFICE",true),company(2,"beta","HEAD_OFFICE",true));
        db.counts.put("public",List.of(new PlatformMonitorService.Count(1,500,500)));db.counts.put("beta",List.of(new PlatformMonitorService.Count(2,7,6)));
        var result=new PlatformMonitorService(db).stats(null);assertEquals(false,section(result,"coverage").get("complete"));assertEquals(7L,section(result,"employees").get("total"));
        var first=(Map<?,?>)((List<?>)result.get("companyBreakdown")).get(0);assertNull(first.get("total"));assertEquals("UNAVAILABLE",first.get("coverage"));
        assertFalse(db.queries.stream().anyMatch(sql->sql.contains("FROM \"public\".employees")));
    }
    @Test void schemaFailureDoesNotHideOtherCompaniesAndUnsafeIdentifiersNeverReachSql(){
        Db db=new Db();db.companies=List.of(company(1,"bad\";DROP","HEAD_OFFICE",true),company(2,"broken","HEAD_OFFICE",true),company(3,"good","HEAD_OFFICE",true),company(4,"pending","HEAD_OFFICE",false));
        db.counts.put("broken",List.of());db.fail.add("broken");db.counts.put("good",List.of());
        var result=new PlatformMonitorService(db).stats(null);assertEquals(1,section(result,"coverage").get("companiesCounted"));assertEquals(3,section(result,"coverage").get("companiesUnavailable"));
        assertFalse(db.queries.stream().anyMatch(sql->sql.contains("DROP")));assertEquals(0L,section(result,"employees").get("total"));
    }
    @Test void legacyPublicCompanyCountsOnlyItsOwnRowsAndEmptyPlatformIsValid(){
        Db db=new Db();db.companies=List.of(company(1,"public","HEAD_OFFICE",true));db.counts.put("public",List.of(new PlatformMonitorService.Count(1,3,3)));
        assertEquals(3L,section(new PlatformMonitorService(db).stats(null),"employees").get("total"));
        db.companies=List.of();assertEquals(true,section(new PlatformMonitorService(db).stats(null),"coverage").get("complete"));
    }
    @Test void invalidAndUnknownCompanyFailClearly(){
        var service=new PlatformMonitorService(new Db());assertEquals(400,assertThrows(ResponseStatusException.class,()->service.stats(-1L)).getStatusCode().value());
        assertEquals(404,assertThrows(ResponseStatusException.class,()->service.stats(99L)).getStatusCode().value());
    }
}
