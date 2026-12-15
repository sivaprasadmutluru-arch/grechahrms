import test from 'node:test'
import assert from 'node:assert/strict'
import { profilePhotoError, ownProfileConfig } from '../src/utils/profilePhoto.js'
test('Profile photo accepts JPG/PNG up to 5MB and rejects unsafe or empty files', () => {
  for (const type of ['image/jpeg','image/png']) assert.equal(profilePhotoError({size:1024,type}), '')
  assert.equal(profilePhotoError({size:5*1024*1024,type:'image/png'}), '')
  assert.ok(profilePhotoError({size:5*1024*1024+1,type:'image/png'}))
  assert.ok(profilePhotoError({size:0,type:'image/png'}))
  assert.ok(profilePhotoError({size:10,type:'image/svg+xml'}))
  assert.equal(profilePhotoError({size:10,type:'',name:'photo.JPG'}), '')
})
test('Own-profile uploads pin both company headers without changing selected client context', () => {
  assert.deepEqual(ownProfileConfig(7), {headers:{'X-Company-Id':'7','X-Filter-Company-Id':'7'}})
  assert.deepEqual(ownProfileConfig(null), {})
})
