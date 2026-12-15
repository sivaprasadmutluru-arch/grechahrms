package com.example.demo.base.service;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * Organization-level industry catalog providing starter Departments and Job Positions
 * for new organization onboarding and on-demand seeding of existing companies.
 */
public final class IndustryTemplateCatalog {

    public record DepartmentTemplate(String name, List<String> positions) {}

    public record IndustryTemplate(
            String code,
            String label,
            String description,
            List<DepartmentTemplate> departments
    ) {}

    private static final Map<String, IndustryTemplate> TEMPLATES = new LinkedHashMap<>();

    static {
        register(new IndustryTemplate(
                "GENERAL",
                "General Business",
                "Standard departments and roles suitable for most companies.",
                List.of(
                        new DepartmentTemplate("Executive Management", List.of("Managing Director", "General Manager", "Executive Assistant")),
                        new DepartmentTemplate("Human Resources", List.of("HR Manager", "HR Executive", "PRO / Admin Coordinator")),
                        new DepartmentTemplate("Finance & Accounts", List.of("Finance Manager", "Senior Accountant", "Accountant")),
                        new DepartmentTemplate("Operations", List.of("Operations Manager", "Operations Coordinator", "Office Administrator")),
                        new DepartmentTemplate("Sales & Marketing", List.of("Sales Manager", "Business Development Executive", "Marketing Executive"))
                )
        ));

        register(new IndustryTemplate(
                "HR_CONSULTING",
                "HR & Business Consulting",
                "Tailored for HR advisory, recruitment, and management consultancies.",
                List.of(
                        new DepartmentTemplate("Executive Leadership", List.of("Managing Partner", "Senior Partner", "Principal Consultant")),
                        new DepartmentTemplate("HR Advisory", List.of("Client HR Manager", "HR Consultant", "HR Advisor", "HR Coordinator")),
                        new DepartmentTemplate("Recruitment & Talent", List.of("Talent Acquisition Manager", "Senior Recruiter", "Recruitment Coordinator")),
                        new DepartmentTemplate("Business Development", List.of("Client Partner", "Business Development Manager", "Account Executive")),
                        new DepartmentTemplate("Finance & Operations", List.of("Finance Manager", "Accountant", "Operations Coordinator"))
                )
        ));

        register(new IndustryTemplate(
                "IT_TECHNOLOGY",
                "IT, Software & Smart Technology",
                "For software, SaaS, smart-home automation, and technology providers.",
                List.of(
                        new DepartmentTemplate("Engineering & Technical", List.of("Tech Lead", "Software Engineer", "Systems / Automation Engineer", "QA Engineer")),
                        new DepartmentTemplate("Project Delivery & Installation", List.of("Project Manager", "Installation Technician", "Technical Support Engineer")),
                        new DepartmentTemplate("Product & Design", List.of("Product Manager", "UI/UX Designer", "Solutions Architect")),
                        new DepartmentTemplate("Sales & Business Development", List.of("Sales Manager", "Account Executive", "Pre-Sales Consultant")),
                        new DepartmentTemplate("HR & Administration", List.of("HR Manager", "Office Administrator")),
                        new DepartmentTemplate("Finance & Accounts", List.of("Finance Manager", "Accountant"))
                )
        ));

        register(new IndustryTemplate(
                "TRADING_LOGISTICS",
                "General Trading & Logistics",
                "For general trading, import/export, wholesale, and supply-chain companies.",
                List.of(
                        new DepartmentTemplate("Executive Management", List.of("Managing Director", "General Manager")),
                        new DepartmentTemplate("Procurement & Sourcing", List.of("Procurement Manager", "Purchasing Officer", "Vendor Coordinator")),
                        new DepartmentTemplate("Sales & Account Management", List.of("Sales Manager", "Key Account Manager", "Sales Executive")),
                        new DepartmentTemplate("Logistics & Supply Chain", List.of("Logistics Manager", "Logistics Coordinator", "Documentation Officer", "Driver")),
                        new DepartmentTemplate("Warehouse & Inventory", List.of("Warehouse Supervisor", "Storekeeper", "Inventory Controller")),
                        new DepartmentTemplate("Finance & Accounts", List.of("Finance Manager", "Senior Accountant", "Accounts Receivable Executive")),
                        new DepartmentTemplate("HR & Administration", List.of("HR & Admin Manager", "PRO / Admin Executive"))
                )
        ));

        register(new IndustryTemplate(
                "RETAIL_ECOMMERCE",
                "Retail & E-Commerce",
                "For retail stores, gifting, consumer goods, and e-commerce brands.",
                List.of(
                        new DepartmentTemplate("Store Operations", List.of("Retail Operations Manager", "Store Manager", "Sales Associate", "Cashier")),
                        new DepartmentTemplate("E-Commerce & Digital", List.of("E-Commerce Manager", "Digital Marketing Specialist", "Content Executive")),
                        new DepartmentTemplate("Merchandising & Inventory", List.of("Buyer / Merchandiser", "Inventory Controller", "Warehouse Coordinator")),
                        new DepartmentTemplate("Customer Experience", List.of("Customer Support Lead", "Customer Service Executive")),
                        new DepartmentTemplate("Finance & Accounts", List.of("Finance Manager", "Accountant")),
                        new DepartmentTemplate("HR & Administration", List.of("HR Manager", "Admin Coordinator"))
                )
        ));

        register(new IndustryTemplate(
                "FINANCE_INSURANCE",
                "Finance & Insurance",
                "For insurance brokers, financial advisory, and accounting firms.",
                List.of(
                        new DepartmentTemplate("Underwriting & Advisory", List.of("Underwriting Manager", "Senior Insurance Advisor", "Policy Administrator")),
                        new DepartmentTemplate("Sales & Brokerage", List.of("Head of Brokerage", "Relationship Manager", "Insurance Broker", "Business Development Executive")),
                        new DepartmentTemplate("Claims & Client Service", List.of("Claims Manager", "Claims Executive", "Client Service Coordinator")),
                        new DepartmentTemplate("Compliance & Risk", List.of("Compliance Officer", "Risk Analyst")),
                        new DepartmentTemplate("Finance & Accounts", List.of("Finance Manager", "Senior Accountant", "Credit Controller")),
                        new DepartmentTemplate("HR & Administration", List.of("HR Manager", "Office Administrator"))
                )
        ));

        register(new IndustryTemplate(
                "CONSTRUCTION_REAL_ESTATE",
                "Construction & Real Estate",
                "For contracting, fit-out, engineering, and property companies.",
                List.of(
                        new DepartmentTemplate("Projects & Engineering", List.of("Project Director", "Project Manager", "Site Engineer", "MEP Engineer", "Site Supervisor")),
                        new DepartmentTemplate("Estimation & Commercial", List.of("Senior Quantity Surveyor", "Estimation Engineer", "Contracts Administrator")),
                        new DepartmentTemplate("HSE & Quality", List.of("HSE Manager", "Safety Officer", "QA/QC Engineer")),
                        new DepartmentTemplate("Procurement & Stores", List.of("Procurement Manager", "Purchasing Officer", "Site Storekeeper")),
                        new DepartmentTemplate("Finance & Accounts", List.of("Finance Manager", "Project Accountant")),
                        new DepartmentTemplate("HR & Administration", List.of("HR Manager", "Camp Boss / Admin Officer", "PRO"))
                )
        ));

        register(new IndustryTemplate(
                "EVENTS_MEDIA",
                "Events, Media & Marketing",
                "For event management, creative agencies, and production houses.",
                List.of(
                        new DepartmentTemplate("Event Production", List.of("Production Director", "Senior Event Manager", "Event Coordinator", "Technical Producer")),
                        new DepartmentTemplate("Creative & Design", List.of("Creative Director", "Graphic Designer", "3D / Stage Designer", "Video Editor")),
                        new DepartmentTemplate("Client Servicing", List.of("Account Director", "Account Manager", "Account Executive")),
                        new DepartmentTemplate("Marketing & PR", List.of("Marketing Manager", "Social Media Manager", "PR Executive")),
                        new DepartmentTemplate("Operations & Logistics", List.of("Operations Manager", "Logistics Coordinator")),
                        new DepartmentTemplate("Finance & HR", List.of("Finance Manager", "Accountant", "HR & Admin Executive"))
                )
        ));

        register(new IndustryTemplate(
                "HOSPITALITY_FB",
                "Hospitality & F&B",
                "For hotels, restaurants, cafes, and catering businesses.",
                List.of(
                        new DepartmentTemplate("Front Office & Guest Relations", List.of("Front Office Manager", "Receptionist", "Guest Relations Executive")),
                        new DepartmentTemplate("Kitchen & Culinary", List.of("Executive Chef", "Sous Chef", "Chef de Partie", "Commis Chef")),
                        new DepartmentTemplate("F&B Service", List.of("Restaurant Manager", "F&B Supervisor", "Waiter / Waitress", "Barista")),
                        new DepartmentTemplate("Housekeeping & Facilities", List.of("Housekeeping Supervisor", "Room Attendant", "Maintenance Technician")),
                        new DepartmentTemplate("Finance & HR", List.of("Finance Manager", "Accountant", "HR Coordinator"))
                )
        ));

        register(new IndustryTemplate(
                "HEALTHCARE",
                "Healthcare & Clinics",
                "For clinics, medical centers, dental practices, and wellness providers.",
                List.of(
                        new DepartmentTemplate("Medical & Clinical", List.of("Medical Director", "Specialist Physician", "General Practitioner", "Dentist")),
                        new DepartmentTemplate("Nursing & Patient Care", List.of("Head Nurse", "Registered Nurse", "Medical Assistant")),
                        new DepartmentTemplate("Diagnostics & Pharmacy", List.of("Lab Technician", "Radiographer", "Pharmacist")),
                        new DepartmentTemplate("Front Desk & Insurance", List.of("Clinic Manager", "Patient Coordinator", "Medical Insurance Billing Officer")),
                        new DepartmentTemplate("Finance & HR", List.of("Accountant", "HR & Admin Executive"))
                )
        ));

        register(new IndustryTemplate(
                "CUSTOM",
                "Other / Custom Industry",
                "Start with common leadership, HR and technology positions; add your own industry-specific positions.",
                List.of()
        ));
    }

