ALTER TABLE IF EXISTS employee_documents
    ADD COLUMN IF NOT EXISTS document_type VARCHAR(60);
