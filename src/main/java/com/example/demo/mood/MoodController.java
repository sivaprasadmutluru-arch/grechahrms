package com.example.demo.mood;

import com.example.demo.auth.security.UserPrincipal;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/mood")
@RequiredArgsConstructor
public class MoodController {

    private final MoodService moodService;

    @GetMapping("/status")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<Map<String, Object>> status(
            @AuthenticationPrincipal UserPrincipal currentUser,
            @RequestHeader(value = "X-Company-Id", required = false) Long companyId) {
        return ResponseEntity.ok(moodService.status(currentUser, companyId));
    }

    @PostMapping("/respond")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<Map<String, Object>> respond(
            @AuthenticationPrincipal UserPrincipal currentUser,
            @RequestHeader(value = "X-Company-Id", required = false) Long companyId,
            @RequestBody Map<String, Object> body) {
        return ResponseEntity.ok(moodService.respond(currentUser, companyId, body));
    }

    @GetMapping("/settings")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN','SUPER_ADMIN','ENTERPRISE_ADMIN','BRANCH_ADMIN','HR_MANAGER')")
    public ResponseEntity<Map<String, Object>> getSettings(
            @RequestHeader(value = "X-Company-Id", required = false) Long companyId) {
        return ResponseEntity.ok(moodService.getSettings(companyId));
    }

    @PutMapping("/settings")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN','SUPER_ADMIN','ENTERPRISE_ADMIN','BRANCH_ADMIN','HR_MANAGER')")
    public ResponseEntity<Map<String, Object>> saveSettings(
            @RequestHeader(value = "X-Company-Id", required = false) Long companyId,
            @RequestBody Map<String, Object> body) {
        return ResponseEntity.ok(moodService.saveSettings(companyId, body));
    }

    @GetMapping("/team-summary")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN','SUPER_ADMIN','ENTERPRISE_ADMIN','BRANCH_ADMIN','HR_MANAGER')")
    public ResponseEntity<Map<String, Object>> teamSummary(
            @RequestHeader(value = "X-Company-Id", required = false) Long companyId,
            @RequestParam(required = false) Long departmentId,
            @RequestParam(required = false) String period) {
        return ResponseEntity.ok(moodService.teamSummary(companyId, departmentId, period));
    }

    @PatchMapping("/comments/{id}/theme")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN','SUPER_ADMIN','ENTERPRISE_ADMIN','BRANCH_ADMIN','HR_MANAGER')")
    public ResponseEntity<Map<String, Object>> tagCommentTheme(
            @RequestHeader(value = "X-Company-Id", required = false) Long companyId,
            @PathVariable Long id,
            @RequestBody Map<String, Object> body) {
        String theme = body.get("theme") != null ? String.valueOf(body.get("theme")) : null;
        return ResponseEntity.ok(moodService.tagCommentTheme(companyId, id, theme));
    }
}
