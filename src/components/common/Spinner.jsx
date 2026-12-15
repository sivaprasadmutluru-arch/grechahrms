import { Loader2 } from 'lucide-react'

const SIZES = {
  sm: 'h-4 w-4',
  md: 'h-7 w-7',
  lg: 'h-10 w-10',
}

export default function Spinner({ size = 'md', className = '' }) {
  return (
    <div className={`flex items-center justify-center ${className}`}>
      <Loader2 className={`animate-spin text-[#2563EB] ${SIZES[size] || SIZES.md}`} strokeWidth={2} />
    </div>
  )
}
