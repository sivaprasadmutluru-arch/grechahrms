export function leaveSubmissionError(error, fallback = 'Could not submit leave. Please try again.') {
  if (typeof error === 'string' && error.trim()) return error
  const body = error?.response?.data || error
  if (body?.message) return body.message
  if (body?.detail) return body.detail
  if (body?.errors && typeof body.errors === 'object') {
    const fields = Object.values(body.errors).flat().filter(value => typeof value === 'string' && value)
    if (fields.length) return fields.join(' ')
  }
  return fallback
}
