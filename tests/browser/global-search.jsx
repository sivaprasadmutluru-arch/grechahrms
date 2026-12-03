import React from 'react'
import {createRoot} from 'react-dom/client'
import {Provider} from 'react-redux'
import {configureStore} from '@reduxjs/toolkit'
import {MemoryRouter,useLocation} from 'react-router-dom'
import Topbar from '../../src/components/layout/Topbar'
import '../../src/index.css'
const user={id:1,companyId:7,companyName:'Test organisation A'}
const store=configureStore({reducer:{
 auth:(state={user,roles:['PLATFORM_SUPER_ADMIN'],selectedCompanyId:7},action)=>action.type==='QA_COMPANY'?{...state,selectedCompanyId:action.payload}:action.type==='QA_ROLES'?{...state,roles:action.payload}:state,
 platform:(state={companies:[{id:7,name:'Test organisation A'},{id:8,name:'Test organisation B'}]})=>state,
 companies:(state={data:[]})=>state,
}})
localStorage.setItem('selectedCompanyId','7');localStorage.setItem('roles','["PLATFORM_SUPER_ADMIN"]')
window.qaCompany=id=>{localStorage.setItem('selectedCompanyId',String(id));store.dispatch({type:'QA_COMPANY',payload:id})}
window.qaRoles=roles=>{localStorage.setItem('roles',JSON.stringify(roles));store.dispatch({type:'QA_ROLES',payload:roles})}
function App(){const location=useLocation();return <main className="min-h-screen bg-gray-50"><Topbar onOpenNavigation={()=>{}} navigationOpen={false}/><p data-testid="path">{location.pathname}</p></main>}
createRoot(document.getElementById('root')).render(<Provider store={store}><MemoryRouter><App/></MemoryRouter></Provider>)
