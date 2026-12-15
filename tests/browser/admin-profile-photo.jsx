import React from 'react'
import {createRoot} from 'react-dom/client'
import {Provider} from 'react-redux'
import {configureStore} from '@reduxjs/toolkit'
import auth from '../../src/features/auth/authSlice'
import AdminProfilePage from '../../src/features/employees/AdminProfilePage'
import '../../src/index.css'
localStorage.setItem('selectedCompanyId','7');localStorage.setItem('roles','["PLATFORM_SUPER_ADMIN"]');localStorage.removeItem('enterpriseBranchFilter')
const store=configureStore({reducer:{auth},preloadedState:{auth:{user:{id:128,userId:128,companyId:7},roles:['PLATFORM_SUPER_ADMIN'],selectedCompanyId:'7',enterpriseBranchFilter:null,isAuthenticated:true}}})
window.qaAuth=()=>store.getState().auth
createRoot(document.getElementById('root')).render(<Provider store={store}><main className="min-h-screen bg-gray-50 p-6"><AdminProfilePage/></main></Provider>)
