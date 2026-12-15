package com.example.demo.base.service;
import org.junit.jupiter.api.Test;
import java.util.*;
import static org.junit.jupiter.api.Assertions.*;
class CommonPositionCatalogTest {
    @Test void everyIndustryIncludingCustomHasLeadershipAndOperationalPositions() {
        for(var industry:IndustryTemplateCatalog.all()) {
            Set<String> names=new HashSet<>();
            for(var department:industry.departments()) {
                assertEquals(department.positions().size(),new HashSet<>(department.positions().stream().map(String::toLowerCase).toList()).size());
                names.addAll(department.positions());
            }
            assertTrue(names.containsAll(List.of("Director","CEO","CTO","COO","CFO","Sr. Partner","HR Manager","Client HR Manager","Developer")),industry.code());
        }
    }
    @Test void industrySpecificPositionsArePreserved() {
        assertTrue(IndustryTemplateCatalog.find("HR_CONSULTING").departments().stream().anyMatch(department -> department.positions().contains("HR Consultant")));
    }
}
