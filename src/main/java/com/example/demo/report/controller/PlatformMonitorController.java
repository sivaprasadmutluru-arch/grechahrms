package com.example.demo.report.controller;

import com.example.demo.report.service.PlatformMonitorService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import java.util.Map;

@RestController
@RequestMapping("/api/platform")
@RequiredArgsConstructor
public class PlatformMonitorController {
    private final PlatformMonitorService monitor;

    @GetMapping("/stats")
    @PreAuthorize("hasRole('PLATFORM_SUPER_ADMIN')")
    public ResponseEntity<Map<String,Object>> stats(@RequestParam(required=false) Long companyId) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(monitor.stats(companyId));
    }
}
