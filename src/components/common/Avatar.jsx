import { memo, useMemo, useState, useEffect } from 'react'
import { API_BASE_URL } from '../../config/constants'

const SIZES = {
  sm: 'h-7 w-7 text-[11px]',
  md: 'h-9 w-9 text-xs',
  lg: 'h-11 w-11 text-sm',
  xl: 'h-14 w-14 text-base',
}

function resolveAvatarSrc(src) {
  if (!src || typeof src !== 'string') return undefined
  const trimmed = src.trim()
  if (!trimmed) return undefined
  if (/^(https?:|data:|blob:)/i.test(trimmed)) return trimmed
  const origin = API_BASE_URL.replace(/\/api\/?$/, '')
  if (trimmed.startsWith('/media/')) return `${origin}${trimmed}`
  if (trimmed.startsWith('/')) return trimmed
  return `${origin}/media/${trimmed.replace(/^\/+/, '')}`
}

function Avatar({ name, src, size = 'md', className = '' }) {
  const [imgError, setImgError] = useState(false)
  useEffect(() => { setImgError(false) }, [src])

  const initials = useMemo(() => (
    name ? name.trim().split(/\s+/).map(n => n[0]).slice(0, 2).join('').toUpperCase() : '?'
  ), [name])

  const imgSrc = useMemo(() => resolveAvatarSrc(src), [src])

  if (imgSrc && !imgError) {
    return (
      <img
        src={imgSrc}
        alt={name || ''}
        onError={() => setImgError(true)}
        className={`rounded-full bg-white object-cover ${SIZES[size] || SIZES.md} ${className}`}
      />
    )
  }

  return (
    <div
      className={`flex items-center justify-center rounded-full bg-[#2563EB] font-semibold text-white select-none ${SIZES[size] || SIZES.md} ${className}`}
    >
      {initials}
    </div>
  )
}

export default memo(Avatar)
