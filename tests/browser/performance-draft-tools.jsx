import React,{useState} from 'react'
import {createRoot} from 'react-dom/client'
import {DraftTools} from '../../src/features/performance/SmartPerformanceLibrary'
import '../../src/index.css'
function App(){
 const [source,setSource]=useState(''),[fields,setFields]=useState({purpose:'Existing confirmed purpose',reportingTo:'Assigned manager'})
 return <main className="mx-auto max-w-3xl p-6"><h1>JD draft tools test</h1><DraftTools employeeId={15} sourceText={source} currentFields={fields} onGenerate={setFields} onUpload={setSource}/><p data-testid="source">{source}</p><p data-testid="purpose">{fields.purpose}</p></main>
}
createRoot(document.getElementById('root')).render(<App/>);
