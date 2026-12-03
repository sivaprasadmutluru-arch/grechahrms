import React from 'react'
import {createRoot} from 'react-dom/client'
import {Provider} from 'react-redux'
import {configureStore} from '@reduxjs/toolkit'
import {MemoryRouter,Routes,Route,useLocation} from 'react-router-dom'
import {Toaster} from 'react-hot-toast'
import auth from '../../src/features/auth/authSlice'
import notifications from '../../src/features/notifications/notificationsSlice'
import platform from '../../src/features/platform/platformSlice'
import NotificationsPage from '../../src/features/notifications/NotificationsPage'
import SmartPerformancePage from '../../src/features/performance/SmartPerformancePage'
import '../../src/index.css'
localStorage.setItem('selectedCompanyId','7');localStorage.removeItem('enterpriseBranchFilter')
const store=configureStore({reducer:{auth,notifications,platform},preloadedState:{auth:{user:{id:87,companyId:7},roles:['SUPER_ADMIN'],isAuthenticated:true,selectedCompanyId:7,enterpriseBranchFilter:null}}})
window.qaState=()=>store.getState()
function CurrentRoute(){const location=useLocation();return <output data-testid="route">{location.pathname+location.search}</output>}
createRoot(document.getElementById('root')).render(<Provider store={store}><MemoryRouter initialEntries={['/notifications']}><Toaster/><div className="min-h-screen bg-slate-50 p-6"><CurrentRoute/><Routes><Route path="/notifications" element={<NotificationsPage/>}/><Route path="/performance/approvals" element={<SmartPerformancePage screen="approvals"/>}/><Route path="/performance/employees/:employeeId" element={<SmartPerformancePage screen="record"/>}/></Routes></div></MemoryRouter></Provider>)
