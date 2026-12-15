export function roleDisplayName(person = {}) {
  const name = [person.firstName, person.lastName].filter(Boolean).join(' ').trim()
  if (name) return name
  if (person.fullName?.trim()) return person.fullName.trim()
  const username = String(person.username || '').trim()
  if (username && !/^[+\d\s().-]+$/.test(username)) return username
  return person.email || `User #${person.userId || person.id || 'unknown'}`
}
