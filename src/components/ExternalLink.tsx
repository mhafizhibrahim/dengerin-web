import type { AnchorHTMLAttributes, MouseEvent } from 'react'
import { isDesktopApp } from '../app/lib/api'
import { openExternalUrl } from '../app/lib/external'

type ExternalLinkProps = AnchorHTMLAttributes<HTMLAnchorElement> & {
  href: string
  onOpenError?: (error: Error) => void
}

/**
 * Anchor eksternal yang selalu memakai browser sistem pada aplikasi desktop.
 * Di web, perilaku anchor biasa dipertahankan.
 */
export default function ExternalLink({ href, onClick, onOpenError, ...rest }: ExternalLinkProps) {
  const handleClick = (event: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(event)
    if (!isDesktopApp || event.defaultPrevented) return

    event.preventDefault()
    void openExternalUrl(href).catch((error: unknown) => {
      const reason = error instanceof Error ? error : new Error('Tautan tidak dapat dibuka.')
      onOpenError?.(reason)
      console.error(reason)
    })
  }

  return (
    <a
      {...rest}
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      onClick={handleClick}
    />
  )
}
