import React from 'react'
import {createRoot} from 'react-dom/client'
import {Provider} from 'react-redux'
import {configureStore} from '@reduxjs/toolkit'
import {toast} from 'react-hot-toast'
import ess,{checkOut,clearPunchReasonPrompt} from '../../src/features/ess/essSlice'
import regularisation from '../../src/features/attendance/regularisationSlice'
import LatePunchReasonDialog from '../../src/features/attendance/LatePunchReasonDialog'
import '../../src/index.css'
const store=configureStore({reducer:{ess,regularisation}})
window.qaPrompt=(id=2941,type='LATE_CHECK_OUT_REASON')=>store.dispatch(checkOut.fulfilled({id,punchReasonType:type},'qa',{}))
window.qaClear=payload=>store.dispatch(clearPunchReasonPrompt(payload))
window.qaState=()=>store.getState()
window.qaBreakToast=()=>{toast.success=()=>{throw new Error('Simulated toast rendering failure')}}
window.qaPrompt()
createRoot(document.getElementById('root')).render(<Provider store={store}><LatePunchReasonDialog/></Provider>)
