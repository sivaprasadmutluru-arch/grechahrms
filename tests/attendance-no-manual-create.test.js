import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const source = readFileSync(new URL('../src/features/attendance/AttendancePage.jsx', import.meta.url), 'utf8')
test('Attendance page offers neither global nor absent-row manual record creation', () => {
  assert.doesNotMatch(source, /\+ Record|Record Attendance|dispatch\(create\(payload\)\)/)
  assert.match(source, /if \(!editTarget\?\.id\) return/)
  assert.match(source, /modalOpen && Boolean\(editTarget\?\.id\)/)
})
test('Regularisation workflow remains available for attendance corrections', () => {
  assert.match(source, /Request Regularisation/)
  assert.match(source, /submitRequest\(payload\)/)
})
