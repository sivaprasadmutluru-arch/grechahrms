import test from 'node:test'
import assert from 'node:assert/strict'
import {leaveDashboardActions,leaveRequestActions} from '../src/features/leave/leaveRequestActions.js'
test('Dashboard review actions require a pending request and explicit server permission',()=>{
 assert.deepEqual(leaveDashboardActions({status:'REQUESTED',canReview:true}),['approve','reject','details'])
 for(const canReview of [false,undefined,null,'true',1])assert.deepEqual(leaveDashboardActions({status:'REQUESTED',canReview}),['details'])
 for(const status of ['APPROVED','REJECTED','CANCELLED','UNKNOWN'])assert.deepEqual(leaveDashboardActions({status,canReview:true}),['details'])
})
test('Dashboard never exposes edit, cancel or delete; full request page keeps its menu',()=>{
 assert.deepEqual(leaveDashboardActions({status:'CANCELLED',canReview:true}),['details'])
 assert.ok(leaveRequestActions({status:'CANCELLED'},true).includes('delete'))
 assert.ok(leaveRequestActions({status:'REQUESTED',canReview:true},false).includes('edit'))
})
