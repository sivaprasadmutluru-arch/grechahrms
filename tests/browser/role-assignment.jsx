import React from 'react'
import {createRoot} from 'react-dom/client'
import {Provider} from 'react-redux'
import {configureStore} from '@reduxjs/toolkit'
import {MemoryRouter} from 'react-router-dom'
import auth from '../../src/features/auth/authSlice'
import roles from '../../src/features/roles/rolesSlice'
import companies from '../../src/features/companies/companiesSlice'
import RolesPage from '../../src/features/roles/RolesPage'
import '../../src/index.css'
localStorage.setItem('selectedCompanyId','7');localStorage.setItem('roles','["PLATFORM_SUPER_ADMIN"]')
const store=configureStore({reducer:{auth,roles,companies},preloadedState:{auth:{user:{id:128,userId:128,companyId:7},roles:['PLATFORM_SUPER_ADMIN'],selectedCompanyId:'7',isAuthenticated:true}}})
window.qaRoles=()=>store.getState().roles
createRoot(document.getElementById('root')).render(<Provider store={store}><MemoryRouter><main className="p-6"><RolesPage/></main></MemoryRouter></Provider>)
