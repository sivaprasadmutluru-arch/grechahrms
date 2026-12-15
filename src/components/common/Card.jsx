export default function Card({ children, className = '', padding = true, onClick }) {
  return (
    <div
      onClick={onClick}
      className={`rounded-xl border border-[#E2E8F0] bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-all duration-200 ${
        padding ? 'p-5' : ''
      } ${onClick ? 'cursor-pointer hover:border-[#BFDBFE] hover:shadow-[0_4px_12px_rgba(15,23,42,0.06)]' : ''} ${className}`}
    >
      {children}
    </div>
  )
}
