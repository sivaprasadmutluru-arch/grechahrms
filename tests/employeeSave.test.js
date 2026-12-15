import test from 'node:test'
import assert from 'node:assert/strict'
import {saveEmployeeWithPassword,showEmployeeNotice} from '../src/features/employees/employeeSave.js'
test('Profile save is followed by the correct linked login reset before success',async()=>{
 const steps=[]
 const saved=await saveEmployeeWithPassword({saveProfile:async()=>{steps.push('profile');return {id:8,userId:41}},resetPassword:async(id,password)=>{assert.equal(id,41);assert.equal(password,'Test-only-secret');steps.push('password')},password:'Test-only-secret'})
 showEmployeeNotice(()=>{throw new Error('Notification failed')},'Saved')
 assert.equal(saved.id,8);assert.deepEqual(steps,['profile','password'])
})
test('Password reset failure cannot be reported as a successful password change',async()=>{
 await assert.rejects(saveEmployeeWithPassword({saveProfile:async()=>({id:8,userId:41}),resetPassword:async()=>{throw 'Permission denied'},password:'Test-only-secret'}),/Employee details saved, but the login password was not changed\. Permission denied/)
})
test('Failed profile save never resets the password',async()=>{
 let resets=0
 await assert.rejects(saveEmployeeWithPassword({saveProfile:async()=>{throw new Error('Invalid profile')},resetPassword:async()=>resets++,password:'Test-only-secret'}),/Invalid profile/)
 assert.equal(resets,0)
})
test('Optional password and fallback linked account are handled explicitly',async()=>{
 let resets=0
 await saveEmployeeWithPassword({saveProfile:async()=>({id:8}),resetPassword:async()=>resets++})
 assert.equal(resets,0)
 await saveEmployeeWithPassword({saveProfile:async()=>({id:8}),existingEmployee:{userId:41},password:'Test-only-secret',resetPassword:async id=>{assert.equal(id,41);resets++}})
 assert.equal(resets,1)
 await assert.rejects(saveEmployeeWithPassword({saveProfile:async()=>({id:8}),password:'Test-only-secret',resetPassword:async()=>resets++}),/No linked login account/)
 assert.equal(resets,1)
})
