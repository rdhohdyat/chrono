import { Check, Info, X } from 'lucide-react'

export interface ToastMessage {
  id: string
  text: string
  tone?: 'success' | 'info'
}

interface ToastContainerProps {
  toasts: ToastMessage[]
  onDismiss: (id: string) => void
}

export function ToastContainer({ toasts, onDismiss }: ToastContainerProps) {
  return (
    <div
      aria-live="polite"
      aria-atomic="true"
      className="pointer-events-none fixed bottom-5 right-5 z-50 flex flex-col gap-2"
    >
      {toasts.map((toast) => (
        <div
          key={toast.id}
          role="status"
          className="pointer-events-auto flex items-center gap-2.5 rounded-md border border-control bg-ivory px-4 py-3 text-sm font-medium text-ink shadow-floating"
        >
          {toast.tone === 'info' ? (
            <Info className="h-4 w-4 shrink-0 text-vermilion-text" aria-hidden="true" />
          ) : (
            <Check className="h-4 w-4 shrink-0 text-[#166534]" aria-hidden="true" />
          )}
          <span>{toast.text}</span>
          <button
            type="button"
            onClick={() => onDismiss(toast.id)}
            className="ml-2 rounded p-1 text-ink-secondary hover:bg-linen hover:text-ink"
            aria-label="Tutup pemberitahuan"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      ))}
    </div>
  )
}
