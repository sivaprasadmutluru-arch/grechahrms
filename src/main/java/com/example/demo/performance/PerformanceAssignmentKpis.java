package com.example.demo.performance;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import java.time.LocalDate;
import java.util.Map;
import static com.example.demo.performance.PerformanceWorkflow.*;

/** Reusable measures only: never copy another employee's progress or acknowledgement. */
final class PerformanceAssignmentKpis {
    private PerformanceAssignmentKpis() {}

    static ObjectNode blueprint(JsonNode template, Map<String, PerformanceStore.Document> employees,
                                String role, int masterVersion, String cycleId) {
        if (template.path("items").isArray() && !template.path("items").isEmpty()) return clean(template);
        ObjectNode selected = null;
        for (var record : employees.values()) {
            JsonNode employee = record.data();
            JsonNode jd = latest(employee.path("jd"));
            if (!role.equals(jd.path("masterRole").asText()) || masterVersion != jd.path("masterVersion").asInt()) continue;
            JsonNode active = latest(employee.path("cycles").path(cycleId).path("approved"));
            if (!active.path("items").isArray() || active.path("items").isEmpty()) continue;
            ObjectNode candidate = clean(active);
            if (selected != null && !selected.equals(candidate))
                throw invalid("Employees with this JD have different KPI plans. Save a shared KPI template before assigning this JD.");
            selected = candidate;
        }
        return selected == null ? object() : selected;
    }

    private static ObjectNode clean(JsonNode source) {
        ObjectNode result = object().put("custom", source.path("custom").asBoolean());
        var rows = result.putArray("items");
        for (var item : source.path("items")) {
            var row = rows.addObject().put("description", item.path("description").asText())
                    .put("target", item.path("target").asText());
            if (result.path("custom").asBoolean()) row.set("weight", item.path("weight").deepCopy());
            // Do not silently publish incomplete AI suggestions as agreed targets.
            if (item.path("confirmationRequired").asBoolean()) row.put("confirmationRequired", true);
        }
        return result;
    }

    static ObjectNode content(JsonNode blueprint, ObjectNode cycle, JsonNode settings) {
        if (!latest(cycle.path("approved")).isMissingNode() || cycle.has("draft")
                || cycle.has("review") || "SUBMITTED".equals(cycle.path("status").asText())
                || !blueprint.path("items").isArray() || blueprint.path("items").isEmpty()) return null;
        boolean custom = blueprint.path("custom").asBoolean();
        ObjectNode content = object().put("custom", custom);
        var rows = items(blueprint, custom, true, com.fasterxml.jackson.databind.node.MissingNode.getInstance());
        LocalDate today = LocalDate.now(ZONE);
        LocalDate start = LocalDate.parse(settings.path("start").asText());
        LocalDate end = LocalDate.parse(settings.path("end").asText());
        if (today.isAfter(end)) throw invalid("The current KPI cycle has ended. Configure a new cycle before assigning KPIs.");
        for (JsonNode item : rows) ((ObjectNode)item).put("startDate", (today.isBefore(start) ? start : today).toString()).put("deadline", end.toString());
        scheduleKpis(rows, settings, com.fasterxml.jackson.databind.node.MissingNode.getInstance(), true);
        content.set("items", rows);
        return content;
    }
}
