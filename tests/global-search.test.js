import test from 'node:test'
import assert from 'node:assert/strict'
import {employeeSearchResults,normalizeSearch,recentPages,searchPages} from '../src/utils/globalSearch.js'
const sections=[{title:'Workforce',items:[{label:'Attendance',children:[{label:'Attendance',to:'/attendance'},{label:'Regularisation',to:'/attendance/regularisation'}]},
 {label:'Leave',children:[{label:'Leave requests',to:'/leave'}]},{label:'Employees',to:'/employees'}]}]
test('Page search finds modules, child pages and common attendance spellings',()=>{
 assert.equal(searchPages(sections,'attandance')[0].to,'/attendance')
 assert.equal(searchPages(sections,'regularisation')[0].to,'/attendance/regularisation')
 assert.equal(searchPages(sections,'leave')[0].to,'/leave')
 assert.equal(searchPages(sections,'salary').length,0)
 assert.equal(normalizeSearch('  LEAVE   Requests '),'leave requests')
})

test('Exact child pages outrank broad groups and typo matches stay relevant',()=>{
 const pages=[...sections,{items:[{label:'Leave Balance',to:'/leave/balance'},{label:'Shift Schedules',to:'/shift-schedules'}]}]
 assert.equal(searchPages(pages,'leave balance')[0].to,'/leave/balance')
 assert.equal(searchPages(pages,'regularization')[0].to,'/attendance/regularisation')
 assert.equal(searchPages(pages,'attendnace')[0].to,'/attendance')
 assert.equal(searchPages(pages,'shfit')[0].to,'/shift-schedules')
 assert.equal(searchPages(pages,'regularisation').some(row=>row.to==='/attendance'),false)
 assert.deepEqual(searchPages(pages,'nonsense completely'),[])
})

test('Recent pages are deduplicated and revalidated against current visible navigation',()=>{
 assert.deepEqual(recentPages(sections,['/employees/99','/payroll/payslips','https://bad.test','/leave','/leave']).map(row=>row.to),['/leave'])
 assert.deepEqual(recentPages([],['/leave']),[])
 assert.deepEqual(recentPages(sections,{}),[])
 assert.equal(searchPages([{items:[{label:'Unsafe',to:'//bad.test'}]}],'').length,0)
})
test('Search only returns supplied permitted pages, deduplicated and bounded',()=>{
 assert.deepEqual(searchPages([],'employees'),[])
 assert.equal(searchPages([...sections,...sections],'attendance').length,2)
 assert.ok(searchPages([{items:Array.from({length:30},(_,i)=>({label:'Page '+i,to:'/page/'+i}))}],'').length<=7)
})
test('Employee results cannot navigate into another organisation or an injected route',()=>{
 const rows=[{id:1,companyId:7,name:'Amina',employeeCode:'E1',department:'HR'},
  {id:2,companyId:8,name:'Wrong company'},{id:'../roles',companyId:7},{id:-1,companyId:7}]
 assert.equal(employeeSearchResults(rows,7).length,1)
 assert.equal(employeeSearchResults(rows,7)[0].to,'/employees/1')
 assert.deepEqual(employeeSearchResults(rows,null),[])
 assert.deepEqual(employeeSearchResults({},7),[])
})
