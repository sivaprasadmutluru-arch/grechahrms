import React from 'react'
import { createRoot } from 'react-dom/client'
import { Provider } from 'react-redux'
import { configureStore } from '@reduxjs/toolkit'
import { MemoryRouter } from 'react-router-dom'
import { Toaster } from 'react-hot-toast'
import attendance from '../../src/features/attendance/attendanceSlice'
import notifications from '../../src/features/notifications/notificationsSlice'
import regularisation from '../../src/features/attendance/regularisationSlice'
import { PersonalAttendanceSection } from '../../src/features/dashboard/DashboardPage'
import '../../src/index.css'
const store=configureStore({reducer:{attendance,notifications,regularisation,auth:()=>({user:{employeeId:13},roles:['EMPLOYEE']})}})
createRoot(document.getElementById('root')).render(<Provider store={store}><MemoryRouter><Toaster/><PersonalAttendanceSection/></MemoryRouter></Provider>)
