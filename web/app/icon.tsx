import { ImageResponse } from 'next/og'

export const size = { width: 32, height: 32 }
export const contentType = 'image/png'

export default function Icon() {
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex' }}>
        <svg width="32" height="32" viewBox="0 0 32 32" xmlns="http://www.w3.org/2000/svg">
          <rect width="32" height="32" rx="6" fill="#C7401B" />
          <circle cx="8.5" cy="23.5" r="2.8" fill="#F2EFE8" />
          <path d="M8.5 21V12.5H19" fill="none" stroke="#F2EFE8" strokeWidth="3" />
          <path d="M18 6.5L26.5 12.5L18 18.5Z" fill="#F2EFE8" />
        </svg>
      </div>
    ),
    size,
  )
}
