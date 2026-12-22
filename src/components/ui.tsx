import React, { createContext, useCallback, useContext, useState } from 'react';
import { X, Package } from 'lucide-react';
import { buildSafeUrl } from '../lib/utils';

interface ToastItem {
  id: number;
  message: string;
  tone: 'success' | 'error' | 'info';
}

interface ToastContextValue {
  notify: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);

  const notify = useCallback((message: string, tone: 'success' | 'error' | 'info' = 'success') => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setItems((prev) => [...prev, { id, message, tone }]);
    setTimeout(() => {
      setItems((prev) => prev.filter((item) => item.id !== id));
    }, 3600);
  }, []);

  return (
    <ToastContext.Provider value={{ notify }}>
      {children}
      <div className="fixed bottom-4 left-4 z-50 flex flex-col gap-2 max-w-sm w-[calc(100%-2rem)] pointer-events-none">
        {items.map((item) => (
          <div
            key={item.id}
            role="status"
            className={`pointer-events-auto flex items-center justify-between gap-3 px-4 py-3 rounded-xl border text-sm font-medium shadow-md transition-opacity ${
              item.tone === 'error'
                ? 'bg-[#fef2f2] border-[#fecaca] text-[#991b1b]'
                : item.tone === 'info'
                  ? 'bg-white border-[#e4ded0] text-[#111c1a]'
                  : 'bg-[#111c1a] border-[#111c1a] text-white'
            }`}
          >
            <span>{item.message}</span>
            <button
              type="button"
              onClick={() => setItems((prev) => prev.filter((t) => t.id !== item.id))}
              aria-label="إغلاق"
              className="opacity-70 hover:opacity-100 shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used inside ToastProvider');
  return ctx;
}

export function SafeImage({
  src,
  alt,
  className = '',
  eager = false,
}: {
  src?: string;
  alt: string;
  className?: string;
  eager?: boolean;
}) {
  const [failed, setFailed] = useState(false);
  const safe = src ? buildSafeUrl(src) : '';

  if (!safe || failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-[#efeae0] text-[#6e7f7b] select-none ${className}`}
        aria-label={alt}
      >
        <Package className="w-7 h-7 opacity-45" />
      </div>
    );
  }

  return (
    <img
      src={safe}
      alt={alt}
      referrerPolicy="no-referrer"
      loading={eager ? 'eager' : 'lazy'}
      onError={() => setFailed(true)}
      className={className}
    />
  );
}

export function Modal({
  open,
  onClose,
  title,
  children,
  maxWidth = 'max-w-2xl',
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  maxWidth?: string;
}) {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className={`w-full ${maxWidth} max-h-[90vh] flex flex-col bg-white border border-[#e4ded0] rounded-2xl shadow-xl overflow-hidden`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-4 px-5 py-4 border-b border-[#e4ded0] shrink-0">
          <h3 className="text-lg font-bold text-[#111c1a]">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="w-9 h-9 flex items-center justify-center rounded-xl text-[#4b5d59] hover:bg-[#f6f4ee] transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-5 overflow-y-auto flex-1">{children}</div>
      </div>
    </div>
  );
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'تأكيد',
  danger = false,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <Modal open={open} onClose={onCancel} title={title} maxWidth="max-w-md">
      <p className="text-sm text-[#4b5d59] leading-relaxed mb-6">{message}</p>
      <div className="flex items-center justify-end gap-3">
        <button
          type="button"
          onClick={onCancel}
          className="px-4 py-2 text-sm font-medium rounded-xl border border-[#e4ded0] text-[#111c1a] hover:bg-[#f6f4ee] whitespace-nowrap shrink-0"
        >
          تراجع
        </button>
        <button
          type="button"
          onClick={onConfirm}
          className={`px-4 py-2 text-sm font-semibold rounded-xl text-white whitespace-nowrap shrink-0 ${
            danger ? 'bg-[#b91c1c] hover:bg-[#991b1b]' : 'brand-bg'
          }`}
        >
          {confirmLabel}
        </button>
      </div>
    </Modal>
  );
}

export function StatCell({
  label,
  value,
  sub,
}: {
  label: string;
  value: string;
  sub?: string;
}) {
  return (
    <div className="py-4 px-5 bg-white border border-[#e4ded0] rounded-2xl flex flex-col justify-between min-w-0">
      <span className="text-xs font-medium text-[#4b5d59] truncate">{label}</span>
      <span className="mt-2 text-2xl font-bold text-[#111c1a] tabular-nums tracking-tight truncate">
        {value}
      </span>
      {sub ? <span className="mt-1 text-xs text-[#6e7f7b] truncate">{sub}</span> : null}
    </div>
  );
}

export function StatusText({
  label,
  tone,
}: {
  label: string;
  tone: 'success' | 'warning' | 'danger' | 'info' | 'neutral';
}) {
  const colorMap = {
    success: 'text-[#047857]',
    warning: 'text-[#b45309]',
    danger: 'text-[#b91c1c]',
    info: 'text-[#0369a1]',
    neutral: 'text-[#4b5d59]',
  };
  return <span className={`text-xs font-semibold whitespace-nowrap ${colorMap[tone]}`}>{label}</span>;
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="py-14 px-6 text-center bg-white border border-[#e4ded0] rounded-2xl">
      <p className="text-base font-semibold text-[#111c1a]">{title}</p>
      {description ? <p className="mt-1.5 text-sm text-[#4b5d59] max-w-md mx-auto">{description}</p> : null}
      {action ? <div className="mt-5 flex justify-center">{action}</div> : null}
    </div>
  );
}

export function Field({
  label,
  error,
  hint,
  children,
}: {
  label: string;
  error?: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block space-y-1.5">
      <span className="block text-sm font-medium text-[#111c1a]">{label}</span>
      {children}
      {error ? (
        <span className="block text-xs font-medium text-[#b91c1c]">{error}</span>
      ) : hint ? (
        <span className="block text-xs text-[#6e7f7b]">{hint}</span>
      ) : null}
    </label>
  );
}

export const inputCls =
  'w-full px-3.5 py-2.5 text-sm bg-white border border-[#e4ded0] rounded-xl text-[#111c1a] placeholder:text-[#6e7f7b] focus:outline-none focus:border-[#0d6e64] transition-colors';
export const btnPrimaryCls =
  'inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold rounded-xl text-white brand-bg transition-colors whitespace-nowrap shrink-0 disabled:opacity-50 disabled:cursor-not-allowed';
export const btnSecondaryCls =
  'inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium rounded-xl border border-[#e4ded0] bg-white text-[#111c1a] hover:bg-[#f6f4ee] transition-colors whitespace-nowrap shrink-0 disabled:opacity-50 disabled:cursor-not-allowed';
export const btnDangerCls =
  'inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium rounded-xl border border-[#fecaca] bg-[#fef2f2] text-[#b91c1c] hover:bg-[#fee2e2] transition-colors whitespace-nowrap shrink-0 disabled:opacity-50 disabled:cursor-not-allowed';
