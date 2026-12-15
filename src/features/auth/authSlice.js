import { createSlice, createAsyncThunk } from '@reduxjs/toolkit'
import api from '../../services/api'
import { API_BASE_URL } from '../../config/constants'

export const changeUsername = createAsyncThunk('auth/changeUsername', async (data, { rejectWithValue }) => {
  try {
    const res = await api.post('/auth/change-username', data)
    return res.data
  } catch (err) {
    return rejectWithValue(err.response?.data?.message || 'Failed to change username')
  }
})

export const changePassword = createAsyncThunk('auth/changePassword', async (data, { rejectWithValue }) => {
  try {
    const res = await api.post('/auth/change-password', data)
    return res.data
  } catch (err) {
    return rejectWithValue(err.response?.data?.message || 'Failed to change password')
  }
})

export const forgotPassword = createAsyncThunk('auth/forgotPassword', async (data, { rejectWithValue }) => {
  try {
    const res = await api.post('/auth/forgot-password', data)
    return res.data
  } catch (err) {
    return rejectWithValue(err.response?.data?.message || 'Failed to send reset email')
  }
})

export const resetPassword = createAsyncThunk('auth/resetPassword', async (data, { rejectWithValue }) => {
  try {
    const res = await api.post('/auth/reset-password', data)
    return res.data
  } catch (err) {
    return rejectWithValue(err.response?.data?.message || 'Failed to reset password')
  }
})

export const adminResetPassword = createAsyncThunk('auth/adminResetPassword', async ({ userId, newPassword }, { rejectWithValue }) => {
  try {
    const res = await api.post(`/auth/admin/reset-password/${userId}`, { newPassword })
    return res.data
  } catch (err) {
    return rejectWithValue(err.response?.data?.message || 'Failed to reset password')
  }
})

export const fetchMe = createAsyncThunk('auth/fetchMe', async (options, { rejectWithValue }) => {
  try {
    const res = options?.companyId
      ? await api.get('/auth/me', { headers: { 'X-Company-Id': String(options.companyId), 'X-Filter-Company-Id': String(options.companyId) } })
      : await api.get('/auth/me')
    return res.data
  } catch (err) {
    return rejectWithValue(err.response?.data?.message || 'Failed to fetch user info')
  }
})

export const login = createAsyncThunk('auth/login', async (credentials, { rejectWithValue }) => {
  try {
    const res = await api.post('/auth/login', credentials)
    return res.data
  } catch (err) {
    return rejectWithValue(err.response?.data?.message || 'Login failed')
  }
})

