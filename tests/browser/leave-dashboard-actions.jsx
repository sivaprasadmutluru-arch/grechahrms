import React,{useState} from 'react'
import {createRoot} from 'react-dom/client'
import {MemoryRouter} from 'react-router-dom'
import LeaveDashboardRequests from '../../src/features/leave/LeaveDashboardRequests'
import '../../src/index.css'
localStorage.setItem('roles','["PLATFORM_SUPER_ADMIN"]');localStorage.setItem('selectedCompanyId','7')
window.qaChanges=0
function App(){const [company,setCompany]=useState(7);window.qaCompany=id=>{localStorage.setItem('selectedCompanyId',String(id));setCompany(id)};return <main className="min-h-screen bg-gray-50 p-4"><LeaveDashboardRequests key={company} companyId={company} onChanged={()=>window.qaChanges++}/></main>}
createRoot(document.getElementById('root')).render(<MemoryRouter><App/></MemoryRouter>)
