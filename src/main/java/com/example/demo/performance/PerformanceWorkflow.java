package com.example.demo.performance;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.*;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.math.MathContext;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;

final class PerformanceWorkflow {
    static final ZoneId ZONE = ZoneId.of("Asia/Dubai");
    static final List<String> JD_FIELDS = List.of("purpose", "reportingTo", "responsibleFor", "responsibilities",
            "qualifications", "experience", "skills", "workConditions", "successMeasures");
    static final List<String> REQUIRED_JD_FIELDS = List.of("purpose", "reportingTo", "responsibilities");
    private static final Set<String> PROGRESS = Set.of("NOT_STARTED", "ON_TRACK", "AT_RISK", "COMPLETED", "NOT_COMPLETED", "BLOCKED", "OFF_TRACK");
    private static final Set<String> LEGACY_DEFAULT_PROGRESS = Set.of("ON_TRACK", "COMPLETED", "AT_RISK", "BLOCKED", "OFF_TRACK");
    private static final Set<String> PROGRESS_TONES = Set.of("emerald", "blue", "amber", "rose", "slate");
    private static final JsonNodeFactory JSON = JsonNodeFactory.instance;

    static ArrayNode defaultProgressStatuses() {
        ArrayNode list = JSON.arrayNode();
        list.add(progressStatusNode("NOT_STARTED", "Not started", "slate", true, true, false, false, false));
        list.add(progressStatusNode("ON_TRACK", "On track", "emerald", true, true, false, false, false));
        list.add(progressStatusNode("AT_RISK", "At risk", "amber", true, true, false, false, true));
        list.add(progressStatusNode("COMPLETED", "Completed", "emerald", true, true, false, true, false));
        list.add(progressStatusNode("NOT_COMPLETED", "Not completed", "rose", true, true, false, false, true));
        return list;
    }

    private static ObjectNode progressStatusNode(String code, String label, String tone, boolean enabled,
                                                 boolean employeeAllowed, boolean requiresComment,
                                                 boolean isCompleted, boolean isAlert) {
        return JSON.objectNode()
                .put("code", code)
                .put("label", label)
                .put("tone", tone)
                .put("enabled", enabled)
                .put("employeeAllowed", employeeAllowed)
                .put("requiresComment", requiresComment)
                .put("isCompleted", isCompleted)
                .put("isAlert", isAlert);
    }

    static ObjectNode ensureProgressSettings(ObjectNode settings) {
        if (settings == null) return object();
        if (!settings.has("showProgressPercentage") || !settings.path("showProgressPercentage").isBoolean()) {
            settings.put("showProgressPercentage", true);
        }
        JsonNode current = settings.path("progressStatuses");
        if (!current.isArray() || current.isEmpty() || isLegacyDefaultProgress(current)) {
            settings.set("progressStatuses", defaultProgressStatuses());
        }
        return settings;
    }

    private static boolean isLegacyDefaultProgress(JsonNode list) {
        if (list == null || !list.isArray() || list.size() != LEGACY_DEFAULT_PROGRESS.size()) return false;
        Set<String> codes = new HashSet<>();
        for (JsonNode item : list) {
            codes.add(item.path("code").asText(""));
        }
        return codes.equals(LEGACY_DEFAULT_PROGRESS);
    }

