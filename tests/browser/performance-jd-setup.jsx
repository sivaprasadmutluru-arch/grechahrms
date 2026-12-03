import React from 'react'
import {createRoot} from 'react-dom/client'
import {MemoryRouter,Route,Routes} from 'react-router-dom'
import {PerformanceCreateJd,PerformanceLibrary} from '../../src/features/performance/SmartPerformanceLibrary'
import '../../src/index.css'
const query=new URLSearchParams(location.search)
const entry=query.has('library')?'/performance/library':'/performance/library/create'+(query.has('edit')?'?position=position-9':'')
createRoot(document.getElementById('root')).render(<MemoryRouter initialEntries={[entry]}><Routes><Route path="/performance/library/create" element={<PerformanceCreateJd/>}/><Route path="/performance/library" element={<PerformanceLibrary/>}/></Routes></MemoryRouter>);
