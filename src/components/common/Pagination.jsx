import { useMemo } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'

function getPageNumbers(page, totalPages) {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, i) => i)
  }
  const pages = []
  const addPage = (p) => pages.push(p)
  const addEllipsis = () => pages.push('...')

  addPage(0)
  if (page > 3) addEllipsis()
  const start = Math.max(1, page - 2)
  const end = Math.min(totalPages - 2, page + 2)
  for (let i = start; i <= end; i++) addPage(i)
  if (page < totalPages - 4) addEllipsis()
  addPage(totalPages - 1)

  return pages
}

export default function Pagination({ page, totalPages, onPageChange }) {
  const items = useMemo(() => getPageNumbers(page, totalPages), [page, totalPages])
  if (totalPages <= 1) return null

  return (
    <nav aria-label="Pagination" className="mt-4 flex items-center justify-center gap-1">
      <button
        type="button"
        onClick={() => onPageChange(page - 1)}
        disabled={page === 0}
        aria-label="Previous page"
        className="grid size-8 place-items-center rounded-lg border border-[#E2E8F0] bg-white text-[#475569] transition-colors duration-150 hover:border-[#CBD5E1] hover:bg-[#F8FAFC] hover:text-[#0F172A] disabled:cursor-not-allowed disabled:opacity-40"
      >
        <ChevronLeft className="h-4 w-4" strokeWidth={1.75} />
      </button>
      {items.map((p, i) =>
        p === '...' ? (
          <span key={`ellipsis-${i}`} className="flex h-8 w-8 items-center justify-center text-sm text-[#94A3B8]">
            …
          </span>
        ) : (
          <button
            type="button"
            key={p}
            onClick={() => onPageChange(p)}
            aria-current={p === page ? 'page' : undefined}
            className={`h-8 min-w-8 rounded-lg px-2 text-[13px] font-medium tabular-nums transition-all duration-150 ${
              p === page
                ? 'bg-[#2563EB] text-white shadow-xs'
                : 'border border-transparent text-[#475569] hover:border-[#E2E8F0] hover:bg-white hover:text-[#0F172A]'
            }`}
          >
            {p + 1}
          </button>
        )
      )}
      <button
        type="button"
        onClick={() => onPageChange(page + 1)}
        disabled={page >= totalPages - 1}
        aria-label="Next page"
        className="grid size-8 place-items-center rounded-lg border border-[#E2E8F0] bg-white text-[#475569] transition-colors duration-150 hover:border-[#CBD5E1] hover:bg-[#F8FAFC] hover:text-[#0F172A] disabled:cursor-not-allowed disabled:opacity-40"
      >
        <ChevronRight className="h-4 w-4" strokeWidth={1.75} />
      </button>
    </nav>
  )
}