    static ArrayNode cleanProgressStatuses(JsonNode input) {
        if (input == null || !input.isArray() || input.isEmpty() || input.size() > 12) {
            throw invalid("Configure between 1 and 12 KPI progress statuses.");
        }
        ArrayNode result = JSON.arrayNode();
        Set<String> usedCodes = new HashSet<>();
        int enabledCount = 0;
        for (JsonNode raw : input) {
            if (!raw.isObject()) throw invalid("Each progress status must be an object.");
            String label = text(raw, "label", 40, true);
            String rawCode = raw.path("code").isTextual() ? raw.path("code").asText("").strip() : "";
            String baseCode = normalizeStatusCode(rawCode.isBlank() ? label : rawCode);
            if (baseCode.isBlank()) baseCode = "STATUS";
            String code = baseCode;
            int suffix = 2;
            while (!usedCodes.add(code)) {
                String tail = "_" + suffix++;
                int maxPrefix = Math.max(1, 30 - tail.length());
                code = baseCode.substring(0, Math.min(baseCode.length(), maxPrefix)) + tail;
            }
            String tone = raw.path("tone").isTextual() ? raw.path("tone").asText("slate").strip().toLowerCase() : "slate";
            if (!PROGRESS_TONES.contains(tone)) tone = "slate";
            boolean enabled = raw.path("enabled").asBoolean(true);
            boolean employeeAllowed = raw.path("employeeAllowed").asBoolean(true);
            boolean requiresComment = raw.path("requiresComment").asBoolean(false);
            boolean isCompleted = raw.path("isCompleted").asBoolean(false);
            boolean isAlert = raw.path("isAlert").asBoolean(false);
            if (enabled) enabledCount++;
            result.add(progressStatusNode(code, label, tone, enabled, employeeAllowed, requiresComment, isCompleted, isAlert));
        }
        if (enabledCount == 0) {
            throw invalid("Enable at least one KPI progress status.");
        }
        return result;
    }

    private static String normalizeStatusCode(String value) {
        if (value == null) return "";
        String cleaned = value.trim().toUpperCase().replaceAll("[^A-Z0-9]+", "_").replaceAll("^_+|_+$", "");
        return cleaned.length() > 30 ? cleaned.substring(0, 30) : cleaned;
    }

    static JsonNode findProgressStatus(JsonNode settings, String code) {
        if (code == null || code.isBlank()) return null;
        JsonNode list = settings != null && settings.path("progressStatuses").isArray() && !settings.path("progressStatuses").isEmpty()
                ? settings.path("progressStatuses")
                : defaultProgressStatuses();
        for (JsonNode item : list) {
            if (code.equals(item.path("code").asText(""))) return item;
        }
        return null;
    }

    static String progressStatusLabel(JsonNode settings, String code) {
        JsonNode found = findProgressStatus(settings, code);
        if (found != null && !found.path("label").asText("").isBlank()) return found.path("label").asText();
        return switch (code == null ? "" : code) {
            case "NOT_STARTED" -> "Not started";
            case "ON_TRACK" -> "On track";
            case "AT_RISK" -> "At risk";
            case "COMPLETED" -> "Completed";
            case "NOT_COMPLETED" -> "Not completed";
            case "BLOCKED" -> "Blocked";
            case "OFF_TRACK" -> "Off track";
            default -> code == null || code.isBlank() ? "" : code.replace('_', ' ');
        };
    }

    private PerformanceWorkflow() {}

    static ObjectNode object() { return JSON.objectNode(); }

    static ArrayNode array(ObjectNode parent, String key) {
        if (parent.get(key) instanceof ArrayNode array) return array;
        return parent.putArray(key);
    }

    static ObjectNode child(ObjectNode parent, String key) {
        if (parent.get(key) instanceof ObjectNode object) return object;
        return parent.putObject(key);
    }

    static ResponseStatusException invalid(String message) {
        return new ResponseStatusException(HttpStatus.BAD_REQUEST, message);
    }

    static String text(JsonNode node, String key, int limit, boolean required) {
        JsonNode field = node.path(key);
        String value = field.isTextual() ? field.asText().strip() : "";
        if (value.length() > limit) throw invalid(key + " is limited to " + limit + " characters.");
        if (required && value.isBlank()) throw invalid("Complete " + key + ".");
        return value;
    }

    static String uid() { return UUID.randomUUID().toString(); }

    static ObjectNode event(long actor) {
        return object().put("actor", actor).put("at", Instant.now().toString());
    }

    static void acknowledge(ObjectNode published, long actor, String comment) {
        if (!published.has("acknowledgement"))
            published.set("acknowledgement", event(actor).put("comment", comment));
    }

