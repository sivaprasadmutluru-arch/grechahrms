export function profilePhotoError(file) {
  if (!file || file.size === 0) return 'Choose a non-empty JPG or PNG image.'
  const validType = ['image/jpeg', 'image/png'].includes(file.type)
    || (!file.type && /\.(jpe?g|png)$/i.test(file.name || ''))
  if (!validType) return 'Choose a JPG or PNG image.'
  if (file.size > 5 * 1024 * 1024) return 'The photo must be 5 MB or smaller.'
  return ''
}

export function ownProfileConfig(companyId) {
  return companyId ? { headers: { 'X-Company-Id': String(companyId), 'X-Filter-Company-Id': String(companyId) } } : {}
}
