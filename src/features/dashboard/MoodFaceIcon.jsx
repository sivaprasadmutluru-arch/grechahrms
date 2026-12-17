import { useId } from 'react'

export default function MoodFaceIcon({ score, size = 28, className = '' }) {
  const uid = useId().replace(/:/g, '')
  const faceGrad = `mf-face-${uid}`
  const mouthGrad = `mf-mouth-${uid}`

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <radialGradient id={faceGrad} cx="35%" cy="28%" r="72%">
          <stop offset="0%" stopColor="#FFF078" />
          <stop offset="55%" stopColor="#FFD233" />
          <stop offset="100%" stopColor="#F59E0B" />
        </radialGradient>
        <linearGradient id={mouthGrad} x1="18" y1="19" x2="18" y2="28" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#7C2D12" />
          <stop offset="100%" stopColor="#451A03" />
        </linearGradient>
      </defs>

      {/* Crisp shaded face */}
      <circle cx="18" cy="18" r="15.5" fill={`url(#${faceGrad})`} stroke="#D97706" strokeWidth="1" />
      <ellipse cx="14" cy="9.5" rx="6.5" ry="2.6" fill="#FFFFFF" fillOpacity="0.32" transform="rotate(-14 14 9.5)" />

      {score === 1 && (
        <>
          {/* Worried / low brows */}
          <path d="M9.8 12.2C11.2 11 13 10.7 14.5 11.4" stroke="#78350F" strokeWidth="1.5" strokeLinecap="round" />
          <path d="M26.2 12.2C24.8 11 23 10.7 21.5 11.4" stroke="#78350F" strokeWidth="1.5" strokeLinecap="round" />
          <circle cx="12.5" cy="15.4" r="2.1" fill="#291A0E" />
          <circle cx="23.5" cy="15.4" r="2.1" fill="#291A0E" />
          <circle cx="11.9" cy="14.7" r="0.65" fill="#FFFFFF" />
          <circle cx="22.9" cy="14.7" r="0.65" fill="#FFFFFF" />
          <path
            d="M12.2 24.8C13.7 22 15.7 20.9 18 20.9C20.3 20.9 22.3 22 23.8 24.8"
            stroke="#57240B"
            strokeWidth="2.1"
            strokeLinecap="round"
          />
        </>
      )}

      {score === 2 && (
        <>
          <circle cx="12.5" cy="14.8" r="2.15" fill="#291A0E" />
          <circle cx="23.5" cy="14.8" r="2.15" fill="#291A0E" />
          <circle cx="11.9" cy="14.1" r="0.65" fill="#FFFFFF" />
          <circle cx="22.9" cy="14.1" r="0.65" fill="#FFFFFF" />
          <line
            x1="12.2"
            y1="23.2"
            x2="23.8"
            y2="23.2"
            stroke="#57240B"
            strokeWidth="2.1"
            strokeLinecap="round"
          />
        </>
      )}

      {score === 3 && (
        <>
          {/* Warm rosy cheeks */}
          <ellipse cx="9.2" cy="19.2" rx="2.3" ry="1.4" fill="#FB7185" fillOpacity="0.32" />
          <ellipse cx="26.8" cy="19.2" rx="2.3" ry="1.4" fill="#FB7185" fillOpacity="0.32" />
          <circle cx="12.5" cy="14.4" r="2.2" fill="#291A0E" />
          <circle cx="23.5" cy="14.4" r="2.2" fill="#291A0E" />
          <circle cx="11.9" cy="13.7" r="0.7" fill="#FFFFFF" />
          <circle cx="22.9" cy="13.7" r="0.7" fill="#FFFFFF" />
          <path
            d="M11.8 20.8C13.4 24.1 15.6 25.4 18 25.4C20.4 25.4 22.6 24.1 24.2 20.8"
            stroke="#57240B"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
        </>
      )}

      {score === 4 && (
        <>
          {/* Joyful cheeks + bright eyes + open grin */}
          <ellipse cx="8.8" cy="18.8" rx="2.5" ry="1.5" fill="#FB7185" fillOpacity="0.38" />
          <ellipse cx="27.2" cy="18.8" rx="2.5" ry="1.5" fill="#FB7185" fillOpacity="0.38" />
          <path d="M10.2 14.6C11 12.6 13.8 12.6 14.6 14.6" stroke="#291A0E" strokeWidth="2.1" strokeLinecap="round" />
          <path d="M21.4 14.6C22.2 12.6 25 12.6 25.8 14.6" stroke="#291A0E" strokeWidth="2.1" strokeLinecap="round" />
          <path
            d="M11 19.6C12.2 25.2 14.9 27.6 18 27.6C21.1 27.6 23.8 25.2 25 19.6H11Z"
            fill={`url(#${mouthGrad})`}
          />
          <path d="M12.1 19.8H23.9C23.5 21.3 22.8 21.8 18 21.8C13.2 21.8 12.5 21.3 12.1 19.8Z" fill="#FFFFFF" />
          <path d="M14.2 25.4C15.3 24.2 16.6 23.8 18 23.8C19.4 23.8 20.7 24.2 21.8 25.4C20.7 26.8 19.4 27.3 18 27.3C16.6 27.3 15.3 26.8 14.2 25.4Z" fill="#FB7185" />
        </>
      )}
    </svg>
  )
}
