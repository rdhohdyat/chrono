import { RefObject, useEffect, useRef } from 'react'

const FOCUSABLE_SELECTOR =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

export function useFocusTrap(
  containerRef: RefObject<HTMLElement | null>,
  isOpen: boolean,
  onClose: () => void,
  suspendEscape = false
): void {
  const triggerRef = useRef<HTMLElement | null>(null)

  useEffect(() => {
    if (!isOpen) return

    triggerRef.current = document.activeElement as HTMLElement | null

    const container = containerRef.current
    if (!container) return

    const focusTimer = window.setTimeout(() => {
      const firstFocusable = container.querySelector<HTMLElement>(FOCUSABLE_SELECTOR)
      if (firstFocusable && !container.contains(document.activeElement)) {
        firstFocusable.focus()
      }
    }, 0)

    const handleKeyDown = (e: KeyboardEvent): void => {
      if (e.key === 'Escape' && !suspendEscape) {
        e.preventDefault()
        onClose()
        return
      }

      if (e.key !== 'Tab') return

      const focusables = Array.from(
        container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)
      ).filter((el) => el.offsetParent !== null)

      if (focusables.length === 0) return

      const first = focusables[0]
      const last = focusables[focusables.length - 1]

      if (e.shiftKey) {
        if (document.activeElement === first || !container.contains(document.activeElement)) {
          e.preventDefault()
          last.focus()
        }
      } else {
        if (document.activeElement === last || !container.contains(document.activeElement)) {
          e.preventDefault()
          first.focus()
        }
      }
    }

    document.addEventListener('keydown', handleKeyDown)

    return () => {
      window.clearTimeout(focusTimer)
      document.removeEventListener('keydown', handleKeyDown)
      if (triggerRef.current && document.contains(triggerRef.current)) {
        triggerRef.current.focus()
      }
    }
  }, [containerRef, isOpen, onClose, suspendEscape])
}
