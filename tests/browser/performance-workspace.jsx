import React from 'react'
import {createRoot} from 'react-dom/client'
import {Provider} from 'react-redux'
import {configureStore} from '@reduxjs/toolkit'
import {MemoryRouter,Route,Routes} from 'react-router-dom'
import SmartPerformancePage from '../../src/features/performance/SmartPerformancePage'
import '../../src/index.css'
const store=configureStore({reducer:{auth:(state={user:{id:87,companyId:12},roles:['SUPER_ADMIN'],isAuthenticated:true,selectedCompanyId:12},action)=>action.type==='QA_COMPANY'?{...state,selectedCompanyId:action.payload}:state}})
localStorage.setItem('selectedCompanyId','12')
window.qaCompany=id=>{localStorage.setItem('selectedCompanyId',String(id));store.dispatch({type:'QA_COMPANY',payload:id})}
const query=new URLSearchParams(location.search),entry=query.get('route')||'/performance'
createRoot(document.getElementById('root')).render(<Provider store={store}><MemoryRouter initialEntries={[entry]}><div className="min-h-screen bg-slate-50 p-4 sm:p-8"><Routes>{[['/performance','overview'],['/performance/reviews','reviews'],['/performance/approvals','approvals'],['/performance/library','library'],['/performance/library/view','library-view'],['/performance/library/history','library-history'],['/performance/library/create','library-create'],['/performance/assignments','assignments'],['/performance/employees/:employeeId','record']].map(([path,screen])=><Route key={path} path={path} element={<SmartPerformancePage screen={screen}/>}/>)}</Routes></div></MemoryRouter></Provider>);