    private IndustryTemplateCatalog() {}

    private static void register(IndustryTemplate template) {
        // Every industry gets common leadership/operational positions, including CUSTOM.
        Map<String, DepartmentTemplate> departments = new LinkedHashMap<>();
        for (DepartmentTemplate department : template.departments()) departments.put(department.name().toLowerCase(Locale.ENGLISH), department);
        java.util.Set<String> existingTitles = new java.util.HashSet<>();
        template.departments().forEach(department -> department.positions().forEach(name -> existingTitles.add(name.toLowerCase(Locale.ENGLISH))));
        for (DepartmentTemplate common : commonDepartments()) {
            String key = common.name().toLowerCase(Locale.ENGLISH);
            DepartmentTemplate existing = departments.get(key);
            java.util.LinkedHashSet<String> names = new java.util.LinkedHashSet<>();
            if (existing != null) names.addAll(existing.positions());
            for (String name : common.positions()) if (existingTitles.add(name.toLowerCase(Locale.ENGLISH))) names.add(name);
            if (!names.isEmpty()) departments.put(key, new DepartmentTemplate(existing == null ? common.name() : existing.name(), List.copyOf(names)));
        }
        TEMPLATES.put(template.code(), new IndustryTemplate(template.code(), template.label(), template.description(), List.copyOf(departments.values())));
    }

