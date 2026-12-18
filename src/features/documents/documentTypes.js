export const UAE_DOCUMENT_TYPES = [
  { value: 'PASSPORT', label: 'Passport', requiredUae: true },
  { value: 'RESIDENCE_VISA', label: 'Residence Visa', requiredUae: true },
  { value: 'EMIRATES_ID', label: 'Emirates ID (EID)', requiredUae: true },
  { value: 'LABOUR_CARD', label: 'Labour Card / Work Permit', requiredUae: true },
  { value: 'OFFER_LETTER', label: 'Offer Letter', requiredUae: true },
  { value: 'EMPLOYMENT_CONTRACT', label: 'MOHRE / Employment Contract', requiredUae: true },
  { value: 'HEALTH_INSURANCE', label: 'Health Insurance Card', requiredUae: true },
  { value: 'EDUCATIONAL_CERTIFICATE', label: 'Educational Certificate (Attested)', requiredUae: false },
  { value: 'EXPERIENCE_CERTIFICATE', label: 'Experience Certificate', requiredUae: false },
  { value: 'DRIVING_LICENSE', label: 'UAE Driving License', requiredUae: false },
  { value: 'BANK_DETAILS', label: 'Bank Account / IBAN Letter', requiredUae: false },
  { value: 'PHOTO', label: 'Passport-Size Photo', requiredUae: false },
  { value: 'NOC', label: 'No Objection Certificate (NOC)', requiredUae: false },
  { value: 'OTHER', label: 'Other Document', requiredUae: false },
]

export const REQUIRED_UAE_DOC_TYPES = UAE_DOCUMENT_TYPES.filter(d => d.requiredUae)

export function documentTypeLabel(type, title) {
  if (type) {
    const found = UAE_DOCUMENT_TYPES.find(d => d.value === type)
    if (found) return found.label
  }
  const lower = String(title || '').toLowerCase()
  if (lower.includes('emirates') || lower.includes('eid')) return 'Emirates ID (EID)'
  if (lower.includes('passport')) return 'Passport'
  if (lower.includes('visa') || lower.includes('residence')) return 'Residence Visa'
  if (lower.includes('labour') || lower.includes('labor') || lower.includes('work permit')) return 'Labour Card / Work Permit'
  if (lower.includes('offer')) return 'Offer Letter'
  if (lower.includes('contract') || lower.includes('mohre')) return 'MOHRE / Employment Contract'
  if (lower.includes('insurance') || lower.includes('medical')) return 'Health Insurance Card'
  if (lower.includes('degree') || lower.includes('education')) return 'Educational Certificate (Attested)'
  if (lower.includes('experience')) return 'Experience Certificate'
  if (lower.includes('license') || lower.includes('licence') || lower.includes('driving')) return 'UAE Driving License'
  if (lower.includes('bank') || lower.includes('iban')) return 'Bank Account / IBAN Letter'
  if (lower.includes('photo')) return 'Passport-Size Photo'
  if (lower.includes('noc')) return 'No Objection Certificate (NOC)'
  return 'Other Document'
}

export function inferDocumentType(doc) {
  if (doc?.documentType) return doc.documentType
  const lower = String(doc?.title || '').toLowerCase()
  if (lower.includes('emirates') || lower.includes('eid')) return 'EMIRATES_ID'
  if (lower.includes('passport')) return 'PASSPORT'
  if (lower.includes('visa') || lower.includes('residence')) return 'RESIDENCE_VISA'
  if (lower.includes('labour') || lower.includes('labor') || lower.includes('work permit')) return 'LABOUR_CARD'
  if (lower.includes('offer')) return 'OFFER_LETTER'
  if (lower.includes('contract') || lower.includes('mohre')) return 'EMPLOYMENT_CONTRACT'
  if (lower.includes('insurance') || lower.includes('medical')) return 'HEALTH_INSURANCE'
  if (lower.includes('degree') || lower.includes('education')) return 'EDUCATIONAL_CERTIFICATE'
  if (lower.includes('experience')) return 'EXPERIENCE_CERTIFICATE'
  if (lower.includes('license') || lower.includes('licence') || lower.includes('driving')) return 'DRIVING_LICENSE'
  if (lower.includes('bank') || lower.includes('iban')) return 'BANK_DETAILS'
  if (lower.includes('photo')) return 'PHOTO'
  if (lower.includes('noc')) return 'NOC'
  return 'OTHER'
}
