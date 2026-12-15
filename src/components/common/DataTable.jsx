import { useReactTable, getCoreRowModel, getSortedRowModel, flexRender } from '@tanstack/react-table'
import { useState } from 'react'
import { ChevronUp, ChevronDown } from 'lucide-react'
import EmptyState from './EmptyState'
import { TableSkeleton } from './Skeleton'

export default function DataTable({ columns, data = [], loading = false, onRowClick, stickyHeader = false }) {
  const [sorting, setSorting] = useState([])
  const table = useReactTable({
    data,
    columns,
    state: { sorting },
    onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
  })

  if (loading) return <TableSkeleton rows={6} cols={columns.length || 5} />

  return (
    <div
      data-testid="data-table-scroll"
      className={`w-full min-w-0 max-w-full rounded-xl border border-[#E2E8F0] bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)] ${
        stickyHeader ? 'max-h-[65vh] overflow-auto' : 'overflow-x-auto'
      }`}
    >
      <table className="min-w-full divide-y divide-[#E2E8F0]">
        <thead className="bg-[#F8FAFC]">
          {table.getHeaderGroups().map(hg => (
            <tr key={hg.id}>
              {hg.headers.map(header => {
                const canSort = header.column.getCanSort()
                const sorted = header.column.getIsSorted()
                return (
                  <th
                    key={header.id}
                    onClick={header.column.getToggleSortingHandler()}
                    className={`select-none px-4 py-3 text-left text-[11.5px] font-semibold uppercase tracking-[0.06em] text-[#64748B] ${
                      stickyHeader ? 'sticky top-0 z-20 bg-[#F8FAFC]' : ''
                    } ${
                      header.column.columnDef.meta?.stickyLeft
                        ? `lg:sticky lg:left-0 ${stickyHeader ? 'lg:z-30' : 'lg:z-20'} bg-[#F8FAFC]`
                        : ''
                    } ${canSort ? 'cursor-pointer transition-colors hover:text-[#0F172A]' : ''}`}
                  >
                    <div className="flex items-center gap-1">
                      {flexRender(header.column.columnDef.header, header.getContext())}
                      {sorted === 'asc' && <ChevronUp className="h-3.5 w-3.5 text-[#2563EB]" strokeWidth={2.2} />}
                      {sorted === 'desc' && <ChevronDown className="h-3.5 w-3.5 text-[#2563EB]" strokeWidth={2.2} />}
                    </div>
                  </th>
                )
              })}
            </tr>
          ))}
        </thead>
        <tbody className="divide-y divide-[#F1F5F9] bg-white">
          {table.getRowModel().rows.length === 0 ? (
            <tr>
              <td colSpan={columns.length}>
                <EmptyState />
              </td>
            </tr>
          ) : (
            table.getRowModel().rows.map(row => (
              <tr
                key={row.id}
                onClick={() => onRowClick?.(row.original)}
                className={`group transition-colors duration-150 ${
                  onRowClick ? 'cursor-pointer hover:bg-[#F8FAFC]' : 'hover:bg-[#F8FAFC]/80'
                }`}
              >
                {row.getVisibleCells().map(cell => (
                  <td
                    key={cell.id}
                    className={`whitespace-nowrap px-4 py-3 text-[13.5px] text-[#334155] tabular-nums ${
                      cell.column.columnDef.meta?.stickyLeft
                        ? 'bg-white transition-colors group-hover:bg-[#F8FAFC] lg:sticky lg:left-0 lg:z-10 lg:shadow-[1px_0_0_0_#E2E8F0]'
                        : ''
                    }`}
                  >
                    {flexRender(cell.column.columnDef.cell, cell.getContext())}
                  </td>
                ))}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  )
}
