import React from 'react'
import {createRoot} from 'react-dom/client'
import {Provider} from 'react-redux'
import {configureStore} from '@reduxjs/toolkit'
import {MemoryRouter} from 'react-router-dom'
import {Toaster} from 'react-hot-toast'
import AttendanceReportSchedulesPage from '../../src/features/attendance/AttendanceReportSchedulesPage'
import '../../src/index.css'
const store=configureStore({reducer:{auth:(state={user:{id:87,companyId:7},roles:['SUPER_ADMIN'],isAuthenticated:true,selectedCompanyId:7},action)=>action.type==='QA_COMPANY'?{...state,selectedCompanyId:action.payload}:state}})
localStorage.setItem('selectedCompanyId','7')
window.qaCompany=id=>{localStorage.setItem('selectedCompanyId',String(id));store.dispatch({type:'QA_COMPANY',payload:id})}
createRoot(document.getElementById('root')).render(<Provider store={store}><MemoryRouter><Toaster/><div className="min-h-screen bg-slate-50 p-4 sm:p-8"><AttendanceReportSchedulesPage/></div></MemoryRouter></Provider>)
