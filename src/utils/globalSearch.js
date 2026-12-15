export const normalizeSearch = value => String(value || '').normalize('NFKC').trim().toLowerCase().replace(/\s+/g, ' ')
const aliases = {
 '/attendance': 'attandance attdance checkin checkout clock punch',
 '/attendance/regularisation': 'regularization missed punch correction',
 '/attendance/report-schedules': 'scheduled email reports automation',
 '/attendance/my-team': 'team members attendance',
 '/attendance/employee-history': 'individual employee attendance history monthly yearly calendar locations punches export',
 '/shift-schedules': 'shift timings roster schedule',
 '/leave': 'leave leaves vacation absence apply',
 '/leave/balance': 'remaining available entitlement balance',
 '/leave/holidays': 'public holidays',
 '/employees': 'employee employees staff people profile',
 '/job-positions': 'designation job title',
 '/payroll/payslips': 'salary slip payslip',
 '/performance': 'performance kpi kpis targets review',
 '/performance/library': 'jd master job description library',
 '/helpdesk': 'help support ticket',
 '/organizations': 'organisation organization tenant',
}
// Bounded typo matching for page names only, never employee identities.
function nearWord(a,b) {
 if(a.length<4 || b.length<4 || Math.abs(a.length-b.length)>1)return false
 if(a.length===b.length) {
  const differences=[...a].map((c,i)=>c===b[i]?-1:i).filter(i=>i>=0)
  return differences.length===1 || differences.length===2 && differences[1]===differences[0]+1 && a[differences[0]]===b[differences[1]] && a[differences[1]]===b[differences[0]]
 }
 const shorter=a.length<b.length?a:b,longer=a.length<b.length?b:a
 let i=0;while(i<shorter.length&&shorter[i]===longer[i])i++
 return shorter.slice(i)===longer.slice(i+1)
}
export function searchPages(sections, query, limit=7) {
 const terms = normalizeSearch(query).split(' ').filter(Boolean), seen = new Set(), results = []
 for (const section of sections) for (const item of section.items || []) {
  const children = item.children || [item]
  for (const page of children) {
   if (!page.to?.startsWith('/') || page.to.startsWith('//') || seen.has(page.to)) continue
   seen.add(page.to)
   const group = item.children ? item.label : section.title
   const title = normalizeSearch(page.label), context = normalizeSearch(`${group || ''} ${page.to.replaceAll('/', ' ')} ${aliases[page.to] || ''}`)
   const words=`${title} ${context}`.split(/[^\p{L}\p{N}]+/u).filter(Boolean)
   let score=0
   if (!terms.every(term => {
    if(title.includes(term))return true
    if(context.includes(term)){score+=2;return true}
    if(words.some(word=>nearWord(term,word))){score+=8;return true}
    return false
   })) continue
   const q = normalizeSearch(query)
   results.push({type:'page',id:page.to,to:page.to,label:page.label,description:group,
    rank: !q ? 0 : title === q ? -20 : title.startsWith(q) ? -10 : score})
  }
 }
 return results.sort((a,b) => a.rank-b.rank).slice(0,limit)
}
// Store routes only, and revalidate against current permissions before showing history.
export function recentPages(sections, routes) {
 const allowed=new Map(searchPages(sections,'',Number.MAX_SAFE_INTEGER).map(page=>[page.to,page]))
 return [...new Set(Array.isArray(routes)?routes:[])].flatMap(route=>allowed.has(route)?[allowed.get(route)]:[]).slice(0,5)
}
export function employeeSearchResults(rows, companyId) {
 if (!companyId || !Array.isArray(rows)) return []
 return rows.filter(row => /^\d+$/.test(String(row.id)) && Number.isSafeInteger(Number(row.id)) && Number(row.id) > 0 && String(row.companyId) === String(companyId))
  .slice(0,8).map(row => ({type:'employee',id:row.id,to:`/employees/${row.id}`,label:row.name || 'Employee',
   description:[row.employeeCode,row.designation,row.department].filter(Boolean).join(' · ')}))
}
