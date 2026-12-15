import React from 'react'
import {createRoot} from 'react-dom/client'
import {Provider} from 'react-redux'
import {configureStore} from '@reduxjs/toolkit'
import platform from '../../src/features/platform/platformSlice'
import PlatformMonitorPage from '../../src/features/platform/PlatformMonitorPage'
import '../../src/index.css'
const store=configureStore({reducer:{platform,auth:(state={user:{id:1},roles:['PLATFORM_SUPER_ADMIN'],selectedCompanyId:null},action)=>action.type==='QA_COMPANY'?{...state,selectedCompanyId:action.payload}:state}})
localStorage.removeItem('selectedCompanyId');localStorage.setItem('roles','["PLATFORM_SUPER_ADMIN"]')
window.qaCompany=id=>{if(id)localStorage.setItem('selectedCompanyId',String(id));else localStorage.removeItem('selectedCompanyId');store.dispatch({type:'QA_COMPANY',payload:id})}
window.qaStats=()=>store.getState().platform
createRoot(document.getElementById('root')).render(<Provider store={store}><main className="min-h-screen bg-gray-50 p-4 sm:p-8"><PlatformMonitorPage/></main></Provider>)
