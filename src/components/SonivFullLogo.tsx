type SonivFullLogoProps = {
  className?: string
  label?: string
}

/** Wordmark lengkap soniv dari brand kit. */
export default function SonivFullLogo({
  className = '',
  label = 'soniv',
}: SonivFullLogoProps) {
  return (
    <img
      src="/soniv-full.svg"
      alt={label}
      className={`h-auto w-auto object-contain ${className}`}
      draggable={false}
    />
  )
}
