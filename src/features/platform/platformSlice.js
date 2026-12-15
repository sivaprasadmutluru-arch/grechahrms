import { createSlice, createAsyncThunk } from '@reduxjs/toolkit'
import api from '../../services/api'
import { updateCurrency } from '../companies/companiesSlice'

export const fetchPlatformStats = createAsyncThunk('platform/fetchStats', async (companyId, { rejectWithValue, signal }) => {
  try {
    const res = await api.get('/platform/stats', {
      params: companyId ? {companyId} : {}, signal,
      headers: companyId ? {'X-Company-Id': String(companyId), 'X-Filter-Company-Id': String(companyId)} : undefined,
    })
    return res.data
  } catch (err) {
    return rejectWithValue(err.response?.data?.message || 'Failed to fetch platform stats')
  }
})

export const fetchAllCompaniesForScope = createAsyncThunk('platform/fetchCompanies', async (_, { rejectWithValue }) => {
  try {
    const res = await api.get('/platform/scope/companies')
    return res.data
  } catch (err) {
    return rejectWithValue(err.response?.data?.message || 'Failed to fetch companies')
  }
})

export const validateCompanyScope = createAsyncThunk('platform/validateScope', async (companyId, { rejectWithValue }) => {
  try {
    const res = await api.get(`/platform/scope/validate/${companyId}`)
    return res.data
  } catch (err) {
    return rejectWithValue(err.response?.data?.message || 'Failed to validate company scope')
  }
})

const platformSlice = createSlice({
  name: 'platform',
  initialState: {
    companies: [],
    stats: null,
    statsLoading: false,
    statsError: null,
    statsRequestId: null,
    statsScope: null,
    loading: false,
    scopeValidating: false,
    error: null,
  },
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(fetchPlatformStats.pending, (state, action) => {
        const scope = String(action.meta.arg || '')
        if (scope !== state.statsScope) state.stats = null
        state.statsScope = scope; state.statsLoading = true; state.statsError = null; state.statsRequestId = action.meta.requestId
      })
      .addCase(fetchPlatformStats.fulfilled, (state, action) => {
        if (state.statsRequestId !== action.meta.requestId) return
        state.statsLoading = false; state.stats = action.payload
      })
      .addCase(fetchPlatformStats.rejected, (state, action) => {
        if (state.statsRequestId !== action.meta.requestId) return
        state.statsLoading = false; state.statsError = action.meta.aborted ? null : action.payload || 'Could not load monitor data'
      })
      .addCase(fetchAllCompaniesForScope.pending, (state) => { state.loading = true; state.error = null })
      .addCase(fetchAllCompaniesForScope.fulfilled, (state, action) => {
        state.loading = false
        state.companies = action.payload.content || action.payload
      })
      .addCase(fetchAllCompaniesForScope.rejected, (state, action) => { state.loading = false; state.error = action.payload })
      .addCase(validateCompanyScope.pending, (state) => { state.scopeValidating = true })
      .addCase(validateCompanyScope.fulfilled, (state) => { state.scopeValidating = false })
      .addCase(validateCompanyScope.rejected, (state) => { state.scopeValidating = false })
      .addCase(updateCurrency.fulfilled, (state, action) => {
        const idx = state.companies.findIndex(c => c.id === action.payload.id)
        if (idx !== -1) state.companies[idx] = { ...state.companies[idx], currency: action.payload.currency }
      })
  },
})

export const selectPlatformCompanies = (state) => state.platform.companies
export const selectPlatformLoading = (state) => state.platform.loading
export const selectScopeValidating = (state) => state.platform.scopeValidating
export const selectPlatformStats = (state) => state.platform.stats
export const selectPlatformStatsLoading = (state) => state.platform.statsLoading
export default platformSlice.reducer
