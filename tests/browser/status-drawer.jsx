import React from 'react'
import { createRoot } from 'react-dom/client'
import { SettingsForm } from '../../src/features/performance/SmartPerformanceLibrary'
import { Toaster } from 'react-hot-toast'
import '../../src/index.css'
const data={revision:1,settings:{id:'test',start:'2026-10-01',end:'2026-12-31',reviewDate:'2026-12-31',monitoring:'MONTHLY',frequency:'QUARTERLY',scale:[{value:1,label:'Developing',definition:'Requires support'},{value:2,label:'Dependable',definition:'Meets expectations'},{value:3,label:'High Impact',definition:'Exceeds expectations'}]}}
createRoot(document.getElementById('root')).render(<><Toaster/><SettingsForm data={data} onSuccess={value=>{window.qaSaved=value}}/></>)
