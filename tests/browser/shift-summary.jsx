import React from 'react'
import {createRoot} from 'react-dom/client'
import TodayShiftSummary from '../../src/components/common/TodayShiftSummary'
import '../../src/index.css'
createRoot(document.getElementById('root')).render(<main className="min-h-screen bg-gray-50 p-8"><section className="max-w-sm rounded-xl border bg-white p-6"><TodayShiftSummary status={{assignedShiftName:'General Shift',shiftName:'Half Day Shift',shiftStartTime:'09:00:00',shiftEndTime:'13:00:00',online:true}} /></section></main>)
