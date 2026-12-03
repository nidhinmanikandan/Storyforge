import { useState } from 'react'

export default function AccountAvatar({ account, size = 30, className = '' }) {
  const [failed, setFailed] = useState(false)
  const username = account?.username || 'Instagram'
  const initial = username.replace(/^@/, '').charAt(0).toUpperCase() || 'I'
  const imageSize = Math.max(20, size)

  if (account?.profilePictureUrl && !failed) {
    return (
      <img
        src={account.profilePictureUrl}
        alt={`${username} profile`}
        width={imageSize}
        height={imageSize}
        onError={() => setFailed(true)}
        className={`shrink-0 rounded-full border border-line object-cover ${className}`}
        style={{ width: imageSize, height: imageSize }}
      />
    )
  }

  return (
    <span
      aria-hidden="true"
      className={`flex shrink-0 items-center justify-center rounded-full bg-accent/15 font-medium text-accent ring-1 ring-accent/30 ${className}`}
      style={{ width: imageSize, height: imageSize, fontSize: Math.max(10, imageSize * 0.38) }}
    >
      {initial}
    </span>
  )
}
