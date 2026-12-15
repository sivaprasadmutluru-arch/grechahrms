export default function PageHeader({ title, subtitle, actions, icon: Icon }) {
  return (
    <div className="mb-5 flex flex-col items-start gap-3 sm:mb-6 lg:flex-row lg:flex-wrap lg:items-center lg:justify-between">
      <div className="flex min-w-0 max-w-full items-start gap-3">
        {Icon && (
          <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EFF6FF] text-[#2563EB] ring-1 ring-[#DBEAFE]">
            <Icon className="h-5 w-5" strokeWidth={1.75} />
          </div>
        )}
        <div className="min-w-0 max-w-full wrap-anywhere">
          <h1 className="text-[20px] font-semibold tracking-[-0.015em] text-[#0F172A] leading-tight">
            {title}
          </h1>
          {subtitle && (
            <p className="mt-1 text-[13px] text-[#64748B]">{subtitle}</p>
          )}
        </div>
      </div>
      {actions && (
        <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2 lg:justify-end">
          {actions}
        </div>
      )}
    </div>
  )
}