    public static List<DepartmentTemplate> commonDepartments() {
        return List.of(
                new DepartmentTemplate("Executive Management", List.of("Director", "CEO", "CTO", "COO", "CFO", "Managing Director", "Sr. Partner", "Partner", "General Manager")),
                new DepartmentTemplate("Human Resources", List.of("HR Manager", "HR Executive", "Client HR Manager")),
                new DepartmentTemplate("Technology", List.of("Developer", "Team Lead")));
    }

    public static List<IndustryTemplate> all() {
        return List.copyOf(TEMPLATES.values());
    }

    public static String normalizeCode(String raw) {
        if (raw == null || raw.isBlank()) return "GENERAL";
        String key = raw.trim().toUpperCase(Locale.ENGLISH).replaceAll("[^A-Z0-9]+", "_");
        return TEMPLATES.containsKey(key) ? key : "GENERAL";
    }

    /**
     * Preserves built-in industry codes (e.g. "IT_TECHNOLOGY") AND custom user-entered industry names
     * (e.g. "Education & Training"), trimmed to 80 characters.
     */
    public static String resolveStoredIndustry(String raw) {
        if (raw == null || raw.isBlank()) return "GENERAL";
        String trimmed = raw.trim().replaceAll("\\s+", " ");
        String upperKey = trimmed.toUpperCase(Locale.ENGLISH).replaceAll("[^A-Z0-9]+", "_");
        if (TEMPLATES.containsKey(upperKey)) return upperKey;
        for (IndustryTemplate tpl : TEMPLATES.values()) {
            if (tpl.label().equalsIgnoreCase(trimmed)) return tpl.code();
        }
        return trimmed.length() > 80 ? trimmed.substring(0, 80) : trimmed;
    }

    public static boolean isBuiltInCode(String value) {
        if (value == null || value.isBlank()) return false;
        return TEMPLATES.containsKey(value.trim().toUpperCase(Locale.ENGLISH));
    }

    public static IndustryTemplate find(String code) {
        return TEMPLATES.getOrDefault(normalizeCode(code), TEMPLATES.get("GENERAL"));
    }

    public static String labelFor(String code) {
        if (code == null || code.isBlank()) return "General Business";
        IndustryTemplate tpl = TEMPLATES.get(code.trim().toUpperCase(Locale.ENGLISH));
        return tpl != null ? tpl.label() : code.trim();
    }
}
