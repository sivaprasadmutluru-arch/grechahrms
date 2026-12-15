import test from 'node:test'
import assert from 'node:assert/strict'
import { roleDisplayName } from '../src/features/roles/roleIdentity.js'
test('Shows names rather than phone-number logins, without changing login IDs', () => {
  const person = {firstName:'Arushi',lastName:'Jain',username:'971500000000'}
  assert.equal(roleDisplayName(person),'Arushi Jain')
  assert.equal(person.username,'971500000000')
  assert.equal(roleDisplayName({firstName:'Arun'}),'Arun')
  assert.equal(roleDisplayName({lastName:'Jain'}),'Jain')
})
test('Safe fallback for missing names and numeric logins', () => {
  assert.equal(roleDisplayName({username:'+971 (50) 000-0000',email:'test@example.com'}),'test@example.com')
  assert.equal(roleDisplayName({username:'pradeep'}),'pradeep')
  assert.equal(roleDisplayName({username:'971500000000',userId:87}),'User #87')
  assert.equal(roleDisplayName({fullName:'Example Employee'}),'Example Employee')
})