    static ObjectNode cleanJd(JsonNode input, boolean publish) {
        ObjectNode jd = object();
        boolean documentMode = input.has("documentText");
        if (documentMode) jd.put("documentText", text(input, "documentText", 16000, true));
        for (String field : JD_FIELDS) {
            boolean required = publish && !documentMode && REQUIRED_JD_FIELDS.contains(field);
            jd.put(field, text(input, field, 6000, required));
        }
        if (input != null && input.hasNonNull("reportingManagerId") && input.path("reportingManagerId").asLong() > 0) {
            jd.put("reportingManagerId", input.path("reportingManagerId").asLong());
        }
        return jd;
    }

    static void publishJd(ObjectNode track, ObjectNode fields, long actor) {
        ArrayNode history = array(track, "versions");
        ObjectNode version = event(actor).put("version", history.size() + 1);
        version.set("fields", fields.deepCopy());
        history.add(version);
        track.remove("draft");
    }

    static JsonNode latest(JsonNode track) {
        JsonNode history = track.path("versions");
        return history.isEmpty() ? MissingNode.getInstance() : history.get(history.size() - 1);
    }

    static JsonNode publishedVersion(JsonNode track, Integer number) {
        if (number == null) return latest(track);
        if (number < 1) throw invalid("Select a valid published JD version.");
        for (JsonNode version : track.path("versions")) {
            if (version.path("version").asInt() == number) return version;
        }
        throw invalid("The selected published JD version is unavailable. Refresh and select an available version.");
    }

    static ArrayNode items(JsonNode input, boolean custom, boolean complete, JsonNode existing) {
        JsonNode supplied = input.path("items");
        if (!supplied.isArray() || supplied.size() > 30 || complete && supplied.isEmpty())
            throw invalid("Provide between 1 and 30 KPIs.");
        Set<String> prior = new HashSet<>();
        existing.forEach(item -> prior.add(item.path("id").asText()));
        Set<String> unique = new HashSet<>();
        BigDecimal total = BigDecimal.ZERO;
        ArrayNode result = JSON.arrayNode();
        for (JsonNode row : supplied) {
            String id = row.path("id").asText();
            if (!prior.contains(id)) id = uid();
            if (!unique.add(id)) throw invalid("A KPI cannot be included twice.");
            boolean confirm = row.path("confirmationRequired").asBoolean(false);
            if (complete && confirm) throw invalid("Confirm each suggested measure before submitting.");
            ObjectNode item = object().put("id", id)
                    .put("description", text(row, "description", 280, complete))
                    .put("target", text(row, "target", 3000, complete))
                    .put("confirmationRequired", confirm);
            for (String field : List.of("startDate", "deadline", "extensionReason"))
                item.put(field, text(row, field, "extensionReason".equals(field) ? 3000 : 10, false));
            if (custom) {
                JsonNode number = row.path("weight");
                if (!number.isNumber() || number.decimalValue().signum() <= 0
                        || number.decimalValue().compareTo(BigDecimal.valueOf(100)) > 0)
                    throw invalid("Enter a positive weight of up to 100% for every KPI.");
                total = total.add(number.decimalValue());
                item.put("weight", number.decimalValue());
            }
            result.add(item);
        }
        if (complete && custom && total.compareTo(BigDecimal.valueOf(100)) != 0)
            throw invalid("Custom KPI weights must total 100%.");
        return result;
    }

    static ArrayNode templateItems(JsonNode input, boolean custom) {
        JsonNode supplied = input.path("items");
        if (!supplied.isArray() || supplied.isEmpty() || supplied.size() > 30)
            throw invalid("Provide between 1 and 30 KPIs for a template.");
        BigDecimal total = BigDecimal.ZERO;
        ArrayNode result = JSON.arrayNode();
        for (JsonNode row : supplied) {
            ObjectNode item = object()
                    .put("id", uid())
                    .put("description", text(row, "description", 280, true))
                    .put("target", text(row, "target", 3000, true));
            if (custom) {
                JsonNode number = row.path("weight");
                if (!number.isNumber() || number.decimalValue().signum() <= 0
                        || number.decimalValue().compareTo(BigDecimal.valueOf(100)) > 0)
                    throw invalid("Enter a positive weight of up to 100% for every template KPI.");
                total = total.add(number.decimalValue());
                item.put("weight", number.decimalValue());
            }
            result.add(item);
        }
        if (custom && total.compareTo(BigDecimal.valueOf(100)) != 0)
            throw invalid("Custom template KPI weights must total 100%.");
        return result;
    }

