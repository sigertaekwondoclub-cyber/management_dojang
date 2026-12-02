'use client'

import React, { createContext, useCallback, useContext, useRef, useState } from 'react'
import { Button } from '@/components/ui/Button'

type ToastType = 'success' | 'error' | 'info'

interface ToastItem {
  id: number
  message: string
  type: ToastType
}

interface ConfirmOptions {
  title?: string
  message: string
  confirmLabel?: string
  cancelLabel?: string
  variant?: 'primary' | 'accent' | 'secondary'
}

interface FeedbackContextValue {
  toast: (message: string, type?: ToastType) => void
  confirm: (options: ConfirmOptions | string) => Promise<boolean>
}

const FeedbackContext = createContext<FeedbackContextValue | null>(null)

export function FeedbackProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([])
  const [confirmState, setConfirmState] = useState<(ConfirmOptions & { open: boolean }) | null>(null)
  const resolverRef = useRef<((val: boolean) => void) | null>(null)
  const idCounter = useRef(0)

  const toast = useCallback((message: string, type: ToastType = 'info') => {
    const id = ++idCounter.current
    setToasts(prev => [...prev, { id, message, type }])
    setTimeout(() => {
      setToasts(prev => prev.filter(t => t.id !== id))
    }, 3500)
  }, [])

  const confirm = useCallback((options: ConfirmOptions | string) => {
    const opts: ConfirmOptions = typeof options === 'string' ? { message: options } : options
    return new Promise<boolean>(resolve => {
      resolverRef.current = resolve
      setConfirmState({
        open: true,
        title: opts.title || 'Konfirmasi',
        message: opts.message,
        confirmLabel: opts.confirmLabel || 'Ya, Lanjutkan',
        cancelLabel: opts.cancelLabel || 'Batal',
        variant: opts.variant || 'accent',
      })
    })
  }, [])

  const handleConfirmResult = (result: boolean) => {
    setConfirmState(null)
    resolverRef.current?.(result)
    resolverRef.current = null
  }

  return (
    <FeedbackContext.Provider value={{ toast, confirm }}>
      {children}

      {/* Global Toast Stack */}
      {toasts.length > 0 && (
        <div className="fixed bottom-20 md:bottom-5 right-4 z-[90] flex flex-col gap-2 max-w-sm w-[calc(100%-2rem)] pointer-events-none">
          {toasts.map(t => (
            <div
              key={t.id}
              className={`pointer-events-auto px-4 py-3 rounded-2xl border-[3px] border-dark shadow-[4px_4px_0px_#1E2A38] font-sans font-bold text-xs sm:text-sm text-dark flex items-center justify-between gap-2 animate-fade-in ${
                t.type === 'success'
                  ? 'bg-primary'
                  : t.type === 'error'
                    ? 'bg-accent'
                    : 'bg-secondary'
              }`}
            >
              <span className="break-words">{t.message}</span>
              <button
                type="button"
                onClick={() => setToasts(prev => prev.filter(x => x.id !== t.id))}
                className="text-dark/60 hover:text-dark font-mono text-xs shrink-0"
              >
                ✕
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Global Confirm Modal */}
      {confirmState?.open && (
        <div
          className="fixed inset-0 z-[95] bg-dark/60 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={e => e.target === e.currentTarget && handleConfirmResult(false)}
        >
          <div className="w-full max-w-md bg-white border-[4px] border-dark rounded-2xl shadow-[8px_8px_0px_#1E2A38] p-6 flex flex-col gap-4">
            <h3 className="font-pixel text-base text-dark">{confirmState.title}</h3>
            <p className="font-sans text-sm text-dark/80 whitespace-pre-line">{confirmState.message}</p>
            <div className="flex justify-end gap-2 pt-2 border-t border-dark/10">
              <Button variant="secondary" className="text-xs py-2 px-4" onClick={() => handleConfirmResult(false)}>
                {confirmState.cancelLabel}
              </Button>
              <Button
                variant={confirmState.variant || 'accent'}
                className="text-xs py-2 px-4"
                onClick={() => handleConfirmResult(true)}
              >
                {confirmState.confirmLabel}
              </Button>
            </div>
          </div>
        </div>
      )}
    </FeedbackContext.Provider>
  )
}

export function useFeedback(): FeedbackContextValue {
  const ctx = useContext(FeedbackContext)
  if (!ctx) {
    throw new Error('useFeedback must be used within a FeedbackProvider')
  }
  return ctx
}

