import test from 'node:test'
import assert from 'node:assert/strict'
import {validKpiSchedule} from '../src/features/performance/performance-workspace.js'
const period={start:'2026-10-01',end:'2026-12-31'}
test('KPI schedule defaults legacy records to cycle boundaries',()=>{
 assert.equal(validKpiSchedule([{}],period),true)
 assert.equal(validKpiSchedule([{startDate:'2026-11-01',deadline:'2026-11-30'}],period),true)
})
test('KPI schedule rejects reversed, malformed and outside-cycle dates',()=>{
 for(const item of [{startDate:'2026-12-02',deadline:'2026-12-01'},{startDate:'2026-02-30'},
  {startDate:'2026-11-31'},{deadline:'2027-01-01'},{startDate:'2026-09-30'}])
  assert.equal(validKpiSchedule([item],period),false)
})
test('Deadline extensions require a nonblank reason, reductions do not',()=>{
 const approved=[{id:'one',deadline:'2026-11-20'}]
 assert.equal(validKpiSchedule([{id:'one',deadline:'2026-11-30'}],period,approved),false)
 assert.equal(validKpiSchedule([{id:'one',deadline:'2026-11-30',extensionReason:'   '}],period,approved),false)
 assert.equal(validKpiSchedule([{id:'one',deadline:'2026-11-30',extensionReason:'Client rescheduled delivery'}],period,approved),true)
 assert.equal(validKpiSchedule([{id:'one',deadline:'2026-11-15'}],period,approved),true)
})