const stored = localStorage.getItem('user')
const storedRoles = localStorage.getItem('roles')
const authSlice = createSlice({
  name: 'auth',
  initialState: {
    user: stored ? JSON.parse(stored) : null,
    roles: storedRoles ? JSON.parse(storedRoles) : [],
    token: localStorage.getItem('token') || null,
    isAuthenticated: !!localStorage.getItem('token'),
    selectedCompanyId: localStorage.getItem('selectedCompanyId') || null,
    enterpriseBranchFilter: localStorage.getItem('enterpriseBranchFilter') || null,
    loading: false,
    meLoaded: false,
    error: null,
  },
  reducers: {
    setNotificationSoundEnabled: (state, action) => {
      if (state.user) {
        state.user = { ...state.user, notificationSoundEnabled: Boolean(action.payload) }
        localStorage.setItem('user', JSON.stringify(state.user))
      }
    },
    setSelectedCompany: (state, action) => {
      state.selectedCompanyId = action.payload
      if (action.payload) {
        localStorage.setItem('selectedCompanyId', action.payload)
      } else {
        localStorage.removeItem('selectedCompanyId')
      }
    },
    setEnterpriseBranchFilter: (state, action) => {
      state.enterpriseBranchFilter = action.payload
      if (action.payload) {
        localStorage.setItem('enterpriseBranchFilter', action.payload)
      } else {
        localStorage.removeItem('enterpriseBranchFilter')
      }
    },
    setCredentials: (state, action) => {
      state.user = action.payload.user
      state.token = action.payload.token
      state.isAuthenticated = true
      localStorage.setItem('token', action.payload.token)
      localStorage.setItem('user', JSON.stringify(action.payload.user))
    },
    logout: (state) => {
      state.user = null
      state.roles = []
      state.token = null
      state.isAuthenticated = false
      state.selectedCompanyId = null
      state.enterpriseBranchFilter = null
      state.meLoaded = false
      localStorage.removeItem('token')
      localStorage.removeItem('user')
      localStorage.removeItem('roles')
      localStorage.removeItem('selectedCompanyId')
      localStorage.removeItem('enterpriseBranchFilter')
      if (typeof fetch === 'function') {
        fetch(`${API_BASE_URL}/auth/logout`, { method: 'POST', credentials: 'include' }).catch(() => {})
      }
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(login.pending, (state) => { state.loading = true; state.error = null })
      .addCase(login.fulfilled, (state, action) => {
        const { refreshToken: _ignoredRefreshToken, ...safeUser } = action.payload || {}
        state.selectedCompanyId = null
        state.enterpriseBranchFilter = null
        localStorage.removeItem('selectedCompanyId')
        localStorage.removeItem('enterpriseBranchFilter')
        state.loading = false
        state.user = safeUser
        state.roles = safeUser.roles || []
        state.token = safeUser.token
        state.isAuthenticated = true
        localStorage.setItem('token', safeUser.token)
        localStorage.setItem('user', JSON.stringify(safeUser))
        localStorage.setItem('roles', JSON.stringify(safeUser.roles || []))
      })
      .addCase(login.rejected, (state, action) => { state.loading = false; state.error = action.payload })

      .addCase(changeUsername.fulfilled, (state, action) => {
        if (state.user && action.payload?.username) {
          state.user = { ...state.user, username: action.payload.username }
          localStorage.setItem('user', JSON.stringify(state.user))
        }
      })

      .addCase(changePassword.fulfilled, (state) => {
        state.user = null
        state.roles = []
        state.token = null
        state.isAuthenticated = false
        state.meLoaded = false
        state.selectedCompanyId = null
        state.enterpriseBranchFilter = null
        for (const key of ['token', 'user', 'roles', 'selectedCompanyId', 'enterpriseBranchFilter']) localStorage.removeItem(key)
      })

      .addCase(fetchMe.fulfilled, (state, action) => {
        state.meLoaded = true
        state.roles = action.payload.roles || []
        // Merge companyId, companyName, organizationId and employeeId into user object if backend returns them
        if (state.user) {
          const updates = {}
          if (action.payload.companyId !== undefined) updates.companyId = action.payload.companyId
          if (action.payload.companyName !== undefined) updates.companyName = action.payload.companyName
          if (action.payload.organizationId !== undefined) updates.organizationId = action.payload.organizationId
          if (action.payload.employeeId !== undefined) updates.employeeId = action.payload.employeeId
          if (action.payload.firstName !== undefined) updates.firstName = action.payload.firstName
          if (action.payload.lastName !== undefined) updates.lastName = action.payload.lastName
          if (action.payload.companyLogoUrl !== undefined) updates.companyLogoUrl = action.payload.companyLogoUrl
          if (action.payload.photoPath !== undefined) updates.photoPath = action.payload.photoPath
          if (action.payload.mustChangePassword !== undefined) updates.mustChangePassword = action.payload.mustChangePassword
          if (action.payload.quickStartTourCompleted !== undefined) updates.quickStartTourCompleted = action.payload.quickStartTourCompleted
          if ('notificationSoundEnabled' in action.payload) {
            updates.notificationSoundEnabled = action.payload.notificationSoundEnabled
            const uid = action.payload.userId ?? state.user?.userId ?? state.user?.id
            if (uid != null && typeof action.payload.notificationSoundEnabled === 'boolean') {
              try {
                localStorage.setItem(
                  `grecha.notificationSound:${uid}`,
                  action.payload.notificationSoundEnabled ? 'on' : 'off'
                )
              } catch { /* Storage is optional. */ }
            }
          }
          if (Object.keys(updates).length > 0) {
            state.user = { ...state.user, ...updates }
            localStorage.setItem('user', JSON.stringify(state.user))
          }
        }
        localStorage.setItem('roles', JSON.stringify(action.payload.roles || []))
      })
      .addCase(fetchMe.rejected, (state) => {
        state.meLoaded = true
      })
  },
})

export const { setCredentials, logout, setSelectedCompany, setEnterpriseBranchFilter, setNotificationSoundEnabled } = authSlice.actions
export const selectAuth = (state) => state.auth
export const selectUser = (state) => state.auth.user
export const selectRoles = (state) => state.auth.roles?.length ? state.auth.roles : (state.auth.user?.roles || [])
export const selectIsAuthenticated = (state) => state.auth.isAuthenticated
export default authSlice.reducer
