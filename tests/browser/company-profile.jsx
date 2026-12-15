import React from 'react'
import {createRoot} from 'react-dom/client'
import {Provider,useSelector} from 'react-redux'
import {configureStore} from '@reduxjs/toolkit'
import {MemoryRouter} from 'react-router-dom'
import auth,{fetchMe,setSelectedCompany} from '../../src/features/auth/authSlice'
import ess from '../../src/features/ess/essSlice'
import {CheckInOutWidget} from '../../src/features/dashboard/DashboardPage'
import '../../src/index.css'
localStorage.setItem('token','test-token');localStorage.setItem('roles','["SUPER_ADMIN"]');localStorage.setItem('selectedCompanyId','7')
const store=configureStore({reducer:{auth,ess},preloadedState:{auth:{user:null,roles:['SUPER_ADMIN'],isAuthenticated:true,selectedCompanyId:'7'}}})
window.qaUser=()=>store.getState().auth.user
window.qaMe=()=>store.dispatch(fetchMe()).unwrap()
window.qaSwitch=id=>{store.dispatch(setSelectedCompany(id));return store.dispatch(fetchMe()).unwrap()}
function Screen(){const user=useSelector(s=>s.auth.user);return <><p data-testid="name">{user?.firstName||'User'}</p><CheckInOutWidget user={user}/></>}
createRoot(document.getElementById('root')).render(<Provider store={store}><MemoryRouter><Screen/></MemoryRouter></Provider>)
