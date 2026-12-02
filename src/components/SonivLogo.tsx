type SonivLogoProps = {
  size?: number
  className?: string
  label?: string
}

/**
 * Mark resmi soniv. Vektor asli disalin dari brand kit ke
 * `public/soniv-logo.svg` agar favicon dan komponen memakai sumber yang sama.
 */
export default function SonivLogo({
  size = 32,
  className = '',
  label,
}: SonivLogoProps) {
  return (
    <img
      src="/soniv-logo.svg"
      width={size}
      height={size}
      alt={label ?? ''}
      role={label ? 'img' : undefined}
      aria-hidden={label ? undefined : true}
      className={`shrink-0 object-contain ${className}`}
      draggable={false}
    />
  )
}
