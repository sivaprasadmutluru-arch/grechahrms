import test from 'node:test'
import assert from 'node:assert/strict'
import { historyRows, summarize, sourceLabel, locationLabel, duration, isMissingCheckout } from '../src/features/attendance/employeeAttendanceHistory.js'
test('History uses the same highest-id record rule as the existing calendar', () => {
  const data = { days: [{date:'2026-12-04',dayType:'present'}], records: [{id:2,attendanceDate:'2026-12-04'},{id:1,attendanceDate:'2026-12-04'}] }
  assert.equal(historyRows(data)[0].record.id,2)
})
test('Summary excludes future and pre-employment dates and keeps irregular separate', () => {
  const result = summarize([{date:'2020-01-01',dayType:'present',record:{checkIn:'09:00',workedHour:8}}, {dayType:'irregular'}, {dayType:'absent'}, {dayType:'future',workedHour:10}, {dayType:'not_employed',workedHour:10}, {dayType:'on_leave'}])
  assert.equal(result.present,1); assert.equal(result.irregular,1); assert.equal(result.absent,1); assert.equal(result.on_leave,1); assert.equal(result.hours,8); assert.equal(result.missing,1)
})
test('Unknown sources must not be mislabelled as manual punches', () => {
  assert.equal(sourceLabel(null,'09:00'),'Source not recorded')
  assert.equal(sourceLabel('auto_checkout','18:00'),'Automatic checkout')
  assert.equal(sourceLabel('web','09:00'),'Web'); assert.equal(sourceLabel('web',null),'No punch')
})
test('Location uses coordinates when reverse geocoding is unavailable and never invents GPS', () => {
  assert.match(locationLabel({checkIn:'09:00',checkInLatitude:0,checkInLongitude:0}),/0.00000, 0.00000/)
  assert.equal(locationLabel({checkIn:'09:00'}),'Not captured')
  assert.match(locationLabel({checkOut:'18:00',clockOutSource:'auto_checkout'},true),/automatic checkout/)
  assert.equal(locationLabel({}),'No punch recorded')
  assert.equal(locationLabel({checkIn:'09:00',checkInAddress:'Office'}),'Office')
})
test('Hours roll rounded minutes into the next hour', () => { assert.equal(duration(1.999),'2h 0m');assert.equal(duration(0),'0h 0m');assert.equal(duration(null),'—') })
test('Today’s open attendance is not labelled a missing checkout', () => {
  assert.equal(isMissingCheckout({date:'2026-12-05',record:{checkIn:'09:00'}},'2026-12-05'),false)
  assert.equal(isMissingCheckout({date:'2026-12-04',record:{checkIn:'09:00'}},'2026-12-05'),true)
  assert.equal(isMissingCheckout({date:'2026-12-04',dayType:'after_exit',record:{checkIn:'09:00'}},'2026-12-05'),false)
})
