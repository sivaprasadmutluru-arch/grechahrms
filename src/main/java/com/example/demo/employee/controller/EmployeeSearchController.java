package com.example.demo.employee.controller;

import com.example.demo.employee.service.EmployeeSearchService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import java.util.List;

@RestController
@RequestMapping("/api/employees/search")
@RequiredArgsConstructor
public class EmployeeSearchController {
    private final EmployeeSearchService search;
    @GetMapping
    @PreAuthorize("hasAuthority('employee:view')")
    public ResponseEntity<List<EmployeeSearchService.Result>> search(@RequestParam Long companyId, @RequestParam(defaultValue = "") String q) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(search.search(companyId, q));
    }
}
