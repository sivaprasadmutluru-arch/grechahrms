import React from 'react'
import {createRoot} from 'react-dom/client'
import {Provider} from 'react-redux'
import {configureStore} from '@reduxjs/toolkit'
import {MemoryRouter} from 'react-router-dom'
import AttendancePage from '../../src/features/attendance/AttendancePage'
import attendance from '../../src/features/attendance/attendanceSlice'
import regularisation from '../../src/features/attendance/regularisationSlice'
import departments from '../../src/features/departments/departmentsSlice'
import employees from '../../src/features/employees/employeesSlice'
import '../../src/index.css'
localStorage.setItem('selectedCompanyId','7');localStorage.setItem('roles','["PLATFORM_SUPER_ADMIN"]')
const store=configureStore({reducer:{attendance,regularisation,departments,employees,auth:(state={user:{id:128},roles:['PLATFORM_SUPER_ADMIN'],selectedCompanyId:'7'})=>state}})
createRoot(document.getElementById('root')).render(<Provider store={store}><MemoryRouter><main className="min-h-screen bg-gray-50 p-6"><AttendancePage/></main></MemoryRouter></Provider>)
