import React,{useState} from 'react'
import {createRoot} from 'react-dom/client'
import {MemoryRouter} from 'react-router-dom'
import {JobDescriptionEditor,JDView} from '../../src/features/performance/SmartPerformanceLibrary'
import '../../src/index.css'
const core={purpose:'Existing purpose',reportingTo:'HR Director',responsibleFor:'Existing ownership',responsibilities:'Existing duties'}
const complete={...core,reportingManagerId:30,qualifications:'Existing education',experience:'Existing experience',skills:'Existing skills',workConditions:'Existing conditions',successMeasures:'Existing outcomes'}
function App(){
 const mode=new URLSearchParams(location.search).get('mode'),[saved,setSaved]=useState(null)
 return <MemoryRouter><main className="mx-auto max-w-3xl p-6"><h1>Upload and publish JD diagnostic</h1><JobDescriptionEditor roleId="position-9" fields={mode==='uploaded'?{documentText:'Previously imported complete JD'}:mode==='all'?complete:mode==='hiddenblank'?{...complete,responsibleFor:'',workConditions:'',successMeasures:''}:mode==='noownership'?{...complete,responsibleFor:''}:mode==='core'?core:{}} onSave={(fields,publish)=>setSaved({fields,publish})}/><pre data-testid="saved" className="whitespace-pre-wrap break-all">{saved?JSON.stringify(saved):''}</pre>{saved?.publish&&<div data-testid="published"><JDView version={{version:1,fields:saved.fields}} title="HR Manager"/></div>}</main></MemoryRouter>
}
createRoot(document.getElementById('root')).render(<App/>);
