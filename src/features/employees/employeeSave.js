// Keep persistence separate from notifications: a toast must never interrupt a
// requested password reset or turn a completed save into an apparent failure.
export async function saveEmployeeWithPassword({ saveProfile, resetPassword, password, existingEmployee }) {
  const saved = await saveProfile()
  if (password) {
    try {
      const userId = saved?.userId || existingEmployee?.userId
      if (!userId) throw new Error('No linked login account was found for this employee.')
      await resetPassword(userId, password)
    } catch (failure) {
      const detail = typeof failure === 'string' ? failure : failure?.message || 'Please try again.'
      throw new Error(`Employee details saved, but the login password was not changed. ${detail}`)
    }
  }
  return saved
}

export function showEmployeeNotice(notify, message) {
  try { notify(message) } catch { /* Notification rendering must not affect the saved result. */ }
}
