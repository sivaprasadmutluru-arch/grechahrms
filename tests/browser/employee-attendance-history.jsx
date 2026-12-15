import React from 'react'
import { createRoot } from 'react-dom/client'
import { Provider } from 'react-redux'
import { configureStore } from '@reduxjs/toolkit'
import { MemoryRouter } from 'react-router-dom'
import EmployeeAttendanceHistoryPage from '../../src/features/attendance/EmployeeAttendanceHistoryPage'
import '../../src/index.css'
const store = configureStore({ reducer: { auth: (state = { user: { id: 128 }, roles: ['PLATFORM_SUPER_ADMIN'], selectedCompanyId: '7' }, action) => action.type === 'QA_COMPANY' ? { ...state, selectedCompanyId: action.payload } : action.type === 'QA_ROLE' ? { ...state, roles: [action.payload] } : state } })
localStorage.setItem('selectedCompanyId', '7'); localStorage.setItem('roles', '["PLATFORM_SUPER_ADMIN"]')
window.qaCompany = id => { if (id) localStorage.setItem('selectedCompanyId', String(id)); else localStorage.removeItem('selectedCompanyId'); store.dispatch({ type: 'QA_COMPANY', payload: id }) }
window.qaRole = role => store.dispatch({ type: 'QA_ROLE', payload: role })
createRoot(document.getElementById('root')).render(<Provider store={store}><MemoryRouter><div className="min-h-screen bg-gray-50 p-4 sm:p-8"><EmployeeAttendanceHistoryPage /></div></MemoryRouter></Provider>)
