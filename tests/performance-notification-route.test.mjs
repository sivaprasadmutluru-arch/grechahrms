import test from 'node:test'
import assert from 'node:assert/strict'
import {performanceNotificationTarget} from '../src/features/notifications/performanceNotificationRoute.js'
const base={relatedEntity:'SMART_PERFORMANCE',relatedId:101,companyId:12}
test('legacy KPI approval opens the dedicated Approvals inbox and selects the employee',()=>{
 assert.deepEqual(performanceNotificationTarget({...base,title:'KPIs ready for approval'}),{path:'/performance/approvals?employee=101',companyId:12})
})
test('KPI changes and approved notifications open KPI-only view',()=>{
 for(const title of ['KPI changes requested','KPIs approved','KPI targets updated','KPI progress update due'])
  assert.equal(performanceNotificationTarget({...base,title}).path,'/performance/employees/101?section=kpis&tab=kpis')
})
test('JD notices retain the JD destination',()=>{
 for(const title of ['Job description published','Job description assigned'])
  assert.equal(performanceNotificationTarget({...base,title}).path,'/performance/employees/101?tab=jd')
})
test('formal reviews open the formal review section',()=>{
 assert.equal(performanceNotificationTarget({...base,title:'Performance review ready for HR'}).path,'/performance/employees/101?section=kpis&tab=kpis&review=1')
})
test('explicit future approval entity types are supported',()=>{
 assert.equal(performanceNotificationTarget({...base,relatedEntity:'SMART_PERFORMANCE_KPI_APPROVAL',title:''}).path,'/performance/approvals?employee=101')
})
test('missing or unsafe employee IDs fall back to KPIs list, never undefined or injected paths',()=>{
 for(const relatedId of [null,'../../leave','101?tab=jd',0,-1,'NaN'])assert.equal(performanceNotificationTarget({...base,relatedId}).path,'/performance/reviews')
})
test('alternative IDs and nested company IDs are normalized',()=>{
 assert.equal(performanceNotificationTarget({...base,relatedEntityId:'',relatedId:'101',companyId:null,company:{id:'12'}}).companyId,12)
})
test('other modules are not intercepted',()=>{assert.equal(performanceNotificationTarget({relatedEntity:'LEAVE_REQUEST',relatedId:12}),null)})
