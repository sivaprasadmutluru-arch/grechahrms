import React from 'react'
import { createRoot } from 'react-dom/client'
import { Provider } from 'react-redux'
import { configureStore } from '@reduxjs/toolkit'
import { Toaster } from 'react-hot-toast'
import auth from '../../src/features/auth/authSlice'
import { ChangePasswordForm } from '../../src/features/auth/AccountSettingsPage'
import ProtectedFileActions from '../../src/components/common/ProtectedFileActions'
import '../../src/index.css'
const store = configureStore({ reducer: { auth }, preloadedState: { auth: {
  user: { email: 'employee@example.test' }, token: 'synthetic-token', roles: ['EMPLOYEE'],
  isAuthenticated: true, selectedCompanyId: '7', enterpriseBranchFilter: null,
} } })
window.qaAuth = () => store.getState().auth
createRoot(document.getElementById('root')).render(<Provider store={store}>
  <Toaster /><ProtectedFileActions filePath="example/documents/example.pdf" companyId="7" />
  <ChangePasswordForm />
</Provider>)
