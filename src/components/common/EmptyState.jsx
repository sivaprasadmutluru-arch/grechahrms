import { Inbox } from 'lucide-react'

export default function EmptyState({
  title = 'No data found',
  description = 'Nothing to show here yet.',
  icon: Icon = Inbox,
  action,
}) {
  return (
    <div className="flex flex-col items-center justify-center px-4 py-14 text-center">
      <div className="mb-3.5 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#EFF6FF] text-[#2563EB] ring-1 ring-[#DBEAFE]">
        <Icon className="h-6 w-6" strokeWidth={1.65} />
      </div>
      <h3 className="text-[14.5px] font-semibold text-[#0F172A]">{title}</h3>
      <p className="mt-1 max-w-xs text-[13px] text-[#64748B]">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}
