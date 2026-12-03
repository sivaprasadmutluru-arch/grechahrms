import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const source = name => readFileSync(new URL(`../src/features/performance/${name}`,import.meta.url),'utf8')

test('Employee JD actions use plain wording while retaining the existing API contract',()=>{
 const text=source('SmartPerformanceRecord.jsx')
 for(const wording of ['Current JD','Edit JD','Save draft','Apply changes','Discard changes','Previous JDs','Draft — not applied','Share with employee'])
  assert.ok(text.includes(wording),wording)
 for(const wording of ['Draft revision saved','Publish revision v','Assigned version','Review JD revision','Discard JD revision?'])
  assert.equal(text.includes(wording),false,wording)
 assert.ok(text.includes("act('jd-discard'"))
 assert.ok(text.includes("act('jd-publish'"))
 assert.ok(text.includes('revision: data.revision'))
 assert.ok(text.includes('Apply changes to this employee’s JD?'))
})

test('Saving employee copies never claims the JD was already shared',()=>{
 const text=source('PerformanceJdWorkspace.jsx')
 assert.ok(text.includes('Saved — not shared yet.'))
 assert.ok(text.includes('They will not see these changes until'))
 assert.ok(text.includes('No email will be sent.'))
 assert.ok(text.includes('preserveProfile:true'))
 assert.ok(text.includes('masterVersion:version.version'))
 assert.equal(text.includes('Assign draft to'),false)
})

test('JD editor distinguishes saving work from making the library JD available',()=>{
 const text=source('SmartPerformanceLibrary.jsx')
 assert.ok(text.includes("publishLabel = 'Make available', draftLabel = 'Save draft'"))
 assert.ok(text.includes('The current JD stays unchanged until you apply your changes.'))
 assert.ok(text.includes('Create master JD'))
})