    /** Dates are cycle-scoped. Extensions are proposals until the normal approval completes. */
    static void scheduleKpis(ArrayNode items, JsonNode settings, JsonNode active, boolean complete) {
        LocalDate cycleStart = LocalDate.parse(settings.path("start").asText()), cycleEnd = LocalDate.parse(settings.path("end").asText());
        java.util.Map<String, JsonNode> baseline = new java.util.HashMap<>();
        active.path("items").forEach(item -> baseline.put(item.path("id").asText(), item));
        for (JsonNode raw : items) {
            ObjectNode item = (ObjectNode) raw;
            JsonNode prior = baseline.get(item.path("id").asText());
            LocalDate start = scheduleDate(item, "startDate", prior == null ? cycleStart : scheduleDate(prior, "startDate", cycleStart));
            LocalDate deadline = scheduleDate(item, "deadline", prior == null ? cycleEnd : scheduleDate(prior, "deadline", cycleEnd));
            if (start.isBefore(cycleStart) || deadline.isAfter(cycleEnd) || deadline.isBefore(start))
                throw invalid("KPI dates must be within the review cycle, with the deadline on or after the start date.");
            item.put("startDate", start.toString()).put("deadline", deadline.toString());
            LocalDate previous = prior == null ? deadline : scheduleDate(prior, "deadline", cycleEnd);
            // Never trust a client-supplied original date or change-history array.
            item.put("originalDeadline", prior == null ? deadline.toString()
                    : prior.path("originalDeadline").asText(previous.toString()));
            String reason = text(item, "extensionReason", 3000, false);
            if (prior != null && deadline.isAfter(previous)) {
                if (complete && reason.isBlank()) throw invalid("Provide a reason for each KPI deadline extension.");
                item.put("previousDeadline", previous.toString()).put("extensionReason", reason);
            } else {
                item.remove(List.of("previousDeadline", "extensionReason"));
            }
        }
    }

    static LocalDate scheduleDate(JsonNode item, String field, LocalDate fallback) {
        String value = item.path(field).asText("");
        if (value.isBlank()) return fallback;
        try { return LocalDate.parse(value); }
        catch (java.time.format.DateTimeParseException ex) { throw invalid("Enter a valid KPI " + field + " in YYYY-MM-DD format."); }
    }

    static ObjectNode ratings(JsonNode supplied, JsonNode snapshot, boolean complete) {
        if (!supplied.isObject()) throw invalid("Enter ratings for this review.");
        ObjectNode result = object();
        for (JsonNode item : snapshot.path("items")) {
            String id = item.path("id").asText();
            JsonNode row = supplied.path(id);
            JsonNode rating = row.path("rating");
            if (rating.isMissingNode() || rating.isNull()) {
                if (complete) throw invalid("Rate every KPI before submitting the review.");
            } else if (!rating.isIntegralNumber() || rating.intValue() < 1 || rating.intValue() > 3) {
                throw invalid("Ratings must be 1, 2, or 3.");
            }
            ObjectNode clean = object().put("comment", text(row, "comment", 3000, false));
            if (rating.isIntegralNumber()) clean.put("rating", rating.intValue());
            result.set(id, clean);
        }
        return result;
    }

    static BigDecimal score(JsonNode items, JsonNode ratings, boolean custom) {
        BigDecimal numerator = BigDecimal.ZERO;
        BigDecimal denominator = BigDecimal.ZERO;
        for (JsonNode item : items) {
            JsonNode rating = ratings.path(item.path("id").asText()).path("rating");
            if (!rating.isIntegralNumber()) continue;
            BigDecimal weight = custom ? item.path("weight").decimalValue() : BigDecimal.ONE;
            numerator = numerator.add(weight.multiply(rating.decimalValue()));
            denominator = denominator.add(weight);
        }
        return denominator.signum() == 0 ? null : numerator.divide(denominator, MathContext.DECIMAL128);
    }

    static ObjectNode addProgress(ObjectNode cycle, JsonNode payload, long actor) {
        return addProgress(cycle, payload, actor, "MANAGER", "", null);
    }

