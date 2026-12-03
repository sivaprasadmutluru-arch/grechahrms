import test from 'node:test'
import assert from 'node:assert/strict'
import {nextPerformanceAction,needsPerformanceAttention,versionDifference,performanceLink,performancePeople,performanceTabs,performanceMasterRoles} from '../src/features/performance/performance-workspace.js'

test('Role previews narrow records and never infer permission from editor alone',()=>{
 const rows=[{id:1,own:true},{id:2,managerEdit:true},{id:3,editor:true}]
 assert.deepEqual(performancePeople(rows,'HR'),rows)
 assert.deepEqual(performancePeople(rows,'Employee'),[rows[0]])
 assert.deepEqual(performancePeople(rows,'Manager'),[rows[1]])
 assert.deepEqual(performancePeople(rows,'Invalid'),[])
 assert.deepEqual(performancePeople([{employeeId:9},{employeeId:10}],'Employee',9),[{employeeId:9}])
 assert.deepEqual(performancePeople(undefined,'Manager'),[])
})
test('Preview navigation never exposes admin tabs and preserves normal signed-in role navigation',()=>{
 const names=view=>performanceTabs(view,true,true).map(([name])=>name)
 assert.deepEqual(names('Employee'),['Overview','JD library','KPIs'])
 assert.deepEqual(names('Manager'),['Overview','JD library','KPIs','Approvals'])
 assert.ok(names('HR').includes('Assignments'));assert.ok(names('HR').includes('Settings'))
 assert.equal(performanceTabs('HR',true,false).some(([name])=>name==='Settings'),false)
 assert.deepEqual(performanceTabs('HR',false,false),[])
})
test('Next action distinguishes missing JD, draft, acknowledgement, approval and overdue progress',()=>{
 assert.equal(nextPerformanceAction({jdStatus:'NOT_ASSIGNED'},'2026-11-28').tab,'jd')
 assert.equal(nextPerformanceAction({jdStatus:'PUBLISHED',jdHasDraft:true},'2026-11-28').label,'Waiting for employee confirmation')
 assert.equal(nextPerformanceAction({jdStatus:'PUBLISHED'},'2026-11-28').label,'Waiting for employee confirmation')
 assert.equal(nextPerformanceAction({jdStatus:'ACKNOWLEDGED',kpiStatus:'SUBMITTED'},'2026-11-28').label,'KPI approval pending')
 assert.equal(nextPerformanceAction({jdStatus:'ACKNOWLEDGED',kpiStatus:'APPROVED',overdue:true},'2026-11-28').tone,'rose')
})

test('Saved revisions never imply the active JD is unpublished or hide required KPI work',()=>{
 const active={jdStatus:'ACKNOWLEDGED',jdHasDraft:true,kpiStatus:'APPROVED'}
 assert.equal(nextPerformanceAction(active,'2026-12-01').label,'Review saved JD changes')
 assert.equal(Boolean(needsPerformanceAttention(active)),false)
 assert.equal(nextPerformanceAction({...active,kpiStatus:'SUBMITTED'},'2026-12-01').label,'KPI approval pending')
 assert.equal(nextPerformanceAction({...active,overdue:true},'2026-12-01').label,'Update overdue progress')
 assert.equal(nextPerformanceAction({jdStatus:'DRAFT'},'2026-12-01').label,'Continue creating JD')
 assert.equal(nextPerformanceAction({jdStatus:'PUBLISHED',own:true},'2026-12-01').label,'Confirm you have read your JD')
 assert.equal(Boolean(needsPerformanceAttention({jdStatus:'DRAFT'})),true)
})
test('Version comparisons include removed and modified content without changing snapshots',()=>{
 const old={purpose:'Previous purpose',skills:'Confirmed skill'},current={purpose:'New purpose',skills:''}
 assert.deepEqual(versionDifference(current,old),['purpose','skills']);assert.equal(old.purpose,'Previous purpose')
 assert.ok(versionDifference({purpose:'Structured replacement'},{documentText:'Original uploaded document'}).includes('documentText'))
})
test('Workspace links retain read-only preview and safely encode position names',()=>{
 assert.equal(performanceLink('/performance/library/view','Manager',{position:'position-9',version:2}),'/performance/library/view?position=position-9&version=2&viewAs=Manager')
})

test('Actual manager default HR view never exposes master drafts or private metadata',()=>{
 const role={id:'position-1',document:{draft:{purpose:'HR confidential'},versions:[{version:1,fields:{purpose:'Published'}}],futureMetadata:'private'}}
 const visible=performanceMasterRoles([role],false,'HR')[0]
 assert.deepEqual(visible.document,{versions:role.document.versions})
 assert.ok(role.document.draft)
 assert.deepEqual(performanceMasterRoles([{id:'position-2',document:{draft:{purpose:'Private draft only'}}}],false,'HR')[0].document,{versions:[]})
})

test('Only authorised HR in HR view receives drafts; previews remain published-only and scoped',()=>{
 const roles=[{id:'position-1',document:{draft:{purpose:'HR private'},versions:[{version:1}]}},{id:'position-2',document:{versions:[{version:1}]}}]
 assert.equal(performanceMasterRoles(roles,true,'HR')[0],roles[0])
 assert.deepEqual(performanceMasterRoles(roles,true,'Manager',['position-1']).map(r=>r.id),['position-1'])
 assert.equal(performanceMasterRoles(roles,true,'Employee',['position-1'])[0].document.draft,undefined)
 assert.deepEqual(performanceMasterRoles(undefined,false),[])
})
