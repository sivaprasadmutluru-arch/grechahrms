import React from 'react'
import {createRoot} from 'react-dom/client'
import {Provider} from 'react-redux'
import {configureStore} from '@reduxjs/toolkit'
import {MemoryRouter} from 'react-router-dom'
import {toast} from 'react-hot-toast'
import auth from '../../src/features/auth/authSlice'
import leave from '../../src/features/leave/leaveSlice'
import employees from '../../src/features/employees/employeesSlice'
import LeavePage from '../../src/features/leave/LeavePage'
import '../../src/index.css'
localStorage.setItem('selectedCompanyId','12');localStorage.setItem('roles','["EMPLOYEE"]')
const store=configureStore({reducer:{auth,leave,employees},preloadedState:{auth:{user:{id:41,userId:41,companyId:12,employeeId:8},roles:['EMPLOYEE'],selectedCompanyId:'12',isAuthenticated:true}}})
window.qaBreakLeaveToast=()=>{toast.success=()=>{throw new Error('Simulated notification failure')}}
createRoot(document.getElementById('root')).render(<Provider store={store}><MemoryRouter><main className="p-5"><LeavePage/></main></MemoryRouter></Provider>)
