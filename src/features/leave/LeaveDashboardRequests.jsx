import {useCallback, useEffect, useRef, useState} from 'react'
import {Link} from 'react-router-dom'
import api from '../../services/api'
import Card from '../../components/common/Card'
import Modal from '../../components/common/Modal'
import Button from '../../components/common/Button'
import Badge from '../../components/common/Badge'
import LeaveRequestActionMenu from './LeaveRequestActionMenu'
import LeaveAttachmentActions from './LeaveAttachmentActions'
import {leaveDashboardActions} from './leaveRequestActions'
import {formatLeaveDays} from '../../utils/leaveNumbers'

export default function LeaveDashboardRequests({companyId,onChanged}) {
 const [rows,setRows]=useState([]),[loading,setLoading]=useState(true),[error,setError]=useState('')
 const [pendingOnly,setPendingOnly]=useState(false),[dialog,setDialog]=useState(null),[reason,setReason]=useState('')
 const [busy,setBusy]=useState(false),[actionError,setActionError]=useState(''),[message,setMessage]=useState('')
 const [files,setFiles]=useState({loading:false,rows:[],error:''})
 const live=useRef(true),lock=useRef(false),sequence=useRef(0),changed=useRef(onChanged)
 changed.current=onChanged
 const headers={'X-Company-Id':String(companyId),'X-Filter-Company-Id':String(companyId)}
 useEffect(()=>{live.current=true;return()=>{live.current=false;sequence.current++}},[])
 const load=useCallback(async()=>{
  const version=++sequence.current;setLoading(true);setError('')
  try {
   const {data}=await api.get('/leave/requests',{headers:{'X-Company-Id':String(companyId),'X-Filter-Company-Id':String(companyId)},params:{page:0,size:10,sort:'createdAt,desc',...(pendingOnly?{status:'REQUESTED'}:{})}})
   if(!live.current||version!==sequence.current)return
   const incoming=Array.isArray(data)?data:data?.content
   if(!Array.isArray(incoming))throw new Error('Invalid leave request response')
   setRows(incoming.filter(row=>String(row.companyId)===String(companyId)))
  }catch(err){if(live.current&&version===sequence.current)setError(err.response?.data?.message||'Could not load leave requests.')}
  finally{if(live.current&&version===sequence.current)setLoading(false)}
 },[companyId,pendingOnly])
 useEffect(()=>{load()},[load])
 useEffect(()=>{
  if(!dialog||dialog.mode!=='details')return
  let current=true;const abort=new AbortController();setFiles({loading:true,rows:[],error:''})
  api.get(`/leave/requests/${dialog.request.id}/files`,{headers,signal:abort.signal})
   .then(({data})=>{if(current)setFiles({loading:false,rows:Array.isArray(data)?data:[],error:''})})
   .catch(()=>{if(current)setFiles({loading:false,rows:[],error:'Attachments could not be loaded. Try opening Details again.'})})
  return()=>{current=false;abort.abort()}
 },[dialog?.request.id,dialog?.mode,companyId])
 function open(mode,request){
  if(lock.current)return
  if(mode!=='details'&&!leaveDashboardActions(request).includes(mode))return
  setActionError('');setReason('');setDialog({mode,request})
 }
 function close(){if(!lock.current){setDialog(null);setActionError('')}}
 async function submit(){
  if(lock.current||!dialog||!['approve','reject'].includes(dialog.mode))return
  const {mode,request}=dialog
  if(!leaveDashboardActions(request).includes(mode)||String(request.companyId)!==String(companyId))return
  lock.current=true;setBusy(true);setActionError('')
  try {
   await api.post(`/leave/requests/${request.id}/${mode}`,mode==='reject'?{reason:reason.trim()}:undefined,{headers})
   if(!live.current)return
   setDialog(null);setMessage(mode==='approve'?'Leave approved successfully.':'Leave rejected successfully.')
   // Re-read server state and permission flags; mutation responses may omit canReview.
   await load();changed.current?.()
  }catch(err){if(live.current)setActionError(err.response?.data?.message||'The request could not be updated. Refresh and check its current status before trying again.')}
  finally{lock.current=false;if(live.current)setBusy(false)}
 }
 const request=dialog?.request,canReview=request&&leaveDashboardActions(request).includes('approve')
 return <Card>
  <div className="mb-4 flex flex-wrap items-center justify-between gap-3"><div><h3 className="text-sm font-semibold text-gray-700">Recent Leave Requests</h3><p className="mt-1 text-xs text-gray-500">Latest 10 requests · Approval actions follow your access permissions.</p></div>
   <div className="flex flex-wrap items-center gap-3"><label className="flex items-center gap-2 text-sm text-gray-600"><input type="checkbox" checked={pendingOnly} disabled={busy} onChange={event=>setPendingOnly(event.target.checked)}/>Awaiting approval</label><button type="button" disabled={loading||busy} onClick={load} className="text-sm font-medium text-indigo-600 disabled:opacity-50">Refresh requests</button><Link to="/leave" className="text-sm font-medium text-indigo-600">View all requests</Link></div>
  </div>
  {message&&<p role="status" className="mb-3 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">{message}</p>}
  {error&&<p role="alert" className="mb-3 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
  <div className="overflow-x-auto"><table className="w-full min-w-[650px] text-sm"><thead><tr className="border-b text-left text-xs text-gray-500">{['Actions','Employee','Leave Type','From','To','Status'].map(label=><th key={label} className={`pb-2 pr-4 font-medium ${label==='Actions'?'sticky left-0 z-10 bg-white':''}`}>{label}</th>)}</tr></thead>
   <tbody className="divide-y divide-gray-50">{!loading&&!error&&rows.map(row=><tr key={row.id} className="hover:bg-gray-50"><td className="sticky left-0 z-10 bg-white py-2.5 pr-4"><LeaveRequestActionMenu request={row} actions={leaveDashboardActions(row)} disabled={busy} onAction={mode=>open(mode,row)}/></td><td className="py-2.5 pr-4 font-medium text-gray-800">{row.employeeName||'—'}</td><td className="py-2.5 pr-4 text-gray-500">{row.leaveTypeName||'—'}</td><td className="whitespace-nowrap py-2.5 pr-4 text-gray-500">{row.startDate}</td><td className="whitespace-nowrap py-2.5 pr-4 text-gray-500">{row.endDate}</td><td className="py-2.5"><Badge label={row.status} variant={row.status==='APPROVED'?'success':row.status==='REJECTED'?'danger':'warning'}/></td></tr>)}
    {(loading||error||!rows.length)&&<tr><td colSpan={6} className="py-6 text-center text-gray-500">{loading?'Loading requests…':error?'Requests are unavailable. Use Refresh requests to retry.':pendingOnly?'No pending leave requests.':'No leave requests.'}</td></tr>}
   </tbody></table></div>
  <Modal open={!!dialog} onClose={close} title={dialog?.mode==='approve'?'Approve leave request':dialog?.mode==='reject'?'Reject leave request':'Leave request details'} pendingMessage={busy?'Updating leave request…':undefined}
   footer={<div className="flex flex-wrap justify-end gap-2"><Button type="button" variant="secondary" onClick={close} disabled={busy}>{dialog?.mode==='details'?'Close':'Cancel'}</Button>{dialog?.mode==='details'?canReview&&<><Button type="button" variant="danger" onClick={()=>open('reject',request)}>Reject leave</Button><Button type="button" variant="success" onClick={()=>open('approve',request)}>Approve leave</Button></>:<Button type="button" variant={dialog?.mode==='reject'?'danger':'success'} onClick={submit} disabled={busy}>{dialog?.mode==='reject'?'Confirm rejection':'Confirm approval'}</Button>}</div>}>
   {request&&<div className="space-y-3 text-sm text-gray-700"><p className="font-semibold text-gray-900">{request.employeeName}</p><p>{request.leaveTypeName} · {request.startDate} – {request.endDate}</p><p>{formatLeaveDays(request.requestedDays)} day(s) · {(request.leaveDuration||'Full day').replaceAll('_',' ')}</p>
    {dialog.mode==='details'?<><p><span className="font-medium">Status:</span> {request.status}</p><p className="whitespace-pre-wrap break-words"><span className="font-medium">Reason:</span> {request.description||'Not provided'}</p>{request.rejectReason&&<p>Rejection reason: {request.rejectReason}</p>}<h4 className="font-semibold">Attachments</h4>{files.loading?<p>Loading attachments…</p>:files.error?<p role="alert" className="text-red-700">{files.error}</p>:files.rows.length?files.rows.map(file=><div key={file.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-gray-200 p-3"><span className="min-w-0 break-all">{file.fileName||'Attachment'}</span><LeaveAttachmentActions requestId={request.id} companyId={companyId} file={file}/></div>):<p className="text-gray-500">No attachments.</p>}</>:dialog.mode==='reject'?<label className="block font-medium">Rejection reason (optional)<textarea aria-label="Rejection reason" maxLength={2000} value={reason} onChange={event=>setReason(event.target.value)} rows={3} className="mt-2 w-full rounded-lg border border-gray-300 p-3 font-normal"/></label>:<p>Approve this request? Existing approval steps and leave-balance checks will still apply.</p>}
    {actionError&&<p role="alert" className="rounded-lg bg-red-50 p-3 text-red-700">{actionError}</p>}
   </div>}
  </Modal>
 </Card>
}
