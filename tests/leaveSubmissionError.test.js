import test from 'node:test'
import assert from 'node:assert/strict'
import {leaveSubmissionError} from '../src/features/leave/leaveSubmissionError.js'
test('Preserves actual server rejection messages and field-validation details',()=>{
 assert.equal(leaveSubmissionError('Insufficient balance'),'Insufficient balance')
 assert.equal(leaveSubmissionError({response:{data:{message:'Selected date is not a working day'}}}),'Selected date is not a working day')
 assert.equal(leaveSubmissionError({response:{data:{detail:'Request overlaps existing leave'}}}),'Request overlaps existing leave')
 assert.equal(leaveSubmissionError({response:{data:{errors:{startDate:'Select a start date',endDate:'End must follow start'}}}}),'Select a start date End must follow start')
})
test('Missing or empty responses receive a usable fallback',()=>{
 assert.equal(leaveSubmissionError(null),'Could not submit leave. Please try again.')
 assert.equal(leaveSubmissionError({response:{data:{}}},'Failed to create leave request'),'Failed to create leave request')
})
