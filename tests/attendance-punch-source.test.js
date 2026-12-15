import test from 'node:test'
import assert from 'node:assert/strict'
import { attendancePunchSource } from '../src/features/attendance/attendancePunchSource.js'
test('Automatic checkout never overwrites the channel used to check in', () => {
  for (const channel of ['web','mobile','device','manual']) assert.equal(attendancePunchSource({clockInSource:channel,clockOutSource:'auto_checkout'}),channel)
  assert.equal(attendancePunchSource({clockOutSource:'auto_checkout'}),null)
})
test('Real check-in source is preferred; real checkout source is a fallback only', () => {
  assert.equal(attendancePunchSource({clockInSource:'web',clockOutSource:'mobile'}),'web')
  assert.equal(attendancePunchSource({clockOutSource:'mobile'}),'mobile')
  assert.equal(attendancePunchSource({}),null)
})
