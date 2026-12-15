import React from 'react'
import {createRoot} from 'react-dom/client'
import PerformanceKpis from '../../src/features/performance/SmartPerformanceKpis'
import '../../src/index.css'
const reviewOpen=new URLSearchParams(location.search).has('review')
const data={id:13,name:'Sample Employee',manager:'Sample Manager',currentCycle:true,managerEdit:true,editor:true,reviewOpen,nextUpdate:'2026-12-31',settings:{id:'2026-10-01',start:'2026-10-01',end:'2026-12-31',reviewDate:'2026-12-31',scale:[{value:1,label:'Developing',definition:'Below expectations'},{value:2,label:'Dependable',definition:'Meets expectations'},{value:3,label:'High impact',definition:'Exceeds expectations'}]},cycle:{status:'APPROVED',approved:{versions:[{version:1,items:[{id:'one',description:'Response time',target:'Within one business day'}]}]}}}
createRoot(document.getElementById('root')).render(<PerformanceKpis data={data} act={async()=>true} busy={false}/> )
