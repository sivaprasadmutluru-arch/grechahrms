import test from 'node:test'
import assert from 'node:assert/strict'
import { shiftSummaryName } from '../src/utils/shiftSummary.js'
test('Saturday shows the assigned General Shift name without changing day-specific times', () => {
  const status = {assignedShiftName:'General Shift',shiftName:'Half Day Shift',shiftStartTime:'09:00:00',shiftEndTime:'13:00:00'}
  assert.equal(shiftSummaryName(status),'General Shift')
  assert.equal(status.shiftEndTime,'13:00:00')
})
test('Existing APIs can use the actual assigned name from work information', () => {
  assert.equal(shiftSummaryName({shiftName:'Half Day Shift'},'General Shift'),'General Shift')
})
test('Never hardcodes General Shift for employees assigned another schedule', () => {
  assert.equal(shiftSummaryName({assignedShiftName:'Night Shift',shiftName:'Short night'}),'Night Shift')
  assert.equal(shiftSummaryName({assignedShiftName:'Half Day Shift'}),'Half Day Shift')
  assert.equal(shiftSummaryName({shiftName:'Afternoon Shift'}),'Afternoon Shift')
})
test('Missing assignments remain unassigned and blank names are ignored', () => {
  assert.equal(shiftSummaryName(null),'')
  assert.equal(shiftSummaryName({assignedShiftName:'   ',shiftName:'Night Shift'}),'Night Shift')
})
