import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {performanceReviewState,performanceReviewLabels,kpiTargetLabels} from '../src/features/performance/performance-workspace.js'
const settings={reviewDate:'2026-12-31'}
const approved={reviewStatus:'NOT_STARTED',kpiStatus:'APPROVED'}
test('Agreeing targets does not start or approve a performance review',()=>{
 assert.equal(performanceReviewState(approved,settings,'2026-12-02'),'SCHEDULED')
 assert.equal(performanceReviewState(approved,settings,'2026-12-31'),'READY')
 assert.equal(performanceReviewState(approved,settings,'2027-01-01'),'READY')
 assert.equal(performanceReviewLabels.READY,'Ready for review')
 assert.equal(kpiTargetLabels.APPROVED,'Targets agreed')
 assert.equal(kpiTargetLabels.ACKNOWLEDGED,'Targets agreed')
 assert.equal(performanceReviewLabels.RELEASED,'Review approved')
 assert.equal(performanceReviewLabels.SUBMITTED,'Awaiting HR approval')
})
test('Review date, target agreement and pending target changes remain prerequisites',()=>{
 assert.equal(performanceReviewState({...approved,reviewDue:'2027-01-15'},settings,'2026-12-31'),'SCHEDULED')
 assert.equal(performanceReviewState(approved,{},'2026-12-31'),'UNSCHEDULED')
 assert.equal(performanceReviewState({...approved,kpiStatus:'DRAFT'},settings,'2026-12-31'),'NOT_READY')
 assert.equal(performanceReviewState({...approved,kpiChangesPending:true},settings,'2026-12-31'),'KPI_CHANGES_PENDING')
})
test('Existing reviews and employee privacy states remain authoritative',()=>{
 for(const state of ['DRAFT','SUBMITTED','RELEASED','NOT_RELEASED'])
  assert.equal(performanceReviewState({...approved,reviewStatus:state},settings,'2026-12-02'),state)
})
test('Comments and formal review remain separate with reporting-manager controls',()=>{
 const text=readFileSync(new URL('../src/features/performance/SmartPerformanceKpis.jsx',import.meta.url),'utf8')
 assert.ok(text.includes('Progress & comments'))
 assert.ok(text.includes('Start performance review'))
 assert.ok(text.includes('Progress comments are added by the reporting manager'))
 assert.ok(text.includes('data.managerEdit && data.reviewOpen && !cycle.draft'))
 assert.ok(text.includes('Boolean(review?.status ||'))
 assert.equal(text.includes('Boolean(review ||'),false)
})
