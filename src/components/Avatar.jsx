import { getInitials } from '../lib/format'

export function Avatar({ name, src, size = 'md', className = '' }) {
  const sizes = {
    xs: 'h-6 w-6 text-[10px]',
    sm: 'h-8 w-8 text-xs',
    md: 'h-10 w-10 text-sm',
    lg: 'h-14 w-14 text-base',
  }

  if (src) {
    return (
      <img
        src={src}
        alt={name || 'Roommate'}
        className={`${sizes[size]} rounded-full border border-[#E2E8F0] object-cover ${className}`}
      />
    )
  }

  return (
    <div
      className={`${sizes[size]} flex shrink-0 items-center justify-center rounded-full border border-emerald-200 bg-emerald-50 font-semibold text-[#15803D] ${className}`}
      title={name}
    >
      {getInitials(name)}
    </div>
  )
}