    static ObjectNode addProgress(ObjectNode cycle, JsonNode payload, long actor, String actorRole, String actorName) {
        return addProgress(cycle, payload, actor, actorRole, actorName, null);
    }

    static ObjectNode addProgress(ObjectNode cycle, JsonNode payload, long actor, String actorRole, String actorName, JsonNode settings) {
        JsonNode approved = latest(cycle.path("approved"));
        if (approved.isMissingNode()) throw invalid("Approve the KPI set before posting progress updates.");
        String id = text(payload, "id", 80, true);
        String kpiTitle = "";
        boolean found = false;
        for (JsonNode item : approved.path("items")) {
            if (id.equals(item.path("id").asText())) {
                found = true;
                kpiTitle = item.path("description").asText("");
                break;
            }
        }
        if (!found) throw invalid("This KPI is no longer active.");
        String status = text(payload, "status", 30, true);
        JsonNode configuredList = settings != null && settings.path("progressStatuses").isArray() && !settings.path("progressStatuses").isEmpty()
                ? settings.path("progressStatuses")
                : defaultProgressStatuses();
        JsonNode matchedStatus = null;
        boolean anyEmployeeAllowed = false;
        for (JsonNode candidate : configuredList) {
            if (!candidate.path("enabled").asBoolean(true)) continue;
            if (candidate.path("employeeAllowed").asBoolean(true)) anyEmployeeAllowed = true;
            if (status.equals(candidate.path("code").asText(""))) {
                matchedStatus = candidate;
            }
        }
        if (matchedStatus == null) {
            throw invalid("Select an enabled KPI progress status.");
        }
        if ("EMPLOYEE".equals(actorRole) && anyEmployeeAllowed && !matchedStatus.path("employeeAllowed").asBoolean(true)) {
            throw invalid("This progress status is only available to managers and HR.");
        }
        String statusLabel = matchedStatus.path("label").asText(progressStatusLabel(settings, status));
        boolean requiresComment = matchedStatus.path("requiresComment").asBoolean("BLOCKED".equals(status));
        boolean isCompleted = matchedStatus.path("isCompleted").asBoolean("COMPLETED".equals(status));
        boolean isAlert = matchedStatus.path("isAlert").asBoolean("BLOCKED".equals(status) || "AT_RISK".equals(status) || "OFF_TRACK".equals(status));
        String comment = text(payload, "comment", 3000, false);
        if ("EMPLOYEE".equals(actorRole) && requiresComment && comment.isBlank()) {
            throw invalid("Please add a note explaining this " + statusLabel.toLowerCase() + " status so your reporting manager can help.");
        }
        boolean showPercentage = settings == null || settings.path("showProgressPercentage").asBoolean(true);
        Integer progressPercent = null;
        if (showPercentage) {
            if ("NOT_STARTED".equals(status)) {
                progressPercent = 0;
            } else if (isCompleted) {
                progressPercent = 100;
            } else {
                JsonNode pctNode = payload.path("progressPercent");
                if (pctNode.isNumber()) {
                    int pct = pctNode.intValue();
                    if (pct < 0 || pct > 100) throw invalid("Progress percentage must be between 0 and 100.");
                    progressPercent = pct;
                }
            }
        }
        ObjectNode entry = event(actor).put("id", id).put("status", status)
                .put("statusLabel", statusLabel)
                .put("version", approved.path("version").asInt()).put("comment", comment)
                .put("actorRole", actorRole == null || actorRole.isBlank() ? "MANAGER" : actorRole)
                .put("actorName", actorName == null ? "" : actorName.strip())
                .put("date", LocalDate.now(ZONE).toString());
        if (progressPercent != null) entry.put("progressPercent", progressPercent);
        array(cycle, "progress").add(entry);
        ObjectNode summary = object().put("status", status).put("statusLabel", statusLabel)
                .put("isCompleted", isCompleted).put("isAlert", isAlert).put("requiresComment", requiresComment)
                .put("comment", comment).put("kpiTitle", kpiTitle);
        if (progressPercent != null) summary.put("progressPercent", progressPercent);
        return summary;
    }
}
