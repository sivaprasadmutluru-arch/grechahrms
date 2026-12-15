import test from 'node:test'
import assert from 'node:assert/strict'
import { performanceNextAction } from '../src/features/performance/performanceGuidance.js'
const active = {cycle:{approved:{versions:[{items:[{id:'a'}]}]}}}
test('Missing targets need assignment, not a performance review', () => {
  assert.equal(performanceNextAction({}).action, 'Assign KPIs')
})
test('Progress and completion do not open formal reviews', () => {
  const data={...active,cycle:{...active.cycle,progress:[{status:'COMPLETED',progressPercent:100}]}}
  assert.match(performanceNextAction(data).action,/manager records the scheduled check-in/)
  assert.equal(performanceNextAction({...data,reviewOpen:true}).actor,'Reporting manager')
})
test('The next actor follows manager review, HR approval, employee acknowledgement', () => {
  for(const [status,actor] of [['DRAFT','Reporting manager'],['SUBMITTED','HR'],['RELEASED','Employee']]){
    assert.equal(performanceNextAction({...active,cycle:{...active.cycle,review:{status}}}).actor,actor)
  }
  assert.equal(performanceNextAction({...active,cycle:{...active.cycle,review:{status:'RELEASED',acknowledgement:{at:'2026-12-13'}}}}).actor,'No action required')
})
test('Draft targets and historical records have explicit guidance', () => {
  assert.match(performanceNextAction({...active,cycle:{...active.cycle,draft:{}}}).action,/KPI draft/)
  assert.equal(performanceNextAction({...active,currentCycle:false}).actor,'Historical record')
})
test('Employee view does not infer an undisclosed manager review state', () => {
  assert.equal(performanceNextAction({...active,own:true,reviewOpen:true}).actor,'Employee & reporting manager')
})
